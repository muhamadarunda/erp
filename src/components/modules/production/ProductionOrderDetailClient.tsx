"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  generatePRFromOrderShortageAction,
} from "@/lib/actions/inventory-procurement.actions";
import {
  issueMaterialsForProductionAction,
  recordProductionLogAction,
  cancelProductionOrderAction,
} from "@/lib/actions/production-qc.actions";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { formatDate, formatDateTime, formatNumber, roundQty } from "@/lib/utils";
import {
  ArrowLeft,
  FileSpreadsheet,
  PackageMinus,
  Hammer,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  X,
} from "lucide-react";

interface OrderDetailProps {
  order: {
    id: string;
    orderNumber: string;
    plannedQuantity: number;
    dueDate: Date | string;
    status: string;
    notes: string | null;
    createdAt: Date | string;
    product: {
      sku: string;
      name: string;
      unit: string;
      currentStock: number;
    };
    createdBy: { name: string };
    materials: Array<{
      id: string;
      materialId: string;
      quantityPerUnitSnapshot: number;
      requiredQuantity: number;
      issuedQuantity: number;
      material: {
        sku: string;
        name: string;
        unit: string;
        currentStock: number;
      };
    }>;
    purchaseRequests: Array<{
      id: string;
      requestNumber: string;
      status: string;
      createdAt: Date | string;
      supplier: { name: string } | null;
      items: Array<{
        id: string;
        requestedQuantity: number;
        receivedQuantity: number;
        item: { sku: string; name: string; unit: string };
      }>;
    }>;
    productionLogs: Array<{
      id: string;
      quantityProduced: number;
      defectQuantity: number;
      productionDate: Date | string;
      notes: string | null;
      createdAt: Date | string;
      loggedBy: { name: string };
    }>;
    qualityInspections: Array<{
      id: string;
      inspectedQuantity: number;
      passedQuantity: number;
      rejectedQuantity: number;
      notes: string | null;
      createdAt: Date | string;
      inspectedBy: { name: string };
    }>;
  };
  suppliers: Array<{ id: string; supplierCode: string; name: string }>;
  userRole: string;
}

export function ProductionOrderDetailClient({
  order,
  suppliers,
  userRole,
}: OrderDetailProps) {
  const router = useRouter();
  const [selectedSupplierId, setSelectedSupplierId] = useState(
    suppliers[0]?.id || ""
  );

  const totalProduced = roundQty(
    order.productionLogs.reduce((acc, l) => acc + l.quantityProduced, 0)
  );
  const totalDefects = roundQty(
    order.productionLogs.reduce((acc, l) => acc + l.defectQuantity, 0)
  );
  const remainingToProduce = roundQty(
    Math.max(order.plannedQuantity - totalProduced, 0)
  );
  const progressPct = Math.min(
    Math.round((totalProduced / order.plannedQuantity) * 100),
    100
  );

  const [qtyProduced, setQtyProduced] = useState<number>(
    remainingToProduce > 0 ? remainingToProduce : 0
  );
  const [defectQty, setDefectQty] = useState<number>(0);
  const [prodDate, setProdDate] = useState(
    new Date().toISOString().split("T")[0]
  );
  const [prodNotes, setProdNotes] = useState("");

  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Compute live material availability & shortages
  const materialRows = order.materials.map((m) => {
    const required = roundQty(m.requiredQuantity);
    const available = roundQty(m.material.currentStock);
    const shortage = roundQty(Math.max(required - available, 0));
    const isIssued = m.issuedQuantity > 0;
    return {
      ...m,
      required,
      available,
      shortage: isIssued ? 0 : shortage,
      statusLabel: isIssued
        ? "AVAILABLE"
        : shortage > 0
        ? "SHORTAGE"
        : "AVAILABLE",
    };
  });

  const hasAnyShortage = materialRows.some(
    (m) => m.shortage > 0 && m.issuedQuantity === 0
  );

  const hasActivePR = order.purchaseRequests.some((pr) =>
    ["DRAFT", "SUBMITTED", "APPROVED", "PARTIALLY_RECEIVED"].includes(
      pr.status
    )
  );

  const canGeneratePR =
    ["ADMIN", "PPIC"].includes(userRole) &&
    hasAnyShortage &&
    !hasActivePR &&
    ["WAITING_MATERIAL", "READY"].includes(order.status);

  const canIssueMaterials =
    ["ADMIN", "WAREHOUSE"].includes(userRole) &&
    !hasAnyShortage &&
    ["WAITING_MATERIAL", "READY"].includes(order.status);

  const canLogProduction =
    ["ADMIN", "OPERATOR"].includes(userRole) &&
    order.status === "IN_PROGRESS" &&
    remainingToProduce > 0;

  const handleGeneratePR = async () => {
    setLoading(true);
    setFeedback(null);

    const res = await generatePRFromOrderShortageAction(
      order.id,
      selectedSupplierId
    );
    setLoading(false);

    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Gagal." });
      return;
    }

    setFeedback({
      type: "success",
      message: `Purchase Request ${res.data?.requestNumber} berhasil dibuat khusus untuk material yang mengalami kekurangan!`,
    });
    router.refresh();
  };

  const handleIssueMaterials = async () => {
    setLoading(true);
    setFeedback(null);

    const res = await issueMaterialsForProductionAction(order.id);
    setLoading(false);

    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Gagal." });
      return;
    }

    setFeedback({
      type: "success",
      message:
        "Seluruh material berhasil dikeluarkan (ISSUE) ke lantai produksi. Status order kini IN_PROGRESS.",
    });
    router.refresh();
  };

  const handleLogProduction = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setFeedback(null);

    const res = await recordProductionLogAction({
      productionOrderId: order.id,
      quantityProduced: Number(qtyProduced),
      defectQuantity: Number(defectQty),
      productionDate: prodDate,
      notes: prodNotes,
    });

    setLoading(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Gagal." });
      return;
    }

    setProdNotes("");
    setFeedback({
      type: "success",
      message: "Hasil produksi berhasil dicatat ke Production Log.",
    });
    router.refresh();
  };

  const handleCancelOrder = async () => {
    setLoading(true);
    setFeedback(null);
    const res = await cancelProductionOrderAction(order.id);
    setLoading(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Gagal." });
      return;
    }
    setFeedback({
      type: "success",
      message: "Production Order telah dibatalkan.",
    });
    router.refresh();
  };

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/production/orders"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Daftar Production Orders
        </Link>

        {["ADMIN", "PPIC"].includes(userRole) &&
          ["WAITING_MATERIAL", "READY"].includes(order.status) && (
            <button
              type="button"
              disabled={loading}
              onClick={handleCancelOrder}
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              Batalkan Production Order
            </button>
          )}
      </div>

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

      {/* Order Summary Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="font-mono text-xl font-bold text-slate-900">
                {order.orderNumber}
              </h2>
              <StatusBadge status={order.status} />
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Dibuat oleh {order.createdBy.name} pada{" "}
              {formatDateTime(order.createdAt)} • Target Selesai:{" "}
              <strong>{formatDate(order.dueDate)}</strong>
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-right">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Produk & Kuantitas Rencana
            </div>
            <div className="text-base font-bold text-slate-900">
              {order.product.name} ({order.product.sku})
            </div>
            <div className="font-mono text-sm font-bold text-blue-600">
              Planned: {formatNumber(order.plannedQuantity)}{" "}
              {order.product.unit}
            </div>
          </div>
        </div>

        {/* Production Progress Bar */}
        <div className="mt-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700">
              Progres Realisasi Produksi
            </span>
            <span className="font-mono font-bold text-slate-900">
              {formatNumber(totalProduced)} /{" "}
              {formatNumber(order.plannedQuantity)} {order.product.unit} (
              {progressPct}%) • Defect Reported: {formatNumber(totalDefects)}{" "}
              {order.product.unit}
            </span>
          </div>
          <div className="mt-1.5 h-3 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full bg-blue-600 transition-all"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {order.notes && (
          <div className="mt-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
            <strong>Catatan Order:</strong> {order.notes}
          </div>
        )}
      </div>

      {/* Section B: Material Requirement & Shortage Analysis + Issue Materials */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 lg:flex-row lg:items-center">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Kebutuhan & Ketersediaan Material (BOM Snapshot)
            </h3>
            <p className="text-xs text-slate-500">
              Required = Planned Quantity ({formatNumber(order.plannedQuantity)}
              ) × BOM per Unit • Shortage = MAX(Required - Available, 0)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Generate Purchase Request Button */}
            {["WAITING_MATERIAL", "READY"].includes(order.status) && (
              <div className="flex items-center gap-2">
                {hasAnyShortage && !hasActivePR && ["ADMIN", "PPIC"].includes(userRole) && (
                  <select
                    value={selectedSupplierId}
                    onChange={(e) => setSelectedSupplierId(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-700"
                  >
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        Supplier: {s.name}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  disabled={!canGeneratePR || loading}
                  onClick={handleGeneratePR}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                  title={
                    !hasAnyShortage
                      ? "Seluruh material sudah mencukupi"
                      : hasActivePR
                      ? "Purchase Request untuk order ini sudah dibuat"
                      : "Buat Purchase Request untuk material yang kurang"
                  }
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  Generate Purchase Request
                </button>
              </div>
            )}

            {/* Issue Materials Button */}
            {["WAITING_MATERIAL", "READY"].includes(order.status) && (
              <button
                type="button"
                disabled={!canIssueMaterials || loading}
                onClick={handleIssueMaterials}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                title={
                  hasAnyShortage
                    ? "Material belum mencukupi untuk dikeluarkan"
                    : "Keluarkan bahan baku dari gudang ke produksi"
                }
              >
                <PackageMinus className="h-4 w-4" />
                Issue Materials
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-4 py-3 font-semibold">Material</th>
                <th className="px-4 py-3 text-right font-semibold">
                  BOM / Unit
                </th>
                <th className="px-4 py-3 text-right font-semibold">Required</th>
                <th className="px-4 py-3 text-right font-semibold">
                  Available
                </th>
                <th className="px-4 py-3 text-right font-semibold">Shortage</th>
                <th className="px-4 py-3 text-right font-semibold">Issued</th>
                <th className="px-4 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {materialRows.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/80">
                  <td className="px-4 py-3">
                    <span className="font-mono font-bold text-slate-700">
                      {row.material.sku}
                    </span>{" "}
                    <span className="font-semibold text-slate-900">
                      {row.material.name}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-slate-600">
                    {formatNumber(row.quantityPerUnitSnapshot)}{" "}
                    {row.material.unit}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                    {formatNumber(row.required)} {row.material.unit}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-slate-800">
                    {formatNumber(row.available)} {row.material.unit}
                  </td>
                  <td
                    className={`px-4 py-3 text-right font-mono font-bold ${
                      row.shortage > 0 ? "text-rose-600" : "text-emerald-700"
                    }`}
                  >
                    {formatNumber(row.shortage)} {row.material.unit}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-indigo-700 font-semibold">
                    {formatNumber(row.issuedQuantity)} {row.material.unit}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={row.statusLabel} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Linked Purchase Requests */}
        {order.purchaseRequests.length > 0 && (
          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">
                Purchase Request Terkait Order Ini:
              </span>
              <Link
                href="/procurement/requests"
                className="text-xs font-semibold text-blue-600 hover:underline"
              >
                Kelola di Halaman Procurement →
              </Link>
            </div>
            <div className="mt-2 space-y-2">
              {order.purchaseRequests.map((pr) => (
                <div
                  key={pr.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-3 text-xs"
                >
                  <div>
                    <span className="font-mono font-bold text-blue-600">
                      {pr.requestNumber}
                    </span>
                    <span className="ml-2 text-slate-600">
                      ({pr.supplier?.name || "Tanpa Supplier"})
                    </span>
                    <div className="mt-1 text-slate-600">
                      Item Kekurangan:{" "}
                      {pr.items
                        .map(
                          (i) =>
                            `${i.item.name}: ${formatNumber(i.requestedQuantity)} ${i.item.unit} (Received: ${formatNumber(i.receivedQuantity)} ${i.item.unit})`
                        )
                        .join(" • ")}
                    </div>
                  </div>
                  <StatusBadge status={pr.status} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Section D: Production Tracking & QC Results */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Production Logs & Operator Form */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Hammer className="h-4 w-4 text-blue-600" />
              <h3 className="text-sm font-bold text-slate-900">
                Production Tracking & Pencatatan Aktivitas Operator
              </h3>
            </div>
            <span className="text-xs text-slate-500">
              Sisa Rencana: {formatNumber(remainingToProduce)}{" "}
              {order.product.unit}
            </span>
          </div>

          {canLogProduction ? (
            <form
              onSubmit={handleLogProduction}
              className="mt-4 rounded-xl border border-blue-200 bg-blue-50/40 p-4 space-y-3 text-xs"
            >
              <div className="font-bold text-slate-900">
                Catat Hasil Produksi Baru
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block font-semibold text-slate-700">
                    Quantity Produced ({order.product.unit})
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="1"
                    max={remainingToProduce}
                    required
                    value={qtyProduced}
                    onChange={(e) => setQtyProduced(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">
                    Defect Quantity ({order.product.unit})
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    max={qtyProduced}
                    required
                    value={defectQty}
                    onChange={(e) => setDefectQty(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">
                    Production Date
                  </label>
                  <input
                    type="date"
                    required
                    value={prodDate}
                    onChange={(e) => setProdDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700">
                  Catatan Operator (Notes)
                </label>
                <input
                  type="text"
                  value={prodNotes}
                  onChange={(e) => setProdNotes(e.target.value)}
                  placeholder="Contoh: Produksi shift 1 selesai, 2 unit cacat pengecatan"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={loading}
                  className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
                >
                  {loading ? "Menyimpan..." : "Simpan Production Log"}
                </button>
              </div>
            </form>
          ) : (
            <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
              {order.status === "IN_PROGRESS"
                ? "Login sebagai OPERATOR atau ADMIN untuk mencatat hasil produksi."
                : order.status === "WAITING_QC" || order.status === "COMPLETED"
                ? "Seluruh kuantitas rencana produksi telah selesai dibuat."
                : "Pencatatan produksi baru dapat dilakukan setelah Warehouse melakukan Issue Materials (status IN_PROGRESS)."}
            </div>
          )}

          {/* Production Logs History */}
          <div className="mt-4">
            <div className="text-xs font-semibold text-slate-700">
              Histori Production Log:
            </div>
            {order.productionLogs.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">
                Belum ada pencatatan hasil produksi.
              </div>
            ) : (
              <div className="mt-2 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="pb-2">Tanggal</th>
                      <th className="pb-2 text-right">Produced</th>
                      <th className="pb-2 text-right">Defect</th>
                      <th className="pb-2">Operator</th>
                      <th className="pb-2">Catatan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {order.productionLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-2 text-slate-600">
                          {formatDate(log.productionDate)}
                        </td>
                        <td className="py-2 text-right font-mono font-bold text-slate-900">
                          {formatNumber(log.quantityProduced)}{" "}
                          {order.product.unit}
                        </td>
                        <td className="py-2 text-right font-mono font-semibold text-rose-600">
                          {formatNumber(log.defectQuantity)}{" "}
                          {order.product.unit}
                        </td>
                        <td className="py-2 text-slate-700">
                          {log.loggedBy.name}
                        </td>
                        <td className="py-2 text-slate-500">
                          {log.notes || "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* QC Inspection Summary on Order Detail */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-purple-600" />
              <h3 className="text-sm font-bold text-slate-900">
                Status Quality Control (QC)
              </h3>
            </div>
            <Link
              href="/quality/inspections"
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              Halaman QC →
            </Link>
          </div>

          {order.qualityInspections.length === 0 ? (
            <div className="mt-4 space-y-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                {order.status === "WAITING_QC" ? (
                  <div className="space-y-2">
                    <p className="font-semibold text-purple-800">
                      Produksi telah mencapai 100% Planned Quantity dan siap
                      diperiksa oleh tim Quality Control.
                    </p>
                    <Link
                      href="/quality/inspections"
                      className="inline-block rounded-lg bg-purple-600 px-3.5 py-2 font-semibold text-white hover:bg-purple-700"
                    >
                      Buka Form Inspeksi QC
                    </Link>
                  </div>
                ) : (
                  "Inspeksi akhir QC hanya dapat dilakukan setelah seluruh Planned Quantity selesai diproduksi dan status order mencapai WAITING_QC."
                )}
              </div>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {order.qualityInspections.map((qc) => {
                const rate =
                  qc.inspectedQuantity > 0
                    ? (
                        (qc.passedQuantity / qc.inspectedQuantity) *
                        100
                      ).toFixed(1)
                    : "0.0";
                return (
                  <div
                    key={qc.id}
                    className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-emerald-900">
                        Hasil Final QC Inspection
                      </span>
                      <span className="rounded bg-emerald-600 px-2 py-0.5 font-bold text-white">
                        Pass Rate: {rate}%
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-lg bg-white p-2 border border-slate-200">
                        <div className="text-[10px] text-slate-500">
                          Inspected
                        </div>
                        <div className="font-mono text-sm font-bold text-slate-900">
                          {formatNumber(qc.inspectedQuantity)}
                        </div>
                      </div>
                      <div className="rounded-lg bg-white p-2 border border-emerald-200">
                        <div className="text-[10px] text-emerald-700">
                          Passed (Masuk FG)
                        </div>
                        <div className="font-mono text-sm font-bold text-emerald-700">
                          +{formatNumber(qc.passedQuantity)}
                        </div>
                      </div>
                      <div className="rounded-lg bg-white p-2 border border-rose-200">
                        <div className="text-[10px] text-rose-700">
                          Rejected
                        </div>
                        <div className="font-mono text-sm font-bold text-rose-600">
                          {formatNumber(qc.rejectedQuantity)}
                        </div>
                      </div>
                    </div>
                    <div className="mt-2.5 text-[11px] text-slate-600">
                      Diperiksa oleh <strong>{qc.inspectedBy.name}</strong> pada{" "}
                      {formatDateTime(qc.createdAt)}
                      {qc.notes && <div>Catatan: {qc.notes}</div>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
