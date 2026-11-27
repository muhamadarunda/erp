"use server";

import { prisma } from "@/lib/db/prisma";
import { requireAuth } from "@/lib/auth/session";
import {
  manualPurchaseRequestSchema,
  receivePurchaseRequestSchema,
  stockAdjustmentSchema,
} from "@/lib/validations/schemas";
import { roundQty } from "@/lib/utils";
import { revalidatePath } from "next/cache";

async function generatePRNumber(tx: Omit<typeof prisma, "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends">): Promise<string> {
  const count = await tx.purchaseRequest.count();
  const next = count + 1;
  return `PR-2026-${String(next).padStart(4, "0")}`;
}

async function generateGRNumber(tx: Omit<typeof prisma, "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends">): Promise<string> {
  const count = await tx.goodsReceipt.count();
  const next = count + 1;
  return `GR-2026-${String(next).padStart(4, "0")}`;
}

export async function createStockAdjustmentAction(input: {
  itemId: string;
  adjustmentType: "ADD" | "SUBTRACT";
  quantity: number;
  notes: string;
}) {
  try {
    const user = await requireAuth(["ADMIN", "WAREHOUSE"]);
    const parsed = stockAdjustmentSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.errors[0]?.message || "Data koreksi stok tidak valid.",
      };
    }

    const qty = roundQty(parsed.data.quantity);

    await prisma.$transaction(async (tx) => {
      const item = await tx.item.findUnique({
        where: { id: parsed.data.itemId },
      });

      if (!item) {
        throw new Error("Item tidak ditemukan.");
      }

      const delta = parsed.data.adjustmentType === "ADD" ? qty : -qty;
      const newBalance = roundQty(item.currentStock + delta);

      if (newBalance < 0) {
        throw new Error(
          `Koreksi ditolak: Stok ${item.name} saat ini (${item.currentStock} ${item.unit}) tidak mencukupi untuk pengurangan ${qty} ${item.unit}. Stok tidak boleh negatif.`
        );
      }

      await tx.item.update({
        where: { id: item.id },
        data: { currentStock: newBalance },
      });

      await tx.inventoryTransaction.create({
        data: {
          itemId: item.id,
          transactionType: "ADJUSTMENT",
          quantity: qty,
          balanceAfter: newBalance,
          referenceType: `ADJUSTMENT_${parsed.data.adjustmentType}`,
          referenceId: `ADJ-${Date.now().toString().slice(-6)}`,
          notes: `[${parsed.data.adjustmentType === "ADD" ? "+" : "-"}${qty} ${item.unit}] ${parsed.data.notes}`,
          createdById: user.id,
        },
      });

      // Re-evaluate waiting material production orders
      await refreshWaitingProductionOrders(tx);
    });

    revalidatePath("/inventory/stock");
    revalidatePath("/inventory/movements");
    revalidatePath("/production/orders");
    revalidatePath("/dashboard");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal melakukan koreksi stok.",
    };
  }
}

export async function createManualPurchaseRequestAction(input: {
  supplierId?: string;
  productionOrderId?: string;
  notes?: string;
  items: Array<{ itemId: string; requestedQuantity: number }>;
}) {
  try {
    const user = await requireAuth(["ADMIN", "PPIC", "PURCHASING"]);
    const parsed = manualPurchaseRequestSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error:
          parsed.error.errors[0]?.message ||
          "Data Purchase Request tidak valid.",
      };
    }

    const pr = await prisma.$transaction(async (tx) => {
      const requestNumber = await generatePRNumber(tx);

      // Consolidate duplicate items in request
      const map = new Map<string, number>();
      for (const row of parsed.data.items) {
        map.set(
          row.itemId,
          roundQty((map.get(row.itemId) || 0) + row.requestedQuantity)
        );
      }

      return tx.purchaseRequest.create({
        data: {
          requestNumber,
          supplierId: parsed.data.supplierId || null,
          productionOrderId: parsed.data.productionOrderId || null,
          requestedById: user.id,
          status: "SUBMITTED",
          notes:
            parsed.data.notes ||
            "Permintaan pembelian material untuk kebutuhan operasional pabrik.",
          items: {
            create: Array.from(map.entries()).map(([itemId, requestedQuantity]) => ({
              itemId,
              requestedQuantity,
              receivedQuantity: 0,
            })),
          },
        },
      });
    });

    revalidatePath("/procurement/requests");
    revalidatePath("/dashboard");
    return { success: true, data: pr };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Gagal membuat Purchase Request.",
    };
  }
}

export async function generatePRFromOrderShortageAction(
  productionOrderId: string,
  supplierId?: string
) {
  try {
    const user = await requireAuth(["ADMIN", "PPIC"]);

    const pr = await prisma.$transaction(async (tx) => {
      const order = await tx.productionOrder.findUnique({
        where: { id: productionOrderId },
        include: {
          product: true,
          materials: {
            include: {
              material: true,
            },
          },
          purchaseRequests: {
            where: {
              status: {
                in: ["DRAFT", "SUBMITTED", "APPROVED", "PARTIALLY_RECEIVED"],
              },
            },
          },
        },
      });

      if (!order) {
        throw new Error("Production Order tidak ditemukan.");
      }

      if (order.purchaseRequests.length > 0) {
        throw new Error(
          `Production Order ${order.orderNumber} sudah memiliki Purchase Request aktif (${order.purchaseRequests[0].requestNumber}). Selesaikan atau batalkan PR tersebut terlebih dahulu untuk mencegah duplikasi.`
        );
      }

      const shortageItems: Array<{ itemId: string; shortageQty: number }> = [];

      for (const reqMat of order.materials) {
        const available = reqMat.material.currentStock;
        const shortage = roundQty(
          Math.max(reqMat.requiredQuantity - available, 0)
        );
        if (shortage > 0) {
          shortageItems.push({
            itemId: reqMat.materialId,
            shortageQty: shortage,
          });
        }
      }

      if (shortageItems.length === 0) {
        throw new Error(
          "Seluruh kebutuhan material sudah mencukupi. Tidak ada kekurangan material untuk dibuatkan Purchase Request."
        );
      }

      let defaultSupplierId = supplierId || null;
      if (!defaultSupplierId) {
        const firstSupplier = await tx.supplier.findFirst({
          where: { isActive: true },
          orderBy: { supplierCode: "asc" },
        });
        defaultSupplierId = firstSupplier?.id || null;
      }

      const requestNumber = await generatePRNumber(tx);

      return tx.purchaseRequest.create({
        data: {
          requestNumber,
          supplierId: defaultSupplierId,
          productionOrderId: order.id,
          requestedById: user.id,
          status: "SUBMITTED",
          notes: `Auto-generated dari kekurangan material Production Order ${order.orderNumber} (${order.product.name} - ${order.plannedQuantity} ${order.product.unit})`,
          items: {
            create: shortageItems.map((s) => ({
              itemId: s.itemId,
              requestedQuantity: s.shortageQty,
              receivedQuantity: 0,
            })),
          },
        },
      });
    });

    revalidatePath("/production/orders");
    revalidatePath(`/production/orders/${productionOrderId}`);
    revalidatePath("/procurement/requests");
    revalidatePath("/dashboard");
    return { success: true, data: pr };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Gagal membuat Purchase Request dari kekurangan material.",
    };
  }
}

export async function approveOrRejectPurchaseRequestAction(input: {
  purchaseRequestId: string;
  decision: "APPROVED" | "REJECTED" | "CANCELLED";
  supplierId?: string;
  notes?: string;
}) {
  try {
    const user = await requireAuth(["ADMIN", "PURCHASING"]);

    await prisma.$transaction(async (tx) => {
      const pr = await tx.purchaseRequest.findUnique({
        where: { id: input.purchaseRequestId },
      });

      if (!pr) {
        throw new Error("Purchase Request tidak ditemukan.");
      }

      if (!["DRAFT", "SUBMITTED"].includes(pr.status)) {
        throw new Error(
          `Purchase Request ${pr.requestNumber} berstatus ${pr.status} dan tidak dapat diubah status persetujuannya.`
        );
      }

      await tx.purchaseRequest.update({
        where: { id: pr.id },
        data: {
          status: input.decision,
          approvedById: user.id,
          supplierId: input.supplierId || pr.supplierId,
          notes: input.notes ? `${pr.notes || ""}\n[Purchasing]: ${input.notes}`.trim() : pr.notes,
        },
      });
    });

    revalidatePath("/procurement/requests");
    revalidatePath("/production/orders");
    revalidatePath("/dashboard");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Gagal memproses persetujuan Purchase Request.",
    };
  }
}

export async function receivePurchaseRequestMaterialsAction(input: {
  purchaseRequestId: string;
  supplierReference?: string;
  notes?: string;
  items: Array<{ purchaseRequestItemId: string; quantity: number }>;
}) {
  try {
    const user = await requireAuth(["ADMIN", "WAREHOUSE"]);
    const parsed = receivePurchaseRequestSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error:
          parsed.error.errors[0]?.message ||
          "Data penerimaan barang tidak valid.",
      };
    }

    const receipt = await prisma.$transaction(async (tx) => {
      const pr = await tx.purchaseRequest.findUnique({
        where: { id: parsed.data.purchaseRequestId },
        include: {
          items: {
            include: { item: true },
          },
        },
      });

      if (!pr) {
        throw new Error("Purchase Request tidak ditemukan.");
      }

      if (!["APPROVED", "PARTIALLY_RECEIVED"].includes(pr.status)) {
        throw new Error(
          `Penerimaan material ditolak: Purchase Request ${pr.requestNumber} berstatus ${pr.status}. Hanya PR yang sudah APPROVED atau PARTIALLY_RECEIVED yang dapat diterima oleh Warehouse.`
        );
      }

      const validItemsToReceive: Array<{
        prItemId: string;
        itemId: string;
        receiveQty: number;
      }> = [];

      for (const row of parsed.data.items) {
        const qty = roundQty(row.quantity);
        if (qty <= 0) continue;

        const prItem = pr.items.find((i) => i.id === row.purchaseRequestItemId);
        if (!prItem) {
          throw new Error("Item Purchase Request tidak ditemukan.");
        }

        const remaining = roundQty(
          prItem.requestedQuantity - prItem.receivedQuantity
        );

        if (qty > remaining) {
          throw new Error(
            `Kuantitas penerimaan ${prItem.item.name} (${qty} ${prItem.item.unit}) melebihi sisa permintaan yang belum diterima (${remaining} ${prItem.item.unit}).`
          );
        }

        validItemsToReceive.push({
          prItemId: prItem.id,
          itemId: prItem.itemId,
          receiveQty: qty,
        });
      }

      if (validItemsToReceive.length === 0) {
        throw new Error("Masukkan minimal satu item dengan kuantitas penerimaan > 0.");
      }

      const receiptNumber = await generateGRNumber(tx);

      const gr = await tx.goodsReceipt.create({
        data: {
          receiptNumber,
          purchaseRequestId: pr.id,
          receivedById: user.id,
          supplierReference: parsed.data.supplierReference || null,
          notes:
            parsed.data.notes ||
            `Penerimaan material atas ${pr.requestNumber}`,
          items: {
            create: validItemsToReceive.map((v) => ({
              purchaseRequestItemId: v.prItemId,
              itemId: v.itemId,
              quantity: v.receiveQty,
            })),
          },
        },
      });

      // Update each item stock, PR item receivedQuantity, and create InventoryTransaction
      for (const v of validItemsToReceive) {
        await tx.purchaseRequestItem.update({
          where: { id: v.prItemId },
          data: {
            receivedQuantity: {
              increment: v.receiveQty,
            },
          },
        });

        const currentItem = await tx.item.findUniqueOrThrow({
          where: { id: v.itemId },
        });
        const newBalance = roundQty(currentItem.currentStock + v.receiveQty);

        await tx.item.update({
          where: { id: v.itemId },
          data: { currentStock: newBalance },
        });

        await tx.inventoryTransaction.create({
          data: {
            itemId: v.itemId,
            transactionType: "RECEIPT",
            quantity: v.receiveQty,
            balanceAfter: newBalance,
            referenceType: "PURCHASE_REQUEST",
            referenceId: `${pr.requestNumber} / ${receiptNumber}`,
            notes: `Penerimaan pembelian material dari ${pr.requestNumber}`,
            createdById: user.id,
          },
        });
      }

      // Check if all PR items are fully received
      const updatedPRItems = await tx.purchaseRequestItem.findMany({
        where: { purchaseRequestId: pr.id },
      });

      const allFullyReceived = updatedPRItems.every(
        (i) => roundQty(i.receivedQuantity) >= roundQty(i.requestedQuantity)
      );

      await tx.purchaseRequest.update({
        where: { id: pr.id },
        data: {
          status: allFullyReceived ? "RECEIVED" : "PARTIALLY_RECEIVED",
        },
      });

      // Re-evaluate Production Orders waiting for material
      await refreshWaitingProductionOrders(tx);

      return gr;
    });

    revalidatePath("/procurement/requests");
    revalidatePath("/inventory/stock");
    revalidatePath("/inventory/movements");
    revalidatePath("/production/orders");
    revalidatePath("/dashboard");
    return { success: true, data: receipt };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Gagal memproses penerimaan barang.",
    };
  }
}

export async function refreshWaitingProductionOrders(
  tx: Omit<
    typeof prisma,
    "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends"
  >
) {
  const orders = await tx.productionOrder.findMany({
    where: {
      status: { in: ["WAITING_MATERIAL", "READY"] },
    },
    include: {
      materials: {
        include: { material: true },
      },
    },
  });

  for (const order of orders) {
    const hasShortage = order.materials.some(
      (m) => roundQty(m.requiredQuantity - m.material.currentStock) > 0
    );
    const targetStatus = hasShortage ? "WAITING_MATERIAL" : "READY";
    if (order.status !== targetStatus) {
      await tx.productionOrder.update({
        where: { id: order.id },
        data: { status: targetStatus },
      });
    }
  }
}
