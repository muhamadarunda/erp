"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { recordQualityInspectionAction } from "@/lib/actions/production-qc.actions";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { CsvExportButton } from "@/components/shared/CsvExportButton";
import { formatDate, formatDateTime, formatNumber, roundQty } from "@/lib/utils";
import {
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  X,
} from "lucide-react";

interface WaitingOrderRow {
  id: string;
  orderNumber: string;
  plannedQuantity: number;
  status: string;
  updatedAt: Date | string;
  product: {
    sku: string;
    name: string;
    unit: string;
  };
  productionLogs: Array<{
    quantityProduced: number;
    defectQuantity: number;
    productionDate: Date | string;
  }>;
  qualityInspections: Array<{
    inspectedQuantity: number;
  }>;
}

interface CompletedInspectionRow {
  id: string;
  inspectedQuantity: number;
  passedQuantity: number;
  rejectedQuantity: number;
  notes: string | null;
  createdAt: Date | string;
  inspectedBy: { name: string };
  productionOrder: {
    id: string;
    orderNumber: string;
    plannedQuantity: number;
    status: string;
    product: {
      sku: string;
      name: string;
      unit: string;
    };
  };
}

export function QCInspectionsClient({
  waitingOrders,
  completedInspections,
  canInspect,
}: {
  waitingOrders: WaitingOrderRow[];
  completedInspections: CompletedInspectionRow[];
  canInspect: boolean;
}) {
  const router = useRouter();
  const [selectedOrder, setSelectedOrder] = useState<WaitingOrderRow | null>(
    waitingOrders[0] || null
  );

  const getOrderMetrics = (ord: WaitingOrderRow | null) => {
    if (!ord)
      return { actualProduced: 0, reportedDefect: 0, uninspected: 0 };
    const actualProduced = roundQty(
      ord.productionLogs.reduce((acc, l) => acc + l.quantityProduced, 0)
    );
    const reportedDefect = roundQty(
      ord.productionLogs.reduce((acc, l) => acc + l.defectQuantity, 0)
    );
    const alreadyInspected = roundQty(
      ord.qualityInspections.reduce((acc, q) => acc + q.inspectedQuantity, 0)
    );
    const uninspected = roundQty(
      Math.max(actualProduced - alreadyInspected, 0)
    );
    return { actualProduced, reportedDefect, uninspected };
  };

  const initialMetrics = getOrderMetrics(waitingOrders[0] || null);

  const [inspectedQty, setInspectedQty] = useState<number>(
    initialMetrics.uninspected
  );
  const [passedQty, setPassedQty] = useState<number>(
    Math.max(initialMetrics.uninspected - initialMetrics.reportedDefect, 0)
  );
  const [rejectedQty, setRejectedQty] = useState<number>(
    initialMetrics.reportedDefect
  );
  const [notes, setNotes] = useState("");

  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const selectOrderForInspection = (ord: WaitingOrderRow) => {
    setSelectedOrder(ord);
    const m = getOrderMetrics(ord);
    setInspectedQty(m.uninspected);
    setPassedQty(Math.max(m.uninspected - m.reportedDefect, 0));
    setRejectedQty(m.reportedDefect);
    setNotes("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    setLoading(true);
    setFeedback(null);

    const res = await recordQualityInspectionAction({
      productionOrderId: selectedOrder.id,
      inspectedQuantity: Number(inspectedQty),
      passedQuantity: Number(passedQty),
      rejectedQuantity: Number(rejectedQty),
      notes,
    });

    setLoading(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Gagal." });
      return;
    }

    setFeedback({
      type: "success",
      message: `Inspeksi QC untuk ${selectedOrder.orderNumber} berhasil disimpan! Sebanyak ${passedQty} ${selectedOrder.product.unit} produk lolos otomatis masuk ke stok Finished Goods.`,
    });
    setSelectedOrder(null);
    router.refresh();
  };

  // Global QC Metrics
  const totalInspected = completedInspections.reduce(
    (acc, q) => acc + q.inspectedQuantity,
    0
  );
  const totalPassed = completedInspections.reduce(
    (acc, q) => acc + q.passedQuantity,
    0
  );
  const totalRejected = completedInspections.reduce(
    (acc, q) => acc + q.rejectedQuantity,
    0
  );
  const overallPassRate =
    totalInspected > 0
      ? ((totalPassed / totalInspected) * 100).toFixed(1)
      : "100.0";

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`flex items-center justify-between rounded-xl border p-4 text-xs font-medium ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            ) : (
              <AlertCircle className="h-4 w-4 text-rose-600" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-slate-400 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* QC Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold uppercase text-slate-500">
            Total Inspected
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900">
            {formatNumber(totalInspected)} PCS
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold uppercase text-emerald-700">
            Total Passed (Masuk FG)
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-emerald-700">
            {formatNumber(totalPassed)} PCS
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold uppercase text-rose-700">
            Total Rejected (Scrap/Defect)
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-rose-600">
            {formatNumber(totalRejected)} PCS
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold uppercase text-blue-700">
            Quality Pass Rate
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-blue-700">
            {overallPassRate}%
          </div>
        </div>
      </div>

      {/* Active Waiting QC Queue & Inspection Form */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
          <h2 className="text-sm font-bold text-slate-900">
            Antrean Production Order Tahap WAITING_QC
          </h2>
          <p className="text-xs text-slate-500">
            Hanya Production Order yang telah mencapai 100% Planned Quantity
            yang dapat diperiksa QC
          </p>

          <div className="mt-4 overflow-x-auto">
            {waitingOrders.length === 0 ? (
              <div className="rounded-xl border border-slate-100 bg-slate-50 p-8 text-center text-xs text-slate-500">
                Saat ini tidak ada Production Order yang berstatus WAITING_QC.
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="px-3 py-2.5 font-semibold">Order</th>
                    <th className="px-3 py-2.5 font-semibold">Produk</th>
                    <th className="px-3 py-2.5 text-right font-semibold">
                      Planned
                    </th>
                    <th className="px-3 py-2.5 text-right font-semibold">
                      Actual Produced
                    </th>
                    <th className="px-3 py-2.5 text-right font-semibold">
                      Defect Operator
                    </th>
                    <th className="px-3 py-2.5 font-semibold">Tanggal</th>
                    {canInspect && (
                      <th className="px-3 py-2.5 text-right font-semibold">
                        Aksi
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {waitingOrders.map((ord) => {
                    const m = getOrderMetrics(ord);
                    const lastProdDate =
                      ord.productionLogs[0]?.productionDate || ord.updatedAt;
                    const isSelected = selectedOrder?.id === ord.id;
                    return (
                      <tr
                        key={ord.id}
                        className={
                          isSelected ? "bg-purple-50/70" : "hover:bg-slate-50"
                        }
                      >
                        <td className="px-3 py-3 font-mono font-bold text-blue-600">
                          {ord.orderNumber}
                        </td>
                        <td className="px-3 py-3 font-semibold text-slate-900">
                          {ord.product.name}
                        </td>
                        <td className="px-3 py-3 text-right font-mono">
                          {formatNumber(ord.plannedQuantity)}
                        </td>
                        <td className="px-3 py-3 text-right font-mono font-bold text-slate-900">
                          {formatNumber(m.actualProduced)}
                        </td>
                        <td className="px-3 py-3 text-right font-mono font-semibold text-rose-600">
                          {formatNumber(m.reportedDefect)}
                        </td>
                        <td className="px-3 py-3 text-slate-600">
                          {formatDate(lastProdDate)}
                        </td>
                        {canInspect && (
                          <td className="px-3 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => selectOrderForInspection(ord)}
                              className="rounded-lg bg-purple-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-purple-700"
                            >
                              Periksa Order
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Form Inspeksi QC */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <ShieldCheck className="h-4 w-4 text-purple-600" />
            <h2 className="text-sm font-bold text-slate-900">
              Form Final Quality Control Inspection
            </h2>
          </div>

          {!canInspect ? (
            <div className="mt-4 rounded-lg bg-slate-50 p-4 text-xs text-slate-600">
              Hanya pengguna dengan role <strong>QC</strong> atau{" "}
              <strong>ADMIN</strong> yang dapat menginput hasil inspeksi
              kualitas.
            </div>
          ) : !selectedOrder ? (
            <div className="mt-4 rounded-lg bg-slate-50 p-6 text-center text-xs text-slate-500">
              Pilih salah satu Production Order berstatus{" "}
              <strong>WAITING_QC</strong> di sebelah kiri untuk melakukan
              inspeksi akhir.
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-4 space-y-4 text-xs">
              <div className="rounded-xl border border-purple-200 bg-purple-50/50 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-purple-950">
                    {selectedOrder.orderNumber}
                  </span>
                  <StatusBadge status={selectedOrder.status} />
                </div>
                <div className="mt-1 font-semibold text-slate-900">
                  {selectedOrder.product.name} ({selectedOrder.product.sku})
                </div>
                <div className="mt-1 text-slate-600">
                  Actual Produced:{" "}
                  <strong>
                    {formatNumber(getOrderMetrics(selectedOrder).actualProduced)}{" "}
                    {selectedOrder.product.unit}
                  </strong>{" "}
                  • Defect Dilaporkan Operator:{" "}
                  <strong className="text-rose-600">
                    {formatNumber(getOrderMetrics(selectedOrder).reportedDefect)}{" "}
                    {selectedOrder.product.unit}
                  </strong>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700">
                  Inspected Quantity ({selectedOrder.product.unit})
                </label>
                <input
                  type="number"
                  step="1"
                  min="1"
                  max={getOrderMetrics(selectedOrder).uninspected}
                  required
                  value={inspectedQty}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setInspectedQty(val);
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-emerald-700">
                    Passed Quantity (Masuk FG)
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    max={inspectedQty}
                    required
                    value={passedQty}
                    onChange={(e) => {
                      const p = Number(e.target.value);
                      setPassedQty(p);
                      setRejectedQty(Math.max(inspectedQty - p, 0));
                    }}
                    className="mt-1 w-full rounded-lg border border-emerald-300 bg-emerald-50/30 px-3 py-2 font-mono font-bold text-emerald-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-rose-700">
                    Rejected Quantity (Tidak Masuk FG)
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    max={inspectedQty}
                    required
                    value={rejectedQty}
                    onChange={(e) => {
                      const r = Number(e.target.value);
                      setRejectedQty(r);
                    }}
                    className="mt-1 w-full rounded-lg border border-rose-300 bg-rose-50/30 px-3 py-2 font-mono font-bold text-rose-700"
                  />
                </div>
              </div>

              <div className="rounded-lg bg-slate-50 p-2.5 text-[11px] text-slate-600">
                Validasi: Passed ({passedQty}) + Rejected ({rejectedQty}) ={" "}
                <strong>{passedQty + rejectedQty}</strong> (Harus sama dengan
                Inspected: <strong>{inspectedQty}</strong>).
              </div>

              <div>
                <label className="block font-semibold text-slate-700">
                  Inspection Notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Catatan hasil pengujian dimensi, ketebalan baja, dan kualitas powder coating..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-purple-600 px-4 py-2.5 font-semibold text-white shadow-sm hover:bg-purple-700 disabled:opacity-50"
              >
                {loading
                  ? "Menyimpan Hasil QC..."
                  : "Simpan Hasil Inspeksi & Transfer ke Finished Goods"}
              </button>
            </form>
          )}
        </div>
      </div>

      {/* History of Completed QC Inspections */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Riwayat Pemeriksaan Quality Control
            </h2>
            <p className="text-xs text-slate-500">
              Rekapitulasi hasil inspeksi akhir dan Quality Pass Rate per
              Production Order
            </p>
          </div>
          <CsvExportButton
            filename="qc-inspections-mfgflow"
            headers={[
              "Tanggal Inspeksi",
              "Order Number",
              "Produk",
              "Inspected Qty",
              "Passed Qty",
              "Rejected Qty",
              "Pass Rate (%)",
              "Inspector",
              "Catatan",
            ]}
            rows={completedInspections.map((q) => [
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
              q.notes || "-",
            ])}
          />
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-4 py-3 font-semibold">Tanggal</th>
                <th className="px-4 py-3 font-semibold">Production Order</th>
                <th className="px-4 py-3 font-semibold">Produk</th>
                <th className="px-4 py-3 text-right font-semibold">
                  Inspected
                </th>
                <th className="px-4 py-3 text-right font-semibold">
                  Passed (Masuk FG)
                </th>
                <th className="px-4 py-3 text-right font-semibold">Rejected</th>
                <th className="px-4 py-3 text-right font-semibold">
                  Quality Pass Rate
                </th>
                <th className="px-4 py-3 font-semibold">QC Inspector</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {completedInspections.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    Belum ada riwayat pemeriksaan QC yang diselesaikan.
                  </td>
                </tr>
              ) : (
                completedInspections.map((qc) => {
                  const rate =
                    qc.inspectedQuantity > 0
                      ? (
                          (qc.passedQuantity / qc.inspectedQuantity) *
                          100
                        ).toFixed(1)
                      : "0.0";
                  return (
                    <tr key={qc.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3 text-slate-600">
                        {formatDateTime(qc.createdAt)}
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-blue-600">
                        <Link
                          href={`/production/orders/${qc.productionOrder.id}`}
                          className="hover:underline"
                        >
                          {qc.productionOrder.orderNumber}
                        </Link>
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {qc.productionOrder.product.name}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                        {formatNumber(qc.inspectedQuantity)}{" "}
                        {qc.productionOrder.product.unit}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700">
                        +{formatNumber(qc.passedQuantity)}{" "}
                        {qc.productionOrder.product.unit}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-rose-600">
                        {formatNumber(qc.rejectedQuantity)}{" "}
                        {qc.productionOrder.product.unit}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-blue-700">
                        {rate}%
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {qc.inspectedBy.name}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
