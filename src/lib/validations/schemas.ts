import { z } from "zod";
import { ITEM_TYPES, PO_STATUSES, PR_STATUSES, ROLES } from "@/lib/constants";

export const loginSchema = z.object({
  email: z.string().email("Format email tidak valid"),
  password: z.string().min(4, "Password minimal 4 karakter"),
});

export const itemSchema = z.object({
  sku: z.string().trim().min(2, "SKU minimal 2 karakter").max(30),
  name: z.string().trim().min(2, "Nama item minimal 2 karakter").max(100),
  type: z.enum(ITEM_TYPES, {
    errorMap: () => ({ message: "Jenis item harus RAW_MATERIAL atau FINISHED_GOOD" }),
  }),
  unit: z.string().trim().min(1, "Satuan wajib diisi").max(20),
  minimumStock: z.coerce.number().min(0, "Minimum stok tidak boleh negatif"),
  initialStock: z.coerce.number().min(0, "Saldo awal tidak boleh negatif").optional(),
  isActive: z.boolean().default(true),
});

export const bomItemSchema = z.object({
  productId: z.string().min(1, "Produk barang jadi wajib dipilih"),
  materialId: z.string().min(1, "Material bahan baku wajib dipilih"),
  quantityPerUnit: z.coerce.number().gt(0, "Kebutuhan per produk harus lebih besar dari 0"),
});

export const supplierSchema = z.object({
  supplierCode: z.string().trim().min(2, "Kode supplier minimal 2 karakter").max(30),
  name: z.string().trim().min(2, "Nama supplier minimal 2 karakter").max(100),
  contactPerson: z.string().trim().min(2, "Nama kontak wajib diisi").max(100),
  phone: z.string().trim().min(5, "Nomor telepon wajib diisi").max(30),
  email: z.string().trim().email("Email supplier tidak valid"),
  address: z.string().trim().min(5, "Alamat supplier wajib diisi").max(255),
  isActive: z.boolean().default(true),
});

export const stockAdjustmentSchema = z.object({
  itemId: z.string().min(1, "Item wajib dipilih"),
  adjustmentType: z.enum(["ADD", "SUBTRACT"]),
  quantity: z.coerce.number().gt(0, "Kuantitas koreksi harus lebih dari 0"),
  notes: z.string().trim().min(3, "Alasan koreksi stok wajib diisi"),
});

export const manualPurchaseRequestSchema = z.object({
  supplierId: z.string().optional(),
  productionOrderId: z.string().optional(),
  notes: z.string().optional(),
  items: z
    .array(
      z.object({
        itemId: z.string().min(1, "Material wajib dipilih"),
        requestedQuantity: z.coerce.number().gt(0, "Quantity permintaan harus > 0"),
      })
    )
    .min(1, "Minimal pilih 1 item material"),
});

export const receivePurchaseRequestSchema = z.object({
  purchaseRequestId: z.string().min(1, "ID Purchase Request wajib diisi"),
  supplierReference: z.string().optional(),
  notes: z.string().optional(),
  items: z
    .array(
      z.object({
        purchaseRequestItemId: z.string().min(1),
        quantity: z.coerce.number().min(0, "Kuantitas penerimaan tidak boleh negatif"),
      })
    )
    .min(1, "Daftar item penerimaan tidak boleh kosong"),
});

export const createProductionOrderSchema = z.object({
  productId: z.string().min(1, "Produk wajib dipilih"),
  plannedQuantity: z.coerce.number().gt(0, "Planned Quantity harus lebih besar dari 0"),
  dueDate: z.string().min(1, "Tanggal target selesai wajib diisi"),
  notes: z.string().optional(),
});

export const logProductionSchema = z.object({
  productionOrderId: z.string().min(1, "Production Order wajib dipilih"),
  quantityProduced: z.coerce.number().gt(0, "Quantity Produced harus lebih besar dari 0"),
  defectQuantity: z.coerce.number().min(0, "Defect Quantity tidak boleh negatif"),
  productionDate: z.string().optional(),
  notes: z.string().optional(),
});

export const qualityInspectionSchema = z.object({
  productionOrderId: z.string().min(1, "Production Order wajib dipilih"),
  inspectedQuantity: z.coerce.number().gt(0, "Inspected Quantity harus lebih dari 0"),
  passedQuantity: z.coerce.number().min(0, "Passed Quantity tidak boleh negatif"),
  rejectedQuantity: z.coerce.number().min(0, "Rejected Quantity tidak boleh negatif"),
  notes: z.string().optional(),
});

export const userSchema = z.object({
  name: z.string().trim().min(2, "Nama lengkap wajib diisi"),
  email: z.string().trim().email("Email tidak valid"),
  role: z.enum(ROLES),
  password: z.string().min(4, "Password minimal 4 karakter").optional(),
  isActive: z.boolean().default(true),
});
