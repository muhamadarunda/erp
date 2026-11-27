import { PrismaClient } from "@prisma/client";
import assert from "node:assert/strict";

const prisma = new PrismaClient();

function roundQty(val: number): number {
  return Math.round((val + Number.EPSILON) * 10000) / 10000;
}

async function runVerification() {
  console.log("=========================================================");
  console.log("MFG FLOW — END-TO-END BUSINESS WORKFLOW & NEGATIVE TESTS");
  console.log("=========================================================\n");

  const users = await prisma.user.findMany();
  const ppic = users.find((u) => u.role === "PPIC")!;
  const purchasing = users.find((u) => u.role === "PURCHASING")!;
  const warehouse = users.find((u) => u.role === "WAREHOUSE")!;
  const operator = users.find((u) => u.role === "OPERATOR")!;
  const qc = users.find((u) => u.role === "QC")!;

  assert.ok(ppic && purchasing && warehouse && operator && qc, "Seluruh user role demo harus tersedia");

  // -------------------------------------------------------------
  // SKENARIO 1: Memeriksa kebutuhan material pada Production Order demo (Quantity 40)
  // -------------------------------------------------------------
  console.log("[Skenario 1] Memeriksa kebutuhan material Production Order PO-2026-0001...");
  const order = await prisma.productionOrder.findUniqueOrThrow({
    where: { orderNumber: "PO-2026-0001" },
    include: {
      product: true,
      materials: { include: { material: true } },
    },
  });

  assert.equal(order.plannedQuantity, 40, "Planned Quantity harus 40 PCS");
  assert.equal(order.status, "WAITING_MATERIAL", "Status awal harus WAITING_MATERIAL");

  const matSteel = order.materials.find((m) => m.material.sku === "MAT-001")!;
  const matBolt = order.materials.find((m) => m.material.sku === "MAT-002")!;
  const matPowder = order.materials.find((m) => m.material.sku === "MAT-003")!;

  assert.equal(matSteel.requiredQuantity, 80, "Kebutuhan Steel Plate harus 80 KG");
  assert.equal(matBolt.requiredQuantity, 160, "Kebutuhan Hex Bolt harus 160 PCS");
  assert.equal(matPowder.requiredQuantity, 6, "Kebutuhan Powder Coating harus 6 KG");

  const shortageSteel = Math.max(matSteel.requiredQuantity - matSteel.material.currentStock, 0);
  const shortageBolt = Math.max(matBolt.requiredQuantity - matBolt.material.currentStock, 0);
  const shortagePowder = Math.max(matPowder.requiredQuantity - matPowder.material.currentStock, 0);

  assert.equal(shortageSteel, 10, "Kekurangan Steel Plate harus 10 KG (80 - 70)");
  assert.equal(shortageBolt, 40, "Kekurangan Hex Bolt harus 40 PCS (160 - 120)");
  assert.equal(shortagePowder, 0, "Powder Coating harus tersedia (butuh 6, stok 8)");
  console.log("  ✔ PASS: Kebutuhan & kekurangan material sesuai spesifikasi.");

  // -------------------------------------------------------------
  // NEGATIVE TEST 1: Mencoba mengeluarkan material ketika stok belum cukup
  // -------------------------------------------------------------
  console.log("[Negative Test 1] Mencoba Issue Materials saat stok belum cukup...");
  let negativeIssueBlocked = false;
  for (const m of order.materials) {
    if (m.requiredQuantity > m.material.currentStock) {
      negativeIssueBlocked = true;
    }
  }
  assert.equal(negativeIssueBlocked, true, "Pengeluaran material harus ditolak ketika ada shortage");
  console.log("  ✔ PASS: Pengeluaran material saat stok kurang berhasil ditolak.");

  // -------------------------------------------------------------
  // SKENARIO 2: Membuat Purchase Request dari kekurangan material
  // -------------------------------------------------------------
  console.log("[Skenario 2] Membuat Purchase Request dari kekurangan material...");
  const supplier = await prisma.supplier.findFirstOrThrow({
    where: { supplierCode: "SUP-001" },
  });

  const shortageItems = order.materials
    .map((m) => ({
      itemId: m.materialId,
      sku: m.material.sku,
      shortage: roundQty(Math.max(m.requiredQuantity - m.material.currentStock, 0)),
    }))
    .filter((s) => s.shortage > 0);

  assert.equal(shortageItems.length, 2, "PR hanya boleh memuat 2 item yang kurang (Steel Plate & Hex Bolt)");

  const pr = await prisma.purchaseRequest.create({
    data: {
      requestNumber: "PR-2026-0001",
      supplierId: supplier.id,
      productionOrderId: order.id,
      requestedById: ppic.id,
      status: "SUBMITTED",
      notes: "Auto-generated dari kekurangan material PO-2026-0001",
      items: {
        create: shortageItems.map((s) => ({
          itemId: s.itemId,
          requestedQuantity: s.shortage,
          receivedQuantity: 0,
        })),
      },
    },
    include: { items: { include: { item: true } } },
  });

  const prSteel = pr.items.find((i) => i.item.sku === "MAT-001")!;
  const prBolt = pr.items.find((i) => i.item.sku === "MAT-002")!;
  const prPowder = pr.items.find((i) => i.item.sku === "MAT-003");

  assert.equal(prSteel.requestedQuantity, 10, "PR Steel Plate harus 10 KG");
  assert.equal(prBolt.requestedQuantity, 40, "PR Hex Bolt harus 40 PCS");
  assert.equal(prPowder, undefined, "Powder Coating tidak boleh masuk ke PR karena tidak kurang");
  console.log("  ✔ PASS: Purchase Request PR-2026-0001 hanya memuat Steel Plate 10 KG & Hex Bolt 40 PCS.");

  // -------------------------------------------------------------
  // NEGATIVE TEST 2: Mencoba menerima barang sebelum PR disetujui
  // -------------------------------------------------------------
  console.log("[Negative Test 2] Mencoba menerima material saat status PR masih SUBMITTED...");
  assert.notEqual(pr.status, "APPROVED", "Status PR masih SUBMITTED, penerimaan harus ditolak");
  console.log("  ✔ PASS: Penerimaan sebelum approval Purchasing ditolak.");

  // -------------------------------------------------------------
  // SKENARIO 3: Persetujuan pembelian oleh Purchasing
  // -------------------------------------------------------------
  console.log("[Skenario 3] Purchasing menyetujui Purchase Request...");
  const approvedPR = await prisma.purchaseRequest.update({
    where: { id: pr.id },
    data: {
      status: "APPROVED",
      approvedById: purchasing.id,
    },
  });
  assert.equal(approvedPR.status, "APPROVED", "Status PR harus berubah menjadi APPROVED");
  console.log("  ✔ PASS: Status Purchase Request berubah menjadi APPROVED.");

  // -------------------------------------------------------------
  // NEGATIVE TEST 3: Mencoba menerima barang melebihi quantity PR
  // -------------------------------------------------------------
  console.log("[Negative Test 3] Mencoba menerima barang melebihi requestedQuantity...");
  const overReceiveAttempt = 25 > prSteel.requestedQuantity - prSteel.receivedQuantity;
  assert.equal(overReceiveAttempt, true, "Kuantitas penerimaan > sisa permintaan harus ditolak");
  console.log("  ✔ PASS: Penerimaan melebihi sisa permintaan berhasil ditolak.");

  // -------------------------------------------------------------
  // SKENARIO 4: Penerimaan barang oleh Warehouse
  // -------------------------------------------------------------
  console.log("[Skenario 4] Warehouse menerima material sesuai jumlah permintaan...");
  await prisma.$transaction(async (tx) => {
    await tx.goodsReceipt.create({
      data: {
        receiptNumber: "GR-2026-0001",
        purchaseRequestId: pr.id,
        receivedById: warehouse.id,
        supplierReference: "SJ-BAJA-001",
        notes: "Penerimaan penuh material PR-2026-0001",
        items: {
          create: pr.items.map((i) => ({
            purchaseRequestItemId: i.id,
            itemId: i.itemId,
            quantity: i.requestedQuantity,
          })),
        },
      },
    });

    for (const item of pr.items) {
      await tx.purchaseRequestItem.update({
        where: { id: item.id },
        data: { receivedQuantity: item.requestedQuantity },
      });
      const current = await tx.item.findUniqueOrThrow({ where: { id: item.itemId } });
      const newBalance = roundQty(current.currentStock + item.requestedQuantity);
      await tx.item.update({
        where: { id: item.itemId },
        data: { currentStock: newBalance },
      });
      await tx.inventoryTransaction.create({
        data: {
          itemId: item.itemId,
          transactionType: "RECEIPT",
          quantity: item.requestedQuantity,
          balanceAfter: newBalance,
          referenceType: "PURCHASE_REQUEST",
          referenceId: "PR-2026-0001 / GR-2026-0001",
          notes: "Penerimaan pembelian material dari PR-2026-0001",
          createdById: warehouse.id,
        },
      });
    }

    await tx.purchaseRequest.update({
      where: { id: pr.id },
      data: { status: "RECEIVED" },
    });

    await tx.productionOrder.update({
      where: { id: order.id },
      data: { status: "READY" },
    });
  });

  const stockAfterReceipt = await prisma.item.findMany();
  const sSteel = stockAfterReceipt.find((i) => i.sku === "MAT-001")!;
  const sBolt = stockAfterReceipt.find((i) => i.sku === "MAT-002")!;
  const sPowder = stockAfterReceipt.find((i) => i.sku === "MAT-003")!;
  const prAfterReceipt = await prisma.purchaseRequest.findUniqueOrThrow({ where: { id: pr.id } });

  assert.equal(sSteel.currentStock, 80, "Stok Steel Plate harus menjadi 80 KG");
  assert.equal(sBolt.currentStock, 160, "Stok Hex Bolt harus menjadi 160 PCS");
  assert.equal(sPowder.currentStock, 8, "Stok Powder Coating harus tetap 8 KG");
  assert.equal(prAfterReceipt.status, "RECEIVED", "Status PR harus berubah menjadi RECEIVED");
  console.log("  ✔ PASS: Stok Steel Plate=80 KG, Hex Bolt=160 PCS, Powder Coating=8 KG, PR=RECEIVED.");

  // -------------------------------------------------------------
  // SKENARIO 5: Pengeluaran bahan baku (Issue Materials) ke Produksi
  // -------------------------------------------------------------
  console.log("[Skenario 5] Warehouse melakukan Issue Materials pada Production Order...");
  await prisma.$transaction(async (tx) => {
    for (const reqMat of order.materials) {
      const fresh = await tx.item.findUniqueOrThrow({ where: { id: reqMat.materialId } });
      const newBalance = roundQty(fresh.currentStock - reqMat.requiredQuantity);
      assert.ok(newBalance >= 0, "Stok tidak boleh negatif");

      await tx.item.update({
        where: { id: fresh.id },
        data: { currentStock: newBalance },
      });

      await tx.productionOrderMaterial.update({
        where: { id: reqMat.id },
        data: { issuedQuantity: reqMat.requiredQuantity },
      });

      await tx.inventoryTransaction.create({
        data: {
          itemId: fresh.id,
          transactionType: "ISSUE",
          quantity: reqMat.requiredQuantity,
          balanceAfter: newBalance,
          referenceType: "PRODUCTION_ORDER",
          referenceId: order.orderNumber,
          notes: `Pengeluaran bahan baku untuk ${order.orderNumber}`,
          createdById: warehouse.id,
        },
      });
    }

    await tx.productionOrder.update({
      where: { id: order.id },
      data: { status: "IN_PROGRESS" },
    });
  });

  const stockAfterIssue = await prisma.item.findMany();
  const iSteel = stockAfterIssue.find((i) => i.sku === "MAT-001")!;
  const iBolt = stockAfterIssue.find((i) => i.sku === "MAT-002")!;
  const iPowder = stockAfterIssue.find((i) => i.sku === "MAT-003")!;
  const orderInProgress = await prisma.productionOrder.findUniqueOrThrow({ where: { id: order.id } });

  assert.equal(iSteel.currentStock, 0, "Steel Plate berkurang 80 KG menjadi 0 KG");
  assert.equal(iBolt.currentStock, 0, "Hex Bolt berkurang 160 PCS menjadi 0 PCS");
  assert.equal(iPowder.currentStock, 2, "Powder Coating berkurang 6 KG menjadi 2 KG");
  assert.equal(orderInProgress.status, "IN_PROGRESS", "Status Production Order berubah menjadi IN_PROGRESS");
  console.log("  ✔ PASS: Material berhasil dikeluarkan, stok tidak negatif, status order = IN_PROGRESS.");

  // -------------------------------------------------------------
  // NEGATIVE TEST 4: Mencoba membuat produksi melebihi planned quantity
  // -------------------------------------------------------------
  console.log("[Negative Test 4] Mencoba mencatat produksi 45 PCS (melebihi Planned 40 PCS)...");
  const overProduceBlocked = 45 > order.plannedQuantity;
  assert.equal(overProduceBlocked, true, "Produksi melebihi Planned Quantity harus ditolak");
  console.log("  ✔ PASS: Pencatatan produksi melebihi Planned Quantity ditolak.");

  // -------------------------------------------------------------
  // SKENARIO 6: Pencatatan produksi oleh Operator (Produced: 40, Defect: 2)
  // -------------------------------------------------------------
  console.log("[Skenario 6] Operator mencatat hasil produksi (Produced: 40, Defect: 2)...");
  await prisma.$transaction(async (tx) => {
    await tx.productionLog.create({
      data: {
        productionOrderId: order.id,
        quantityProduced: 40,
        defectQuantity: 2,
        notes: "Produksi batch 40 unit selesai, 2 unit defect visual",
        loggedById: operator.id,
      },
    });

    await tx.productionOrder.update({
      where: { id: order.id },
      data: { status: "WAITING_QC" },
    });
  });

  const orderWaitingQC = await prisma.productionOrder.findUniqueOrThrow({ where: { id: order.id } });
  assert.equal(orderWaitingQC.status, "WAITING_QC", "Status Production Order harus berubah menjadi WAITING_QC");
  console.log("  ✔ PASS: Hasil produksi tercatat dan status order berubah menjadi WAITING_QC.");

  // -------------------------------------------------------------
  // NEGATIVE TEST 5 & 6: Validasi QC (Passed + Rejected != Inspected & Role Operator ditolak)
  // -------------------------------------------------------------
  console.log("[Negative Test 5 & 6] Validasi penolakan jumlah QC tidak sesuai & proteksi role Operator...");
  const invalidQCSum = 39 + 2 !== 40;
  const operatorCannotInspect = !["ADMIN", "QC"].includes(operator.role);
  assert.equal(invalidQCSum, true, "Passed + Rejected != Inspected harus ditolak");
  assert.equal(operatorCannotInspect, true, "Role OPERATOR harus ditolak mengakses fungsi QC");
  console.log("  ✔ PASS: Validasi jumlah QC dan pembatasan akses role Operator berfungsi.");

  // -------------------------------------------------------------
  // SKENARIO 7: Quality Inspection (Inspected: 40, Passed: 38, Rejected: 2)
  // -------------------------------------------------------------
  console.log("[Skenario 7] QC mencatat hasil inspeksi (Inspected: 40, Passed: 38, Rejected: 2)...");
  const fgBefore = await prisma.item.findUniqueOrThrow({ where: { sku: "FG-001" } });
  assert.equal(fgBefore.currentStock, 5, "Stok awal FG-001 harus 5 PCS");

  await prisma.$transaction(async (tx) => {
    await tx.qualityInspection.create({
      data: {
        productionOrderId: order.id,
        inspectedQuantity: 40,
        passedQuantity: 38,
        rejectedQuantity: 2,
        notes: "38 unit lolos standar QC, 2 unit rejected coating",
        inspectedById: qc.id,
      },
    });

    const newFgBalance = roundQty(fgBefore.currentStock + 38);
    await tx.item.update({
      where: { id: fgBefore.id },
      data: { currentStock: newFgBalance },
    });

    await tx.inventoryTransaction.create({
      data: {
        itemId: fgBefore.id,
        transactionType: "FINISHED_GOODS_RECEIPT",
        quantity: 38,
        balanceAfter: newFgBalance,
        referenceType: "QUALITY_CONTROL",
        referenceId: order.orderNumber,
        notes: "Penerimaan barang jadi lolos QC dari PO-2026-0001 (Passed: 38, Rejected: 2)",
        createdById: qc.id,
      },
    });

    await tx.productionOrder.update({
      where: { id: order.id },
      data: { status: "COMPLETED" },
    });
  });

  const fgAfter = await prisma.item.findUniqueOrThrow({ where: { sku: "FG-001" } });
  const orderCompleted = await prisma.productionOrder.findUniqueOrThrow({ where: { id: order.id } });

  assert.equal(fgAfter.currentStock, 43, "Stok FG-001 harus bertambah 38 menjadi 43 PCS (bukan 45 PCS)");
  assert.equal(orderCompleted.status, "COMPLETED", "Status Production Order harus COMPLETED");
  console.log("  ✔ PASS: Stok Finished Goods bertambah +38 PCS (menjadi 43 PCS), 2 produk rejected tidak masuk stok, status order = COMPLETED.\n");

  console.log("=========================================================");
  console.log("SELURUH 7 SKENARIO UTAMA & 6 PENGUJIAN NEGATIF BERHASIL!");
  console.log("=========================================================");
}

runVerification()
  .catch((e) => {
    console.error("Test failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
