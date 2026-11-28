import Link from "next/link";
import { prisma } from "@/lib/db/prisma";
import { getSessionUser } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { formatDate, formatDateTime, formatNumber } from "@/lib/utils";
import {
  Factory,
  AlertTriangle,
  PackageCheck,
  FileSpreadsheet,
  ShieldCheck,
  Boxes,
  ArrowRight,
  Clock,
  CheckCircle2,
  Activity,
} from "lucide-react";

export const dynamic = "force-dynamic";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ denied?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const params = await searchParams;

  const [
    allOrders,
    allItems,
    pendingPRs,
    recentMovements,
    productionLogAgg,
    qualityInspectionAgg,
  ] = await Promise.all([
    prisma.productionOrder.findMany({
      include: {
        product: { select: { name: true, unit: true } },
        materials: { select: { materialId: true, requiredQuantity: true } },
        productionLogs: { select: { quantityProduced: true } },
        qualityInspections: {
          select: { inspectedQuantity: true, passedQuantity: true },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.item.findMany({
      where: { isActive: true },
      orderBy: { sku: "asc" },
    }),
    prisma.purchaseRequest.findMany({
      where: {
        status: {
          in: ["DRAFT", "SUBMITTED", "APPROVED", "PARTIALLY_RECEIVED"],
        },
      },
      include: {
        supplier: true,
        requestedBy: { select: { id: true, name: true, role: true } },
        productionOrder: { select: { orderNumber: true } },
        items: {
          include: { item: { select: { name: true, unit: true } } },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.inventoryTransaction.findMany({
      include: {
        item: { select: { name: true, unit: true } },
        createdBy: { select: { id: true, name: true, role: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
    prisma.productionLog.aggregate({
      _sum: { quantityProduced: true },
    }),
    prisma.qualityInspection.aggregate({
      _sum: { passedQuantity: true, inspectedQuantity: true },
    }),
  ]);

  // 7 Required KPIs computed from database
  const activeOrdersCount = allOrders.filter((o) =>
    ["WAITING_MATERIAL", "READY", "IN_PROGRESS", "WAITING_QC"].includes(o.status)
  ).length;

  const waitingMaterialOrdersCount = allOrders.filter(
    (o) => o.status === "WAITING_MATERIAL"
  ).length;

  const lowStockMaterials = allItems.filter(
    (i) => i.type === "RAW_MATERIAL" && i.currentStock < i.minimumStock
  );

  // Also include materials that have active shortage against active WAITING_MATERIAL orders
  const materialShortageMap = new Map<
    string,
    {
      sku: string;
      name: string;
      unit: string;
      currentStock: number;
      minimumStock: number;
      requiredByOrders: number;
      shortageQty: number;
    }
  >();

  for (const item of allItems.filter((i) => i.type === "RAW_MATERIAL")) {
    let requiredTotal = 0;
    for (const ord of allOrders.filter((o) =>
      ["WAITING_MATERIAL", "READY"].includes(o.status)
    )) {
      const m = ord.materials.find((mat) => mat.materialId === item.id);
      if (m) requiredTotal += m.requiredQuantity;
    }
    const shortage = Math.max(requiredTotal - item.currentStock, 0);
    if (item.currentStock <= item.minimumStock || shortage > 0) {
      materialShortageMap.set(item.id, {
        sku: item.sku,
        name: item.name,
        unit: item.unit,
        currentStock: item.currentStock,
        minimumStock: item.minimumStock,
        requiredByOrders: requiredTotal,
        shortageQty: shortage,
      });
    }
  }

  const pendingApprovalPRCount = pendingPRs.filter((pr) =>
    ["DRAFT", "SUBMITTED"].includes(pr.status)
  ).length;

  const totalCompletedProductionQty =
    productionLogAgg._sum.quantityProduced ?? 0;

  const waitingQCProductQty = allOrders
    .filter((o) => o.status === "WAITING_QC")
    .reduce((acc, o) => {
      const produced = o.productionLogs.reduce(
        (s, l) => s + l.quantityProduced,
        0
      );
      const inspected = o.qualityInspections.reduce(
        (s, q) => s + q.inspectedQuantity,
        0
      );
      return acc + Math.max(produced - inspected, 0);
    }, 0);

  const totalFinishedGoodsAvailable = allItems
    .filter((i) => i.type === "FINISHED_GOOD")
    .reduce((acc, i) => acc + i.currentStock, 0);

  const totalPassedQC = qualityInspectionAgg._sum.passedQuantity ?? 0;
  const totalInspectedQC = qualityInspectionAgg._sum.inspectedQuantity ?? 0;
  const passRate =
    totalInspectedQC > 0
      ? ((totalPassedQC / totalInspectedQC) * 100).toFixed(1)
      : "100.0";

  // Role-specific operational callout
  const roleCallouts: Record<
    string,
    { title: string; desc: string; actionLabel: string; actionHref: string }
  > = {
    PPIC: {
      title: "Fokus PPIC: Perencanaan Produksi & Kebutuhan Material (BOM)",
      desc: `Terdapat ${waitingMaterialOrdersCount} Production Order berstatus Waiting Material. Periksa kekurangan bahan baku dan buat Purchase Request.`,
      actionLabel: "Kelola Production Orders",
      actionHref: "/production/orders",
    },
    PURCHASING: {
      title: "Fokus Purchasing: Persetujuan Permintaan Pembelian Material",
      desc: `Terdapat ${pendingApprovalPRCount} Purchase Request yang menunggu verifikasi dan persetujuan pengadaan.`,
      actionLabel: "Proses Purchase Requests",
      actionHref: "/procurement/requests",
    },
    WAREHOUSE: {
      title: "Fokus Warehouse: Penerimaan Material PR & Pengeluaran ke Produksi",
      desc: "Terima barang dari Purchase Request yang sudah disetujui dan lakukan Issue Materials untuk Production Order yang siap jalan.",
      actionLabel: "Buka Purchase Requests & Receipt",
      actionHref: "/procurement/requests",
    },
    OPERATOR: {
      title: "Fokus Operator Lini Produksi: Pencatatan Output & Defect",
      desc: "Catat realisasi hasil produksi harian pada Production Order yang sudah berstatus IN_PROGRESS.",
      actionLabel: "Catat Aktivitas Produksi",
      actionHref: "/production/orders",
    },
    QC: {
      title: "Fokus Quality Control: Inspeksi Akhir & Serah Terima Barang Jadi",
      desc: `Terdapat ${formatNumber(waitingQCProductQty)} PCS hasil produksi yang menunggu inspeksi QC sebelum masuk ke stok Finished Goods.`,
      actionLabel: "Lakukan Inspeksi QC",
      actionHref: "/quality/inspections",
    },
    MANAGEMENT: {
      title: "Ringkasan Eksekutif Plant Management — PT Sinar Komponen Nusantara",
      desc: `Quality Pass Rate saat ini ${passRate}% dengan total stok barang jadi siap kirim sebanyak ${formatNumber(totalFinishedGoodsAvailable)} PCS.`,
      actionLabel: "Lihat Laporan Operasional",
      actionHref: "/reports",
    },
    ADMIN: {
      title: "Mode Administrator Sistem (Full Access Demo)",
      desc: "Anda memiliki akses ke seluruh tahapan alur operasional dari PPIC, Purchasing, Warehouse, Produksi, hingga QC.",
      actionLabel: "Buka Production Orders",
      actionHref: "/production/orders",
    },
  };

  const callout = roleCallouts[user.role] || roleCallouts["ADMIN"];

  return (
    <div className="space-y-6">
      {params.denied && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs font-medium text-amber-800">
          Halaman yang Anda tuju tidak tersedia untuk role{" "}
          <strong>{user.role}</strong>. Anda diarahkan kembali ke Dashboard.
        </div>
      )}

      {/* Role Context Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-blue-200 bg-gradient-to-r from-slate-900 to-slate-800 p-5 text-white shadow-sm sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-300">
            <Activity className="h-4 w-4" />
            <span>{callout.title}</span>
          </div>
          <p className="mt-1 text-xs text-slate-300 sm:text-sm">
            {callout.desc}
          </p>
        </div>
        <Link
          href={callout.actionHref}
          className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-500"
        >
          <span>{callout.actionLabel}</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* 7 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Production Order Aktif
            </span>
            <div className="rounded-lg bg-blue-50 p-2 text-blue-600">
              <Factory className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-slate-900">
            {activeOrdersCount}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Total order berjalan di lantai produksi
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Order Menunggu Material
            </span>
            <div className="rounded-lg bg-amber-50 p-2 text-amber-600">
              <Clock className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-amber-600">
            {waitingMaterialOrdersCount}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Tertahan karena kekurangan bahan baku
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Material di Bawah Minimum / Kurang
            </span>
            <div className="rounded-lg bg-rose-50 p-2 text-rose-600">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-rose-600">
            {lowStockMaterials.length}
            <span className="ml-1.5 text-xs font-normal text-slate-500">
              ({materialShortageMap.size} item alert)
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Stok kritis atau kurang terhadap BOM
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              PR Menunggu Persetujuan
            </span>
            <div className="rounded-lg bg-indigo-50 p-2 text-indigo-600">
              <FileSpreadsheet className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-indigo-600">
            {pendingApprovalPRCount}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Permintaan pembelian perlu review Purchasing
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Produksi Selesai
            </span>
            <div className="rounded-lg bg-emerald-50 p-2 text-emerald-600">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-slate-900">
            {formatNumber(totalCompletedProductionQty)}{" "}
            <span className="text-xs font-medium text-slate-500">PCS</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Akumulasi output yang dicatat operator
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Produk Menunggu Inspeksi QC
            </span>
            <div className="rounded-lg bg-purple-50 p-2 text-purple-600">
              <ShieldCheck className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-purple-600">
            {formatNumber(waitingQCProductQty)}{" "}
            <span className="text-xs font-medium text-slate-500">PCS</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Menunggu pemeriksaan final QC
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:col-span-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Barang Jadi Tersedia (Finished Goods)
            </span>
            <div className="rounded-lg bg-blue-50 p-2 text-blue-600">
              <PackageCheck className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <div>
              <span className="text-2xl font-bold text-emerald-700">
                {formatNumber(totalFinishedGoodsAvailable)}
              </span>
              <span className="ml-1.5 text-xs font-semibold text-slate-500">
                PCS (Steel Mounting Bracket & FG lainnya)
              </span>
            </div>
            <div className="text-right">
              <span className="text-xs font-medium text-slate-500">
                QC Pass Rate:{" "}
              </span>
              <span className="text-sm font-bold text-slate-900">
                {passRate}%
              </span>
            </div>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Hanya produk yang lolos inspeksi QC yang otomatis masuk ke stok
            Finished Goods
          </p>
        </div>
      </div>

      {/* Production Progress Chart & Material Shortage Watch */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Production Chart */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Grafik Realisasi Produksi & Inspeksi QC per Order
              </h2>
              <p className="text-xs text-slate-500">
                Perbandingan Planned Quantity vs Actual Produced vs Passed QC
              </p>
            </div>
            <Link
              href="/production/orders"
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              Lihat Semua Order →
            </Link>
          </div>

          <div className="mt-4 space-y-4">
            {allOrders.slice(0, 5).map((order) => {
              const actualProduced = order.productionLogs.reduce(
                (acc, l) => acc + l.quantityProduced,
                0
              );
              const passedQC = order.qualityInspections.reduce(
                (acc, q) => acc + q.passedQuantity,
                0
              );
              const producedPct = Math.min(
                Math.round((actualProduced / order.plannedQuantity) * 100),
                100
              );
              const passedPct = Math.min(
                Math.round((passedQC / order.plannedQuantity) * 100),
                100
              );

              return (
                <div
                  key={order.id}
                  className="rounded-lg border border-slate-100 bg-slate-50/60 p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/production/orders/${order.id}`}
                        className="font-mono text-xs font-bold text-blue-600 hover:underline"
                      >
                        {order.orderNumber}
                      </Link>
                      <span className="text-xs font-semibold text-slate-800">
                        {order.product.name}
                      </span>
                    </div>
                    <StatusBadge status={order.status} />
                  </div>

                  <div className="mt-2.5 grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <span className="text-slate-500">Planned: </span>
                      <span className="font-semibold text-slate-900">
                        {formatNumber(order.plannedQuantity)}{" "}
                        {order.product.unit}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">Produced: </span>
                      <span className="font-semibold text-indigo-700">
                        {formatNumber(actualProduced)} {order.product.unit} (
                        {producedPct}%)
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">QC Passed: </span>
                      <span className="font-semibold text-emerald-700">
                        {formatNumber(passedQC)} {order.product.unit}
                      </span>
                    </div>
                  </div>

                  {/* Dual Visual Bar */}
                  <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full bg-blue-600 transition-all"
                      style={{ width: `${Math.max(producedPct, 4)}%` }}
                    />
                  </div>
                  {passedPct > 0 && (
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-emerald-700">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-emerald-100">
                        <div
                          className="h-full bg-emerald-600"
                          style={{ width: `${passedPct}%` }}
                        />
                      </div>
                      <span>QC Lolos: {passedPct}% dari rencana</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Low Stock & Shortage Material Table */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Peringatan Stok & Kekurangan Material
              </h2>
              <p className="text-xs text-slate-500">
                Monitoring kesesuaian stok bahan baku terhadap BOM
              </p>
            </div>
            <Link
              href="/inventory/stock"
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              Stok Lengkap →
            </Link>
          </div>

          <div className="mt-4 space-y-2.5">
            {Array.from(materialShortageMap.values()).length === 0 ? (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-4 text-center text-xs text-emerald-800">
                Seluruh stok bahan baku berada di atas batas minimum dan
                mencukupi kebutuhan produksi aktif.
              </div>
            ) : (
              Array.from(materialShortageMap.values()).map((mat) => (
                <div
                  key={mat.sku}
                  className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-slate-700">
                        {mat.sku}
                      </span>
                      <span className="font-semibold text-slate-900">
                        {mat.name}
                      </span>
                    </div>
                    <div className="mt-1 text-slate-500">
                      Stok:{" "}
                      <strong className="text-slate-800">
                        {formatNumber(mat.currentStock)} {mat.unit}
                      </strong>{" "}
                      • Min: {formatNumber(mat.minimumStock)} {mat.unit}
                      {mat.requiredByOrders > 0 && (
                        <>
                          {" "}
                          • Butuh Order:{" "}
                          <strong className="text-slate-800">
                            {formatNumber(mat.requiredByOrders)} {mat.unit}
                          </strong>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="text-right">
                    {mat.shortageQty > 0 ? (
                      <div>
                        <StatusBadge status="SHORTAGE" />
                        <div className="mt-1 font-bold text-rose-600">
                          Kurang {formatNumber(mat.shortageQty)} {mat.unit}
                        </div>
                      </div>
                    ) : (
                      <StatusBadge status="LOW_STOCK" />
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Bottom Grid: Recent Production Orders, Active Purchase Requests, Recent Inventory Movements */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Active Purchase Requests */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Purchase Request Perlu Diproses
              </h2>
              <p className="text-xs text-slate-500">
                Permintaan pembelian yang menunggu approval atau penerimaan
                gudang
              </p>
            </div>
            <Link
              href="/procurement/requests"
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              Buka Procurement →
            </Link>
          </div>

          <div className="mt-4 overflow-x-auto">
            {pendingPRs.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                Belum ada Purchase Request yang sedang menunggu proses.
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="pb-2 font-semibold">No. PR</th>
                    <th className="pb-2 font-semibold">Ref. Order</th>
                    <th className="pb-2 font-semibold">Item Material</th>
                    <th className="pb-2 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pendingPRs.slice(0, 5).map((pr) => (
                    <tr key={pr.id}>
                      <td className="py-2.5 font-mono font-bold text-blue-600">
                        <Link href="/procurement/requests">
                          {pr.requestNumber}
                        </Link>
                      </td>
                      <td className="py-2.5 font-mono text-slate-600">
                        {pr.productionOrder?.orderNumber || "Manual"}
                      </td>
                      <td className="py-2.5 text-slate-700">
                        {pr.items
                          .map(
                            (i) =>
                              `${i.item.name} (${formatNumber(i.requestedQuantity)} ${i.item.unit})`
                          )
                          .join(", ")}
                      </td>
                      <td className="py-2.5">
                        <StatusBadge status={pr.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Latest Inventory Transactions */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Aktivitas Transaksi Persediaan Terakhir
              </h2>
              <p className="text-xs text-slate-500">
                Jejak audit mutasi stok bahan baku dan barang jadi
              </p>
            </div>
            <Link
              href="/inventory/movements"
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              Histori Lengkap →
            </Link>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="pb-2 font-semibold">Waktu</th>
                  <th className="pb-2 font-semibold">Item</th>
                  <th className="pb-2 font-semibold">Tipe</th>
                  <th className="pb-2 text-right font-semibold">Qty</th>
                  <th className="pb-2 text-right font-semibold">Saldo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentMovements.map((trx) => (
                  <tr key={trx.id}>
                    <td className="py-2 text-slate-500">
                      {formatDateTime(trx.createdAt)}
                    </td>
                    <td className="py-2 font-medium text-slate-800">
                      {trx.item.name}
                    </td>
                    <td className="py-2">
                      <StatusBadge status={trx.transactionType} />
                    </td>
                    <td className="py-2 text-right font-mono font-semibold text-slate-900">
                      {formatNumber(trx.quantity)} {trx.item.unit}
                    </td>
                    <td className="py-2 text-right font-mono text-slate-600">
                      {formatNumber(trx.balanceAfter)} {trx.item.unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
