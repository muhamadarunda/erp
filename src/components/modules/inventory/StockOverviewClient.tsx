"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createStockAdjustmentAction } from "@/lib/actions/inventory-procurement.actions";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { CsvExportButton } from "@/components/shared/CsvExportButton";
import { formatNumber } from "@/lib/utils";
import {
  Search,
  SlidersHorizontal,
  X,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

interface StockItem {
  id: string;
  sku: string;
  name: string;
  type: string;
  unit: string;
  currentStock: number;
  minimumStock: number;
}

function getStockStatus(item: StockItem): "OUT_OF_STOCK" | "LOW_STOCK" | "NORMAL" {
  if (item.currentStock <= 0) return "OUT_OF_STOCK";
  if (item.currentStock < item.minimumStock) return "LOW_STOCK";
  return "NORMAL";
}

export function StockOverviewClient({
  items,
  canAdjust,
}: {
  items: StockItem[];
  canAdjust: boolean;
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [adjustModal, setAdjustModal] = useState(false);

  const [itemId, setItemId] = useState(items[0]?.id || "");
  const [adjustmentType, setAdjustmentType] = useState<"ADD" | "SUBTRACT">(
    "ADD"
  );
  const [quantity, setQuantity] = useState<number>(1);
  const [notes, setNotes] = useState("");

  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const filtered = items.filter((item) => {
    const st = getStockStatus(item);
    const matchSearch =
      item.sku.toLowerCase().includes(search.toLowerCase()) ||
      item.name.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === "ALL" || st === statusFilter;
    return matchSearch && matchStatus;
  });

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setFeedback(null);

    const res = await createStockAdjustmentAction({
      itemId,
      adjustmentType,
      quantity: Number(quantity),
      notes,
    });

    setLoading(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Gagal." });
      return;
    }

    setAdjustModal(false);
    setNotes("");
    setQuantity(1);
    setFeedback({
      type: "success",
      message: "Koreksi stok berhasil dicatat ke Inventory Movement.",
    });
    router.refresh();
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
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari SKU atau nama item..."
              className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-xs focus:border-blue-600 focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700"
          >
            <option value="ALL">Semua Status Stok</option>
            <option value="NORMAL">Normal</option>
            <option value="LOW_STOCK">Low Stock</option>
            <option value="OUT_OF_STOCK">Out of Stock</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <CsvExportButton
            filename="stock-overview-mfgflow"
            headers={[
              "SKU",
              "Nama Item",
              "Jenis Item",
              "Current Stock",
              "Minimum Stock",
              "Satuan",
              "Status Stok",
            ]}
            rows={filtered.map((i) => [
              i.sku,
              i.name,
              i.type,
              i.currentStock,
              i.minimumStock,
              i.unit,
              getStockStatus(i),
            ])}
          />
          {canAdjust && (
            <button
              type="button"
              onClick={() => setAdjustModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Stock Adjustment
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
                <th className="px-4 py-3 font-semibold">SKU</th>
                <th className="px-4 py-3 font-semibold">Nama Item</th>
                <th className="px-4 py-3 font-semibold">Jenis Item</th>
                <th className="px-4 py-3 text-right font-semibold">
                  Current Stock
                </th>
                <th className="px-4 py-3 text-right font-semibold">
                  Minimum Stock
                </th>
                <th className="px-4 py-3 font-semibold">Satuan</th>
                <th className="px-4 py-3 font-semibold">Status Stok</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((item) => {
                const st = getStockStatus(item);
                return (
                  <tr key={item.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-mono font-bold text-slate-900">
                      {item.sku}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {item.name}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={item.type} />
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-sm font-bold text-slate-900">
                      {formatNumber(item.currentStock)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-600">
                      {formatNumber(item.minimumStock)}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-600">
                      {item.unit}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={st} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Stock Adjustment Modal */}
      {adjustModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                Stock Adjustment (Koreksi Persediaan Resmi)
              </h3>
              <button
                type="button"
                onClick={() => setAdjustModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAdjust} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700">
                  Pilih Item
                </label>
                <select
                  value={itemId}
                  onChange={(e) => setItemId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  {items.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.sku} — {i.name} (Stok: {formatNumber(i.currentStock)}{" "}
                      {i.unit})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700">
                    Arah Koreksi
                  </label>
                  <select
                    value={adjustmentType}
                    onChange={(e) =>
                      setAdjustmentType(e.target.value as "ADD" | "SUBTRACT")
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  >
                    <option value="ADD">Tambah Stok (+)</option>
                    <option value="SUBTRACT">Kurangi Stok (-)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">
                    Quantity (Positif)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700">
                  Alasan / Berita Acara Stock Opname
                </label>
                <textarea
                  rows={2}
                  required
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Contoh: Penyesuaian hasil stock opname mingguan gudang"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setAdjustModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {loading ? "Memproses..." : "Simpan Transaksi Adjustment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
