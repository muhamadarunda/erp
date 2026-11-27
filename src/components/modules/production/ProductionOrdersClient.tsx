"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createProductionOrderAction } from "@/lib/actions/production-qc.actions";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { CsvExportButton } from "@/components/shared/CsvExportButton";
import { formatDate, formatNumber, roundQty } from "@/lib/utils";
import {
  Plus,
  Search,
  Eye,
  X,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

interface ProductWithBOM {
  id: string;
  sku: string;
  name: string;
  unit: string;
  bomAsProduct: Array<{
    id: string;
    quantityPerUnit: number;
    material: {
      id: string;
      sku: string;
      name: string;
      unit: string;
      currentStock: number;
    };
  }>;
}

interface OrderRow {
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
  };
  createdBy: {
    name: string;
  };
  materials: Array<{
    id: string;
    requiredQuantity: number;
    issuedQuantity: number;
    material: {
      sku: string;
      name: string;
      unit: string;
      currentStock: number;
    };
  }>;
  productionLogs: Array<{
    quantityProduced: number;
    defectQuantity: number;
  }>;
  qualityInspections: Array<{
    passedQuantity: number;
    rejectedQuantity: number;
  }>;
}

export function ProductionOrdersClient({
  orders,
  products,
  canCreate,
}: {
  orders: OrderRow[];
  products: ProductWithBOM[];
  canCreate: boolean;
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [modalOpen, setModalOpen] = useState(false);

  const [productId, setProductId] = useState(products[0]?.id || "");
  const [plannedQuantity, setPlannedQuantity] = useState<number>(20);
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 5);
    return d.toISOString().split("T")[0];
  });
  const [notes, setNotes] = useState("");

  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const selectedProduct = products.find((p) => p.id === productId);

  const filtered = orders.filter((o) => {
    const matchSearch =
      o.orderNumber.toLowerCase().includes(search.toLowerCase()) ||
      o.product.name.toLowerCase().includes(search.toLowerCase()) ||
      o.product.sku.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === "ALL" || o.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setFeedback(null);

    const res = await createProductionOrderAction({
      productId,
      plannedQuantity: Number(plannedQuantity),
      dueDate,
      notes,
    });

    setLoading(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Gagal." });
      return;
    }

    setModalOpen(false);
    setNotes("");
    if (res.data?.id) {
      router.push(`/production/orders/${res.data.id}`);
    } else {
      router.refresh();
    }
  };

  return (
    <div className="space-y-5">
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

      {/* Toolbar */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative min-w-[240px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nomor Production Order atau produk..."
              className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-xs focus:border-blue-600 focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700"
          >
            <option value="ALL">Semua Status Order</option>
            <option value="WAITING_MATERIAL">WAITING_MATERIAL</option>
            <option value="READY">READY</option>
            <option value="IN_PROGRESS">IN_PROGRESS</option>
            <option value="WAITING_QC">WAITING_QC</option>
            <option value="COMPLETED">COMPLETED</option>
            <option value="CANCELLED">CANCELLED</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <CsvExportButton
            filename="production-orders-mfgflow"
            headers={[
              "Order Number",
              "Produk",
              "Planned Qty",
              "Actual Produced",
              "Passed QC",
              "Due Date",
              "Status",
            ]}
            rows={filtered.map((o) => {
              const produced = o.productionLogs.reduce(
                (s, l) => s + l.quantityProduced,
                0
              );
              const passed = o.qualityInspections.reduce(
                (s, q) => s + q.passedQuantity,
                0
              );
              return [
                o.orderNumber,
                `${o.product.sku} - ${o.product.name}`,
                o.plannedQuantity,
                produced,
                passed,
                formatDate(o.dueDate),
                o.status,
              ];
            })}
          />
          {canCreate && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              Buat Production Order
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-4 py-3 font-semibold">No. Order</th>
                <th className="px-4 py-3 font-semibold">Produk</th>
                <th className="px-4 py-3 text-right font-semibold">
                  Planned Qty
                </th>
                <th className="px-4 py-3 font-semibold">
                  Kesiapan Material (BOM)
                </th>
                <th className="px-4 py-3 font-semibold">Progres Produksi</th>
                <th className="px-4 py-3 font-semibold">Due Date</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 text-right font-semibold">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((order) => {
                const produced = order.productionLogs.reduce(
                  (acc, l) => acc + l.quantityProduced,
                  0
                );
                const pct = Math.min(
                  Math.round((produced / order.plannedQuantity) * 100),
                  100
                );
                const shortageCount = order.materials.filter(
                  (m) =>
                    roundQty(m.requiredQuantity - m.material.currentStock) >
                      0 && m.issuedQuantity === 0
                ).length;

                return (
                  <tr key={order.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-mono font-bold text-blue-600">
                      <Link
                        href={`/production/orders/${order.id}`}
                        className="hover:underline"
                      >
                        {order.orderNumber}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">
                        {order.product.name}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {order.product.sku}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                      {formatNumber(order.plannedQuantity)} {order.product.unit}
                    </td>
                    <td className="px-4 py-3">
                      {order.materials.every((m) => m.issuedQuantity > 0) ? (
                        <span className="inline-flex items-center rounded bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                          Material Issued
                        </span>
                      ) : shortageCount > 0 ? (
                        <span className="inline-flex items-center rounded bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                          {shortageCount} Material Kurang
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                          Material Lengkap
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 min-w-[160px]">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-mono font-semibold text-slate-800">
                          {formatNumber(produced)} /{" "}
                          {formatNumber(order.plannedQuantity)}{" "}
                          {order.product.unit}
                        </span>
                        <span className="text-slate-500">{pct}%</span>
                      </div>
                      <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          className="h-full bg-blue-600 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                      {formatDate(order.dueDate)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={order.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/production/orders/${order.id}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
                      >
                        <Eye className="h-3.5 w-3.5 text-blue-600" />
                        Buka Detail
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Production Order Modal with Live BOM Calculation Preview */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Buat Production Order Baru
                </h3>
                <p className="text-xs text-slate-500">
                  Sistem otomatis mengambil snapshot BOM & memeriksa stok
                  tersedia
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700">
                  Produk Barang Jadi (Product)
                </label>
                <select
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} — {p.name} ({p.unit})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700">
                    Planned Quantity
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="1"
                    required
                    value={plannedQuantity}
                    onChange={(e) =>
                      setPlannedQuantity(Math.max(1, Number(e.target.value)))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">
                    Production Due Date
                  </label>
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>

              {/* Live BOM Preview */}
              {selectedProduct && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <div className="text-xs font-bold text-slate-800">
                    Simulasi Kebutuhan Material (BOM Snapshot Preview):
                  </div>
                  <table className="mt-2 w-full text-left text-[11px]">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="pb-1.5">Material</th>
                        <th className="pb-1.5 text-right">Required</th>
                        <th className="pb-1.5 text-right">Available</th>
                        <th className="pb-1.5 text-right">Shortage</th>
                        <th className="pb-1.5 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/60">
                      {selectedProduct.bomAsProduct.map((b) => {
                        const req = roundQty(
                          plannedQuantity * b.quantityPerUnit
                        );
                        const avail = b.material.currentStock;
                        const short = roundQty(Math.max(req - avail, 0));
                        return (
                          <tr key={b.id}>
                            <td className="py-1.5 font-medium text-slate-900">
                              {b.material.name}
                            </td>
                            <td className="py-1.5 text-right font-mono font-semibold">
                              {formatNumber(req)} {b.material.unit}
                            </td>
                            <td className="py-1.5 text-right font-mono">
                              {formatNumber(avail)} {b.material.unit}
                            </td>
                            <td className="py-1.5 text-right font-mono font-bold text-rose-600">
                              {formatNumber(short)} {b.material.unit}
                            </td>
                            <td className="py-1.5 text-right">
                              <StatusBadge
                                status={short > 0 ? "SHORTAGE" : "AVAILABLE"}
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700">
                  Catatan Produksi (Notes)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Instruksi lini produksi atau keterangan batch..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 font-medium text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {loading ? "Membuat Order..." : "Simpan Production Order"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
