"use client";

import { useState } from "react";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { CsvExportButton } from "@/components/shared/CsvExportButton";
import { formatDate, formatDateTime, formatNumber } from "@/lib/utils";
import {
  Boxes,
  Factory,
  Hammer,
  ShieldCheck,
  FileSpreadsheet,
} from "lucide-react";

type ReportTab = "INVENTORY" | "ORDERS" | "OUTPUT" | "QC" | "PR";

export function ReportsClient({
  items,
  orders,
  logs,
  inspections,
  purchaseRequests,
}: {
  items: Array<{
    id: string;
    sku: string;
    name: string;
    type: string;
    unit: string;
    currentStock: number;
    minimumStock: number;
    isActive: boolean;
  }>;
  orders: Array<{
    id: string;
    orderNumber: string;
    plannedQuantity: number;
    dueDate: Date | string;
    status: string;
    createdAt: Date | string;
    product: { sku: string; name: string; unit: string };
    createdBy: { name: string };
    productionLogs: Array<{ quantityProduced: number; defectQuantity: number }>;
    qualityInspections: Array<{
      passedQuantity: number;
      rejectedQuantity: number;
    }>;
  }>;
  logs: Array<{
    id: string;
    quantityProduced: number;
    defectQuantity: number;
    productionDate: Date | string;
    notes: string | null;
    loggedBy: { name: string };
    productionOrder: {
      orderNumber: string;
      product: { sku: string; name: string; unit: string };
    };
  }>;
  inspections: Array<{
    id: string;
    inspectedQuantity: number;
    passedQuantity: number;
    rejectedQuantity: number;
    notes: string | null;
    createdAt: Date | string;
    inspectedBy: { name: string };
    productionOrder: {
      orderNumber: string;
      product: { sku: string; name: string; unit: string };
    };
  }>;
  purchaseRequests: Array<{
    id: string;
    requestNumber: string;
    status: string;
    createdAt: Date | string;
    supplier: { name: string } | null;
    productionOrder: { orderNumber: string } | null;
    requestedBy: { name: string };
    items: Array<{
      requestedQuantity: number;
      receivedQuantity: number;
      item: { sku: string; name: string; unit: string };
    }>;
  }>;
}) {
  const [activeTab, setActiveTab] = useState<ReportTab>("INVENTORY");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const inDateRange = (dateVal: Date | string) => {
    const d = new Date(dateVal).getTime();
    if (startDate) {
      const s = new Date(startDate).setHours(0, 0, 0, 0);
      if (d < s) return false;
    }
    if (endDate) {
      const e = new Date(endDate).setHours(23, 59, 59, 999);
      if (d > e) return false;
    }
    return true;
  };

  const filteredOrders = orders.filter((o) => inDateRange(o.createdAt));
  const filteredLogs = logs.filter((l) => inDateRange(l.productionDate));
  const filteredInspections = inspections.filter((q) =>
    inDateRange(q.createdAt)
  );
  const filteredPRs = purchaseRequests.filter((p) => inDateRange(p.createdAt));

  const tabs: Array<{
    id: ReportTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "INVENTORY", label: "Laporan Inventory", icon: Boxes },
    { id: "ORDERS", label: "Laporan Production Order", icon: Factory },
    { id: "OUTPUT", label: "Laporan Production Output", icon: Hammer },
    { id: "QC", label: "Laporan Quality Control", icon: ShieldCheck },
    { id: "PR", label: "Laporan Purchase Request", icon: FileSpreadsheet },
  ];

  return (
    <div className="space-y-5">
      {/* Tab Navigation & Date Filter */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center">
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                  active
                    ? "bg-blue-600 text-white shadow-sm"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {activeTab !== "INVENTORY" && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-slate-600">Filter Tanggal:</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5"
            />
            <span className="text-slate-400">s/d</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5"
            />
            {(startDate || endDate) && (
              <button
                type="button"
                onClick={() => {
                  setStartDate("");
                  setEndDate("");
                }}
                className="text-blue-600 hover:underline"
              >
                Reset
              </button>
            )}
          </div>
        )}
      </div>

      {/* Report 1: Inventory */}
      {activeTab === "INVENTORY" && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Laporan Persediaan Bahan Baku & Barang Jadi
              </h2>
              <p className="text-xs text-slate-500">
                Posisi stok aktual dibandingkan terhadap Minimum Stock
              </p>
            </div>
            <CsvExportButton
              filename="laporan-inventory-mfgflow"
              headers={[
                "SKU",
                "Nama Item",
                "Jenis",
                "Current Stock",
                "Minimum Stock",
                "Satuan",
                "Status",
              ]}
              rows={items.map((i) => [
                i.sku,
                i.name,
                i.type,
                i.currentStock,
                i.minimumStock,
                i.unit,
                i.currentStock <= 0
                  ? "OUT_OF_STOCK"
                  : i.currentStock < i.minimumStock
                  ? "LOW_STOCK"
                  : "NORMAL",
              ])}
            />
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-4 py-2.5">SKU</th>
                  <th className="px-4 py-2.5">Nama Item</th>
                  <th className="px-4 py-2.5">Jenis</th>
                  <th className="px-4 py-2.5 text-right">Current Stock</th>
                  <th className="px-4 py-2.5 text-right">Minimum Stock</th>
                  <th className="px-4 py-2.5">Satuan</th>
                  <th className="px-4 py-2.5">Status Stok</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => {
                  const st =
                    item.currentStock <= 0
                      ? "OUT_OF_STOCK"
                      : item.currentStock < item.minimumStock
                      ? "LOW_STOCK"
                      : "NORMAL";
                  return (
                    <tr key={item.id}>
                      <td className="px-4 py-2.5 font-mono font-bold">
                        {item.sku}
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">
                        {item.name}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge status={item.type} />
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold">
                        {formatNumber(item.currentStock)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono">
                        {formatNumber(item.minimumStock)}
                      </td>
                      <td className="px-4 py-2.5 font-mono">{item.unit}</td>
                      <td className="px-4 py-2.5">
                        <StatusBadge status={st} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Report 2: Production Orders */}
      {activeTab === "ORDERS" && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Laporan Status & Realisasi Production Order
              </h2>
              <p className="text-xs text-slate-500">
                Rekapitulasi perencanaan vs realisasi produksi dan hasil QC
              </p>
            </div>
            <CsvExportButton
              filename="laporan-production-order-mfgflow"
              headers={[
                "Order Number",
                "Tanggal Buat",
                "Produk",
                "Planned Qty",
                "Actual Produced",
                "Passed QC",
                "Rejected QC",
                "Status",
              ]}
              rows={filteredOrders.map((o) => [
                o.orderNumber,
                formatDate(o.createdAt),
                o.product.name,
                o.plannedQuantity,
                o.productionLogs.reduce((s, l) => s + l.quantityProduced, 0),
                o.qualityInspections.reduce((s, q) => s + q.passedQuantity, 0),
                o.qualityInspections.reduce(
                  (s, q) => s + q.rejectedQuantity,
                  0
                ),
                o.status,
              ])}
            />
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-4 py-2.5">No. Order</th>
                  <th className="px-4 py-2.5">Tanggal</th>
                  <th className="px-4 py-2.5">Produk</th>
                  <th className="px-4 py-2.5 text-right">Planned</th>
                  <th className="px-4 py-2.5 text-right">Produced</th>
                  <th className="px-4 py-2.5 text-right">Passed QC</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOrders.map((o) => {
                  const prod = o.productionLogs.reduce(
                    (s, l) => s + l.quantityProduced,
                    0
                  );
                  const pass = o.qualityInspections.reduce(
                    (s, q) => s + q.passedQuantity,
                    0
                  );
                  return (
                    <tr key={o.id}>
                      <td className="px-4 py-2.5 font-mono font-bold text-blue-600">
                        {o.orderNumber}
                      </td>
                      <td className="px-4 py-2.5">{formatDate(o.createdAt)}</td>
                      <td className="px-4 py-2.5 font-semibold">
                        {o.product.name}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono">
                        {formatNumber(o.plannedQuantity)} {o.product.unit}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold">
                        {formatNumber(prod)} {o.product.unit}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold text-emerald-700">
                        {formatNumber(pass)} {o.product.unit}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge status={o.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Report 3: Production Output */}
      {activeTab === "OUTPUT" && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Laporan Aktivitas Output Produksi Operator
              </h2>
              <p className="text-xs text-slate-500">
                Log hasil pencatatan produksi harian dan temuan defect di lini
              </p>
            </div>
            <CsvExportButton
              filename="laporan-production-output-mfgflow"
              headers={[
                "Tanggal Produksi",
                "Order Number",
                "Produk",
                "Quantity Produced",
                "Defect Quantity",
                "Operator",
                "Catatan",
              ]}
              rows={filteredLogs.map((l) => [
                formatDate(l.productionDate),
                l.productionOrder.orderNumber,
                l.productionOrder.product.name,
                l.quantityProduced,
                l.defectQuantity,
                l.loggedBy.name,
                l.notes || "-",
              ])}
            />
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-4 py-2.5">Tanggal</th>
                  <th className="px-4 py-2.5">Order</th>
                  <th className="px-4 py-2.5">Produk</th>
                  <th className="px-4 py-2.5 text-right">Qty Produced</th>
                  <th className="px-4 py-2.5 text-right">Defect Qty</th>
                  <th className="px-4 py-2.5">Operator</th>
                  <th className="px-4 py-2.5">Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-4 py-8 text-center text-slate-500"
                    >
                      Belum ada log produksi pada periode ini.
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((l) => (
                    <tr key={l.id}>
                      <td className="px-4 py-2.5">
                        {formatDate(l.productionDate)}
                      </td>
                      <td className="px-4 py-2.5 font-mono font-bold">
                        {l.productionOrder.orderNumber}
                      </td>
                      <td className="px-4 py-2.5 font-semibold">
                        {l.productionOrder.product.name}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold">
                        {formatNumber(l.quantityProduced)}{" "}
                        {l.productionOrder.product.unit}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-rose-600 font-semibold">
                        {formatNumber(l.defectQuantity)}{" "}
                        {l.productionOrder.product.unit}
                      </td>
                      <td className="px-4 py-2.5">{l.loggedBy.name}</td>
                      <td className="px-4 py-2.5 text-slate-500">
                        {l.notes || "-"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Report 4: QC */}
      {activeTab === "QC" && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Laporan Pemeriksaan Quality Control (QC)
              </h2>
              <p className="text-xs text-slate-500">
                Analisis kelolosan produk jadi dan Quality Pass Rate
              </p>
            </div>
            <CsvExportButton
              filename="laporan-qc-mfgflow"
              headers={[
                "Tanggal",
                "Order Number",
                "Produk",
                "Inspected",
                "Passed",
                "Rejected",
                "Pass Rate (%)",
                "Inspector",
              ]}
              rows={filteredInspections.map((q) => [
                formatDateTime(q.createdAt),
                q.productionOrder.orderNumber,
                q.productionOrder.product.name,
                q.inspectedQuantity,
                q.passedQuantity,
                q.rejectedQuantity,
                q.inspectedQuantity > 0
                  ? ((q.passedQuantity / q.inspectedQuantity) * 100).toFixed(1)
                  : "0",
                q.inspectedBy.name,
              ])}
            />
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-4 py-2.5">Tanggal</th>
                  <th className="px-4 py-2.5">Order</th>
                  <th className="px-4 py-2.5">Produk</th>
                  <th className="px-4 py-2.5 text-right">Inspected</th>
                  <th className="px-4 py-2.5 text-right">Passed</th>
                  <th className="px-4 py-2.5 text-right">Rejected</th>
                  <th className="px-4 py-2.5 text-right">Pass Rate</th>
                  <th className="px-4 py-2.5">Inspector</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredInspections.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-8 text-center text-slate-500"
                    >
                      Belum ada data inspeksi QC pada periode ini.
                    </td>
                  </tr>
                ) : (
                  filteredInspections.map((q) => (
                    <tr key={q.id}>
                      <td className="px-4 py-2.5">
                        {formatDateTime(q.createdAt)}
                      </td>
                      <td className="px-4 py-2.5 font-mono font-bold">
                        {q.productionOrder.orderNumber}
                      </td>
                      <td className="px-4 py-2.5 font-semibold">
                        {q.productionOrder.product.name}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono">
                        {formatNumber(q.inspectedQuantity)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold text-emerald-700">
                        {formatNumber(q.passedQuantity)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold text-rose-600">
                        {formatNumber(q.rejectedQuantity)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold text-blue-700">
                        {q.inspectedQuantity > 0
                          ? (
                              (q.passedQuantity / q.inspectedQuantity) *
                              100
                            ).toFixed(1)
                          : "0"}
                        %
                      </td>
                      <td className="px-4 py-2.5">{q.inspectedBy.name}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Report 5: Purchase Requests */}
      {activeTab === "PR" && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Laporan Pengadaan Material (Purchase Request)
              </h2>
              <p className="text-xs text-slate-500">
                Rekapitulasi permintaan pembelian bahan baku dan realisasi
                penerimaan gudang
              </p>
            </div>
            <CsvExportButton
              filename="laporan-purchase-request-mfgflow"
              headers={[
                "PR Number",
                "Tanggal",
                "Ref Order",
                "Supplier",
                "Peminta",
                "Detail Material",
                "Status",
              ]}
              rows={filteredPRs.map((pr) => [
                pr.requestNumber,
                formatDate(pr.createdAt),
                pr.productionOrder?.orderNumber || "Manual",
                pr.supplier?.name || "-",
                pr.requestedBy.name,
                pr.items
                  .map(
                    (i) =>
                      `${i.item.name} (${i.receivedQuantity}/${i.requestedQuantity} ${i.item.unit})`
                  )
                  .join("; "),
                pr.status,
              ])}
            />
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-4 py-2.5">PR Number</th>
                  <th className="px-4 py-2.5">Tanggal</th>
                  <th className="px-4 py-2.5">Ref Order</th>
                  <th className="px-4 py-2.5">Supplier</th>
                  <th className="px-4 py-2.5">Item & Penerimaan</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPRs.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-8 text-center text-slate-500"
                    >
                      Belum ada Purchase Request pada periode ini.
                    </td>
                  </tr>
                ) : (
                  filteredPRs.map((pr) => (
                    <tr key={pr.id}>
                      <td className="px-4 py-2.5 font-mono font-bold">
                        {pr.requestNumber}
                      </td>
                      <td className="px-4 py-2.5">
                        {formatDate(pr.createdAt)}
                      </td>
                      <td className="px-4 py-2.5 font-mono">
                        {pr.productionOrder?.orderNumber || "Manual"}
                      </td>
                      <td className="px-4 py-2.5">
                        {pr.supplier?.name || "-"}
                      </td>
                      <td className="px-4 py-2.5">
                        {pr.items
                          .map(
                            (i) =>
                              `${i.item.name}: ${formatNumber(i.receivedQuantity)}/${formatNumber(i.requestedQuantity)} ${i.item.unit}`
                          )
                          .join(", ")}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge status={pr.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
