import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding MFG FLOW database for PT Sinar Komponen Nusantara...");

  const passwordHash = await bcrypt.hash("demo123", 10);

  // 1. Seed Users
  const demoUsers = [
    { name: "Budi Santoso (System Admin)", email: "admin@mfgflow.local", role: "ADMIN" },
    { name: "Rina Kartika (PPIC Planner)", email: "ppic@mfgflow.local", role: "PPIC" },
    { name: "Hendra Wijaya (Purchasing)", email: "purchasing@mfgflow.local", role: "PURCHASING" },
    { name: "Agus Pratama (Warehouse)", email: "warehouse@mfgflow.local", role: "WAREHOUSE" },
    { name: "Dedi Kurniawan (Production Operator)", email: "operator@mfgflow.local", role: "OPERATOR" },
    { name: "Siti Rahma (QC Inspector)", email: "qc@mfgflow.local", role: "QC" },
    { name: "Ir. Darmawan Putra (Plant Manager)", email: "manager@mfgflow.local", role: "MANAGEMENT" },
  ];

  const usersByRole: Record<string, { id: string; email: string }> = {};

  for (const u of demoUsers) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: {
        name: u.name,
        role: u.role,
        passwordHash,
        isActive: true,
      },
      create: {
        name: u.name,
        email: u.email,
        role: u.role,
        passwordHash,
        isActive: true,
      },
    });
    usersByRole[u.role] = user;
  }

  // 2. Seed Suppliers
  const demoSuppliers = [
    {
      supplierCode: "SUP-001",
      name: "PT Baja Sukses",
      contactPerson: "Antonius Halim",
      phone: "021-5589102",
      email: "sales@bajasukses.co.id",
      address: "Kawasan Industri Jababeka Blok C-12, Cikarang",
    },
    {
      supplierCode: "SUP-002",
      name: "PT Fastener Indonesia",
      contactPerson: "Dewi Lestari",
      phone: "021-8902341",
      email: "order@fastenerindonesia.co.id",
      address: "Kawasan Industri MM2100 Blok F-08, Bekasi",
    },
    {
      supplierCode: "SUP-003",
      name: "PT Warna Industri",
      contactPerson: "Rahmat Hidayat",
      phone: "021-5901188",
      email: "cs@warnaindustri.co.id",
      address: "Kawasan Industri Jatake Jl. Industri Raya No. 45, Tangerang",
    },
  ];

  for (const s of demoSuppliers) {
    await prisma.supplier.upsert({
      where: { supplierCode: s.supplierCode },
      update: {
        name: s.name,
        contactPerson: s.contactPerson,
        phone: s.phone,
        email: s.email,
        address: s.address,
        isActive: true,
      },
      create: {
        ...s,
        isActive: true,
      },
    });
  }

  // 3. Clean up operational transactions if re-seeding so the demo scenario always starts cleanly
  await prisma.qualityInspection.deleteMany({});
  await prisma.productionLog.deleteMany({});
  await prisma.goodsReceiptItem.deleteMany({});
  await prisma.goodsReceipt.deleteMany({});
  await prisma.purchaseRequestItem.deleteMany({});
  await prisma.purchaseRequest.deleteMany({});
  await prisma.productionOrderMaterial.deleteMany({});
  await prisma.productionOrder.deleteMany({});
  await prisma.inventoryTransaction.deleteMany({});
  await prisma.bOMItem.deleteMany({});

  // 4. Seed Items
  const demoItems = [
    {
      sku: "MAT-001",
      name: "Steel Plate 2mm",
      type: "RAW_MATERIAL",
      unit: "KG",
      currentStock: 70,
      minimumStock: 25,
    },
    {
      sku: "MAT-002",
      name: "Hex Bolt M10",
      type: "RAW_MATERIAL",
      unit: "PCS",
      currentStock: 120,
      minimumStock: 50,
    },
    {
      sku: "MAT-003",
      name: "Powder Coating",
      type: "RAW_MATERIAL",
      unit: "KG",
      currentStock: 8,
      minimumStock: 5,
    },
    {
      sku: "FG-001",
      name: "Steel Mounting Bracket",
      type: "FINISHED_GOOD",
      unit: "PCS",
      currentStock: 5,
      minimumStock: 10,
    },
  ];

  const itemsBySku: Record<string, { id: string; sku: string; currentStock: number }> = {};

  for (const itemData of demoItems) {
    const item = await prisma.item.upsert({
      where: { sku: itemData.sku },
      update: {
        name: itemData.name,
        type: itemData.type,
        unit: itemData.unit,
        currentStock: itemData.currentStock,
        minimumStock: itemData.minimumStock,
        isActive: true,
      },
      create: {
        ...itemData,
        isActive: true,
      },
    });
    itemsBySku[item.sku] = item;

    // Create OPENING Inventory Transaction
    await prisma.inventoryTransaction.create({
      data: {
        itemId: item.id,
        transactionType: "OPENING",
        quantity: itemData.currentStock,
        balanceAfter: itemData.currentStock,
        referenceType: "INITIAL_SEED",
        referenceId: "OPENING-2026",
        notes: `Saldo awal persediaan ${itemData.name} (${itemData.sku})`,
        createdById: usersByRole["WAREHOUSE"].id,
      },
    });
  }

  // 5. Seed Bill of Materials (BOM) for FG-001 Steel Mounting Bracket
  const bomComponents = [
    { materialSku: "MAT-001", quantityPerUnit: 2 },
    { materialSku: "MAT-002", quantityPerUnit: 4 },
    { materialSku: "MAT-003", quantityPerUnit: 0.15 },
  ];

  for (const comp of bomComponents) {
    await prisma.bOMItem.create({
      data: {
        productId: itemsBySku["FG-001"].id,
        materialId: itemsBySku[comp.materialSku].id,
        quantityPerUnit: comp.quantityPerUnit,
      },
    });
  }

  // 6. Seed Demo Production Order (PO-2026-0001)
  // Product: Steel Mounting Bracket, Planned Quantity: 40 PCS, Status: WAITING_MATERIAL
  const plannedQty = 40;
  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + 5);

  const demoOrder = await prisma.productionOrder.create({
    data: {
      orderNumber: "PO-2026-0001",
      productId: itemsBySku["FG-001"].id,
      plannedQuantity: plannedQty,
      dueDate,
      status: "WAITING_MATERIAL",
      createdById: usersByRole["PPIC"].id,
      notes: "Order produksi batch utama Steel Mounting Bracket untuk perakitan lini A.",
      materials: {
        create: bomComponents.map((comp) => ({
          materialId: itemsBySku[comp.materialSku].id,
          quantityPerUnitSnapshot: comp.quantityPerUnit,
          requiredQuantity: Number((plannedQty * comp.quantityPerUnit).toFixed(4)),
          issuedQuantity: 0,
        })),
      },
    },
  });

  console.log(`Seed selesai! Demo Production Order: ${demoOrder.orderNumber} (Planned: ${plannedQty} PCS)`);
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
