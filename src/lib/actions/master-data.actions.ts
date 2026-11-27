"use server";

import { prisma } from "@/lib/db/prisma";
import { requireAuth } from "@/lib/auth/session";
import {
  bomItemSchema,
  itemSchema,
  supplierSchema,
} from "@/lib/validations/schemas";
import { revalidatePath } from "next/cache";
import { roundQty } from "@/lib/utils";

export async function saveItemAction(input: {
  id?: string;
  sku: string;
  name: string;
  type: "RAW_MATERIAL" | "FINISHED_GOOD";
  unit: string;
  minimumStock: number;
  initialStock?: number;
  isActive: boolean;
}) {
  try {
    const user = await requireAuth(["ADMIN", "PPIC", "WAREHOUSE"]);
    const parsed = itemSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.errors[0]?.message || "Data item tidak valid.",
      };
    }

    const sku = parsed.data.sku.toUpperCase().trim();
    const existingSku = await prisma.item.findUnique({ where: { sku } });
    if (existingSku && existingSku.id !== input.id) {
      return {
        success: false,
        error: `SKU ${sku} sudah digunakan oleh item lain.`,
      };
    }

    if (input.id) {
      // Do NOT allow direct editing of currentStock without inventory transaction
      await prisma.item.update({
        where: { id: input.id },
        data: {
          sku,
          name: parsed.data.name,
          type: parsed.data.type,
          unit: parsed.data.unit.toUpperCase(),
          minimumStock: roundQty(parsed.data.minimumStock),
          isActive: parsed.data.isActive,
        },
      });
    } else {
      const openingQty = roundQty(parsed.data.initialStock || 0);
      await prisma.$transaction(async (tx) => {
        const created = await tx.item.create({
          data: {
            sku,
            name: parsed.data.name,
            type: parsed.data.type,
            unit: parsed.data.unit.toUpperCase(),
            minimumStock: roundQty(parsed.data.minimumStock),
            currentStock: openingQty,
            isActive: parsed.data.isActive,
          },
        });

        if (openingQty > 0) {
          await tx.inventoryTransaction.create({
            data: {
              itemId: created.id,
              transactionType: "OPENING",
              quantity: openingQty,
              balanceAfter: openingQty,
              referenceType: "ITEM_MASTER",
              referenceId: created.sku,
              notes: `Saldo awal item baru ${created.name} (${created.sku})`,
              createdById: user.id,
            },
          });
        }
      });
    }

    revalidatePath("/master-data/items");
    revalidatePath("/inventory/stock");
    revalidatePath("/dashboard");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal menyimpan data item.",
    };
  }
}

export async function toggleItemStatusAction(itemId: string) {
  try {
    await requireAuth(["ADMIN", "PPIC", "WAREHOUSE"]);
    const item = await prisma.item.findUnique({ where: { id: itemId } });
    if (!item) {
      return { success: false, error: "Item tidak ditemukan." };
    }

    await prisma.item.update({
      where: { id: itemId },
      data: { isActive: !item.isActive },
    });

    revalidatePath("/master-data/items");
    revalidatePath("/inventory/stock");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal mengubah status item.",
    };
  }
}

export async function deleteItemAction(itemId: string) {
  try {
    await requireAuth(["ADMIN", "PPIC"]);
    const item = await prisma.item.findUnique({
      where: { id: itemId },
      include: {
        _count: {
          select: {
            inventoryTransactions: true,
            productionOrders: true,
            productionOrderMaterials: true,
            purchaseRequestItems: true,
            goodsReceiptItems: true,
            bomAsProduct: true,
            bomAsMaterial: true,
          },
        },
      },
    });

    if (!item) {
      return { success: false, error: "Item tidak ditemukan." };
    }

    const totalHistory =
      item._count.inventoryTransactions +
      item._count.productionOrders +
      item._count.productionOrderMaterials +
      item._count.purchaseRequestItems +
      item._count.goodsReceiptItems +
      item._count.bomAsProduct +
      item._count.bomAsMaterial;

    if (totalHistory > 0) {
      return {
        success: false,
        error:
          "Item ini sudah memiliki histori transaksi atau terdaftar di BOM sehingga tidak boleh dihapus. Gunakan fitur Nonaktifkan.",
      };
    }

    await prisma.item.delete({ where: { id: itemId } });
    revalidatePath("/master-data/items");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal menghapus item.",
    };
  }
}

export async function saveBOMItemAction(input: {
  id?: string;
  productId: string;
  materialId: string;
  quantityPerUnit: number;
}) {
  try {
    await requireAuth(["ADMIN", "PPIC"]);
    const parsed = bomItemSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.errors[0]?.message || "Data BOM tidak valid.",
      };
    }

    if (parsed.data.productId === parsed.data.materialId) {
      return {
        success: false,
        error: "Produk dan komponen material tidak boleh item yang sama.",
      };
    }

    const [product, material] = await Promise.all([
      prisma.item.findUnique({ where: { id: parsed.data.productId } }),
      prisma.item.findUnique({ where: { id: parsed.data.materialId } }),
    ]);

    if (!product || product.type !== "FINISHED_GOOD") {
      return {
        success: false,
        error: "Produk utama BOM harus bertipe FINISHED_GOOD.",
      };
    }

    if (!material || material.type !== "RAW_MATERIAL") {
      return {
        success: false,
        error: "Komponen BOM harus bertipe RAW_MATERIAL.",
      };
    }

    if (input.id) {
      await prisma.bOMItem.update({
        where: { id: input.id },
        data: {
          quantityPerUnit: roundQty(parsed.data.quantityPerUnit),
        },
      });
    } else {
      await prisma.bOMItem.upsert({
        where: {
          productId_materialId: {
            productId: parsed.data.productId,
            materialId: parsed.data.materialId,
          },
        },
        update: {
          quantityPerUnit: roundQty(parsed.data.quantityPerUnit),
        },
        create: {
          productId: parsed.data.productId,
          materialId: parsed.data.materialId,
          quantityPerUnit: roundQty(parsed.data.quantityPerUnit),
        },
      });
    }

    revalidatePath("/master-data/bom");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal menyimpan komponen BOM.",
    };
  }
}

export async function deleteBOMItemAction(bomId: string) {
  try {
    await requireAuth(["ADMIN", "PPIC"]);
    await prisma.bOMItem.delete({ where: { id: bomId } });
    revalidatePath("/master-data/bom");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal menghapus komponen BOM.",
    };
  }
}

export async function saveSupplierAction(input: {
  id?: string;
  supplierCode: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  isActive: boolean;
}) {
  try {
    await requireAuth(["ADMIN", "PURCHASING"]);
    const parsed = supplierSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.errors[0]?.message || "Data supplier tidak valid.",
      };
    }

    const code = parsed.data.supplierCode.toUpperCase().trim();
    const existing = await prisma.supplier.findUnique({
      where: { supplierCode: code },
    });
    if (existing && existing.id !== input.id) {
      return {
        success: false,
        error: `Kode supplier ${code} sudah digunakan.`,
      };
    }

    if (input.id) {
      await prisma.supplier.update({
        where: { id: input.id },
        data: {
          supplierCode: code,
          name: parsed.data.name,
          contactPerson: parsed.data.contactPerson,
          phone: parsed.data.phone,
          email: parsed.data.email,
          address: parsed.data.address,
          isActive: parsed.data.isActive,
        },
      });
    } else {
      await prisma.supplier.create({
        data: {
          supplierCode: code,
          name: parsed.data.name,
          contactPerson: parsed.data.contactPerson,
          phone: parsed.data.phone,
          email: parsed.data.email,
          address: parsed.data.address,
          isActive: parsed.data.isActive,
        },
      });
    }

    revalidatePath("/master-data/suppliers");
    revalidatePath("/procurement/requests");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal menyimpan data supplier.",
    };
  }
}
