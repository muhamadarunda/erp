"use server";

import { prisma } from "@/lib/db/prisma";
import { requireAuth } from "@/lib/auth/session";
import {
  createProductionOrderSchema,
  logProductionSchema,
  qualityInspectionSchema,
} from "@/lib/validations/schemas";
import { roundQty } from "@/lib/utils";
import { revalidatePath } from "next/cache";
import { refreshWaitingProductionOrders } from "@/lib/actions/inventory-procurement.actions";

async function generatePONumber(
  tx: Omit<
    typeof prisma,
    "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends"
  >
): Promise<string> {
  const count = await tx.productionOrder.count();
  const next = count + 1;
  return `PO-2026-${String(next).padStart(4, "0")}`;
}

export async function createProductionOrderAction(input: {
  productId: string;
  plannedQuantity: number;
  dueDate: string;
  notes?: string;
}) {
  try {
    const user = await requireAuth(["ADMIN", "PPIC"]);
    const parsed = createProductionOrderSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error:
          parsed.error.errors[0]?.message ||
          "Data Production Order tidak valid.",
      };
    }

    const order = await prisma.$transaction(async (tx) => {
      const product = await tx.item.findUnique({
        where: { id: parsed.data.productId },
        include: {
          bomAsProduct: {
            include: { material: true },
          },
        },
      });

      if (!product || product.type !== "FINISHED_GOOD") {
        throw new Error("Produk harus berupa item FINISHED_GOOD yang valid.");
      }

      if (product.bomAsProduct.length === 0) {
        throw new Error(
          `Produk ${product.name} belum memiliki Bill of Materials (BOM). Silakan atur BOM terlebih dahulu.`
        );
      }

      const plannedQty = roundQty(parsed.data.plannedQuantity);

      let hasShortage = false;
      const materialSnapshots = product.bomAsProduct.map((bom) => {
        const requiredQty = roundQty(plannedQty * bom.quantityPerUnit);
        if (bom.material.currentStock < requiredQty) {
          hasShortage = true;
        }
        return {
          materialId: bom.materialId,
          quantityPerUnitSnapshot: bom.quantityPerUnit,
          requiredQuantity: requiredQty,
          issuedQuantity: 0,
        };
      });

      const orderNumber = await generatePONumber(tx);
      const initialStatus = hasShortage ? "WAITING_MATERIAL" : "READY";

      return tx.productionOrder.create({
        data: {
          orderNumber,
          productId: product.id,
          plannedQuantity: plannedQty,
          dueDate: new Date(parsed.data.dueDate),
          status: initialStatus,
          createdById: user.id,
          notes: parsed.data.notes || null,
          materials: {
            create: materialSnapshots,
          },
        },
      });
    });

    revalidatePath("/production/orders");
    revalidatePath("/dashboard");
    return { success: true, data: order };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Gagal membuat Production Order.",
    };
  }
}

export async function issueMaterialsForProductionAction(
  productionOrderId: string
) {
  try {
    const user = await requireAuth(["ADMIN", "WAREHOUSE"]);

    await prisma.$transaction(async (tx) => {
      const order = await tx.productionOrder.findUnique({
        where: { id: productionOrderId },
        include: {
          product: true,
          materials: {
            include: { material: true },
          },
        },
      });

      if (!order) {
        throw new Error("Production Order tidak ditemukan.");
      }

      if (!["WAITING_MATERIAL", "READY"].includes(order.status)) {
        throw new Error(
          `Pengeluaran material tidak dapat dilakukan karena status Production Order ${order.orderNumber} adalah ${order.status}.`
        );
      }

      if (order.materials.length === 0) {
        throw new Error("Production Order tidak memiliki daftar kebutuhan material.");
      }

      // Re-validate ALL material stock inside the transaction
      const shortages: string[] = [];
      for (const reqMat of order.materials) {
        const freshMaterial = await tx.item.findUniqueOrThrow({
          where: { id: reqMat.materialId },
        });
        const shortage = roundQty(
          reqMat.requiredQuantity - freshMaterial.currentStock
        );
        if (shortage > 0) {
          shortages.push(
            `${freshMaterial.name} (Butuh: ${reqMat.requiredQuantity} ${freshMaterial.unit}, Tersedia: ${freshMaterial.currentStock} ${freshMaterial.unit}, Kurang: ${shortage} ${freshMaterial.unit})`
          );
        }
      }

      if (shortages.length > 0) {
        throw new Error(
          `Gagal mengeluarkan material karena stok belum mencukupi: ${shortages.join("; ")}. Seluruh pengeluaran dibatalkan.`
        );
      }

      // Deduct stock and create ISSUE InventoryTransaction
      for (const reqMat of order.materials) {
        const freshMaterial = await tx.item.findUniqueOrThrow({
          where: { id: reqMat.materialId },
        });
        const issueQty = roundQty(reqMat.requiredQuantity);
        const newBalance = roundQty(freshMaterial.currentStock - issueQty);

        if (newBalance < 0) {
          throw new Error(
            `Stok ${freshMaterial.name} tidak boleh negatif.`
          );
        }

        await tx.item.update({
          where: { id: freshMaterial.id },
          data: { currentStock: newBalance },
        });

        await tx.productionOrderMaterial.update({
          where: { id: reqMat.id },
          data: { issuedQuantity: issueQty },
        });

        await tx.inventoryTransaction.create({
          data: {
            itemId: freshMaterial.id,
            transactionType: "ISSUE",
            quantity: issueQty,
            balanceAfter: newBalance,
            referenceType: "PRODUCTION_ORDER",
            referenceId: order.orderNumber,
            notes: `Pengeluaran bahan baku untuk Production Order ${order.orderNumber} (${order.product.name})`,
            createdById: user.id,
          },
        });
      }

      await tx.productionOrder.update({
        where: { id: order.id },
        data: { status: "IN_PROGRESS" },
      });

      // Also refresh other orders that might now be WAITING_MATERIAL
      await refreshWaitingProductionOrders(tx);
    });

    revalidatePath("/production/orders");
    revalidatePath(`/production/orders/${productionOrderId}`);
    revalidatePath("/inventory/stock");
    revalidatePath("/inventory/movements");
    revalidatePath("/dashboard");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Gagal mengeluarkan material untuk produksi.",
    };
  }
}

export async function recordProductionLogAction(input: {
  productionOrderId: string;
  quantityProduced: number;
  defectQuantity: number;
  productionDate?: string;
  notes?: string;
}) {
  try {
    const user = await requireAuth(["ADMIN", "OPERATOR"]);
    const parsed = logProductionSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error:
          parsed.error.errors[0]?.message ||
          "Data pencatatan produksi tidak valid.",
      };
    }

    const qtyProduced = roundQty(parsed.data.quantityProduced);
    const qtyDefect = roundQty(parsed.data.defectQuantity);

    if (qtyDefect > qtyProduced) {
      return {
        success: false,
        error: `Defect Quantity (${qtyDefect}) tidak boleh lebih besar dari Quantity Produced (${qtyProduced}).`,
      };
    }

    await prisma.$transaction(async (tx) => {
      const order = await tx.productionOrder.findUnique({
        where: { id: parsed.data.productionOrderId },
        include: {
          productionLogs: true,
        },
      });

      if (!order) {
        throw new Error("Production Order tidak ditemukan.");
      }

      if (order.status !== "IN_PROGRESS") {
        throw new Error(
          `Operator hanya dapat mencatat hasil produksi pada Production Order berstatus IN_PROGRESS (status saat ini: ${order.status}).`
        );
      }

      const alreadyProduced = roundQty(
        order.productionLogs.reduce((acc, l) => acc + l.quantityProduced, 0)
      );
      const remainingPlanned = roundQty(
        order.plannedQuantity - alreadyProduced
      );

      if (qtyProduced > remainingPlanned) {
        throw new Error(
          `Total Quantity Produced tidak boleh melebihi Planned Quantity (${order.plannedQuantity}). Sisa kuantitas yang dapat dicatat: ${remainingPlanned}.`
        );
      }

      await tx.productionLog.create({
        data: {
          productionOrderId: order.id,
          quantityProduced: qtyProduced,
          defectQuantity: qtyDefect,
          productionDate: parsed.data.productionDate
            ? new Date(parsed.data.productionDate)
            : new Date(),
          notes: parsed.data.notes || null,
          loggedById: user.id,
        },
      });

      const newTotalProduced = roundQty(alreadyProduced + qtyProduced);
      if (newTotalProduced >= roundQty(order.plannedQuantity)) {
        await tx.productionOrder.update({
          where: { id: order.id },
          data: { status: "WAITING_QC" },
        });
      }
    });

    revalidatePath("/production/orders");
    revalidatePath(`/production/orders/${input.productionOrderId}`);
    revalidatePath("/quality/inspections");
    revalidatePath("/dashboard");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Gagal mencatat aktivitas produksi.",
    };
  }
}

export async function recordQualityInspectionAction(input: {
  productionOrderId: string;
  inspectedQuantity: number;
  passedQuantity: number;
  rejectedQuantity: number;
  notes?: string;
}) {
  try {
    const user = await requireAuth(["ADMIN", "QC"]);
    const parsed = qualityInspectionSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error:
          parsed.error.errors[0]?.message ||
          "Data inspeksi QC tidak valid.",
      };
    }

    const inspectedQty = roundQty(parsed.data.inspectedQuantity);
    const passedQty = roundQty(parsed.data.passedQuantity);
    const rejectedQty = roundQty(parsed.data.rejectedQuantity);

    if (roundQty(passedQty + rejectedQty) !== inspectedQty) {
      return {
        success: false,
        error: `Passed Quantity (${passedQty}) + Rejected Quantity (${rejectedQty}) harus sama dengan Inspected Quantity (${inspectedQty}).`,
      };
    }

    await prisma.$transaction(async (tx) => {
      const order = await tx.productionOrder.findUnique({
        where: { id: parsed.data.productionOrderId },
        include: {
          product: true,
          productionLogs: true,
          qualityInspections: true,
        },
      });

      if (!order) {
        throw new Error("Production Order tidak ditemukan.");
      }

      if (order.status !== "WAITING_QC") {
        throw new Error(
          `QC hanya dapat memeriksa Production Order yang sudah mencapai tahap WAITING_QC (status saat ini: ${order.status}).`
        );
      }

      const totalProduced = roundQty(
        order.productionLogs.reduce((acc, l) => acc + l.quantityProduced, 0)
      );
      const alreadyInspected = roundQty(
        order.qualityInspections.reduce(
          (acc, q) => acc + q.inspectedQuantity,
          0
        )
      );
      const uninspectedQty = roundQty(totalProduced - alreadyInspected);

      if (inspectedQty > uninspectedQty) {
        throw new Error(
          `Jumlah yang diperiksa (${inspectedQty}) tidak boleh melebihi jumlah produk yang belum diperiksa (${uninspectedQty}).`
        );
      }

      await tx.qualityInspection.create({
        data: {
          productionOrderId: order.id,
          inspectedQuantity: inspectedQty,
          passedQuantity: passedQty,
          rejectedQuantity: rejectedQty,
          notes: parsed.data.notes || null,
          inspectedById: user.id,
        },
      });

      // Add ONLY Passed Quantity to FINISHED_GOOD stock
      if (passedQty > 0) {
        const product = await tx.item.findUniqueOrThrow({
          where: { id: order.productId },
        });
        const newBalance = roundQty(product.currentStock + passedQty);

        await tx.item.update({
          where: { id: product.id },
          data: { currentStock: newBalance },
        });

        await tx.inventoryTransaction.create({
          data: {
            itemId: product.id,
            transactionType: "FINISHED_GOODS_RECEIPT",
            quantity: passedQty,
            balanceAfter: newBalance,
            referenceType: "QUALITY_CONTROL",
            referenceId: order.orderNumber,
            notes: `Penerimaan barang jadi hasil lolos QC dari ${order.orderNumber} (Inspected: ${inspectedQty}, Passed: ${passedQty}, Rejected: ${rejectedQty})`,
            createdById: user.id,
          },
        });
      }

      const newTotalInspected = roundQty(alreadyInspected + inspectedQty);
      if (newTotalInspected >= totalProduced) {
        await tx.productionOrder.update({
          where: { id: order.id },
          data: { status: "COMPLETED" },
        });
      }
    });

    revalidatePath("/quality/inspections");
    revalidatePath("/production/orders");
    revalidatePath(`/production/orders/${input.productionOrderId}`);
    revalidatePath("/inventory/stock");
    revalidatePath("/inventory/movements");
    revalidatePath("/dashboard");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Gagal menyimpan hasil inspeksi QC.",
    };
  }
}

export async function cancelProductionOrderAction(productionOrderId: string) {
  try {
    await requireAuth(["ADMIN", "PPIC"]);
    const order = await prisma.productionOrder.findUnique({
      where: { id: productionOrderId },
    });

    if (!order) {
      return { success: false, error: "Production Order tidak ditemukan." };
    }

    if (!["WAITING_MATERIAL", "READY"].includes(order.status)) {
      return {
        success: false,
        error:
          "Production Order yang sudah berjalan atau selesai tidak dapat dibatalkan.",
      };
    }

    await prisma.productionOrder.update({
      where: { id: productionOrderId },
      data: { status: "CANCELLED" },
    });

    revalidatePath("/production/orders");
    revalidatePath(`/production/orders/${productionOrderId}`);
    revalidatePath("/dashboard");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Gagal membatalkan Production Order.",
    };
  }
}
