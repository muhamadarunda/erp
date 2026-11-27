"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  saveBOMItemAction,
  deleteBOMItemAction,
} from "@/lib/actions/master-data.actions";
import { formatNumber } from "@/lib/utils";
import {
  Plus,
  Edit3,
  Trash2,
  Layers,
  Info,
  X,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

interface ItemRef {
  id: string;
  sku: string;
  name: string;
  unit: string;
  currentStock: number;
}

interface BOMRow {
  id: string;
  productId: string;
  materialId: string;
  quantityPerUnit: number;
  product: ItemRef;
  material: ItemRef;
}

export function BOMClient({
  initialBOM,
  products,
  materials,
  canEdit,
}: {
  initialBOM: BOMRow[];
  products: ItemRef[];
  materials: ItemRef[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [selectedProductId, setSelectedProductId] = useState<string>(
    products[0]?.id || "ALL"
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<BOMRow | null>(null);

  const [productId, setProductId] = useState(products[0]?.id || "");
  const [materialId, setMaterialId] = useState(materials[0]?.id || "");
  const [quantityPerUnit, setQuantityPerUnit] = useState<number>(1);
  const [simQty, setSimQty] = useState<number>(40);

  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const filteredBOM = initialBOM.filter(
    (b) => selectedProductId === "ALL" || b.productId === selectedProductId
  );

  const openAddModal = () => {
    setEditingRow(null);
    setProductId(
      selectedProductId !== "ALL" ? selectedProductId : products[0]?.id || ""
    );
    setMaterialId(materials[0]?.id || "");
    setQuantityPerUnit(1);
    setModalOpen(true);
  };

  const openEditModal = (row: BOMRow) => {
    setEditingRow(row);
    setProductId(row.productId);
    setMaterialId(row.materialId);
    setQuantityPerUnit(row.quantityPerUnit);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setFeedback(null);

    const res = await saveBOMItemAction({
      id: editingRow?.id,
      productId,
      materialId,
      quantityPerUnit: Number(quantityPerUnit),
    });

    setLoading(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Gagal menyimpan." });
      return;
    }

    setModalOpen(false);
    setFeedback({
      type: "success",
      message: "Komponen Bill of Materials berhasil disimpan.",
    });
    router.refresh();
  };

  const handleDelete = async (row: BOMRow) => {
    setFeedback(null);
    const res = await deleteBOMItemAction(row.id);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Gagal menghapus." });
      return;
    }
    setFeedback({
      type: "success",
      message: `Komponen ${row.material.name} dihapus dari BOM ${row.product.name}.`,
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

      {/* Info Banner about BOM Snapshot */}
      <div className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-blue-900">
        <Info className="h-4 w-4 shrink-0 text-blue-600 mt-0.5" />
        <div>
          <span className="font-semibold">
            Aturan Snapshot Bill of Materials (BOM):
          </span>{" "}
          Ketika sebuah Production Order dibuat, sistem otomatis menyimpan
          snapshot komposisi BOM saat itu ke dalam order. Perubahan pada BOM di
          halaman ini hanya berlaku untuk Production Order baru dan tidak akan
          mengubah kebutuhan material pada Production Order yang sudah berjalan.
        </div>
      </div>

      {/* Filter & Simulation Toolbar */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <Layers className="h-4 w-4 text-blue-600" />
            <span>Pilih Produk Barang Jadi:</span>
          </div>
          <select
            value={selectedProductId}
            onChange={(e) => setSelectedProductId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900"
          >
            <option value="ALL">Semua Produk (Finished Goods)</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.sku} — {p.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2 border-l border-slate-200 pl-3 text-xs">
            <span className="text-slate-500">Simulasi Kalkulasi Order:</span>
            <input
              type="number"
              min="1"
              value={simQty}
              onChange={(e) => setSimQty(Math.max(1, Number(e.target.value)))}
              className="w-20 rounded-lg border border-slate-300 px-2.5 py-1 text-center font-mono font-bold text-slate-900"
            />
            <span className="text-slate-500">PCS</span>
          </div>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            Tambah Komponen BOM
          </button>
        )}
      </div>

      {/* BOM Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-4 py-3 font-semibold">Produk (FG)</th>
                <th className="px-4 py-3 font-semibold">SKU Material</th>
                <th className="px-4 py-3 font-semibold">
                  Nama Komponen Bahan Baku
                </th>
                <th className="px-4 py-3 text-right font-semibold">
                  Kebutuhan per 1 Produk
                </th>
                <th className="px-4 py-3 text-right font-semibold">
                  Simulasi {formatNumber(simQty)} PCS
                </th>
                <th className="px-4 py-3 text-right font-semibold">
                  Stok Saat Ini
                </th>
                {canEdit && (
                  <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredBOM.length === 0 ? (
                <tr>
                  <td
                    colSpan={canEdit ? 7 : 6}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    Belum ada komponen BOM untuk produk yang dipilih.
                  </td>
                </tr>
              ) : (
                filteredBOM.map((row) => {
                  const simulatedRequired = row.quantityPerUnit * simQty;
                  const isEnough =
                    row.material.currentStock >= simulatedRequired;
                  return (
                    <tr key={row.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3">
                        <span className="font-mono font-bold text-blue-700">
                          {row.product.sku}
                        </span>{" "}
                        <span className="font-semibold text-slate-900">
                          {row.product.name}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-slate-700">
                        {row.material.sku}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {row.material.name}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                        {formatNumber(row.quantityPerUnit)} {row.material.unit}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-blue-700">
                        {formatNumber(simulatedRequired)} {row.material.unit}
                      </td>
                      <td className="px-4 py-3 text-right font-mono">
                        <span
                          className={
                            isEnough
                              ? "font-semibold text-emerald-700"
                              : "font-bold text-rose-600"
                          }
                        >
                          {formatNumber(row.material.currentStock)}{" "}
                          {row.material.unit}
                        </span>
                      </td>
                      {canEdit && (
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(row)}
                              className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                              title="Ubah Kuantitas BOM"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(row)}
                              className="rounded-md border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                              title="Hapus Komponen BOM"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit BOM Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                {editingRow
                  ? "Ubah Kebutuhan Komponen BOM"
                  : "Tambah Komponen BOM"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700">
                  Produk Barang Jadi (Finished Good)
                </label>
                <select
                  value={productId}
                  disabled={!!editingRow}
                  onChange={(e) => setProductId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 disabled:bg-slate-100"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} — {p.name} ({p.unit})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700">
                  Material Bahan Baku (Raw Material)
                </label>
                <select
                  value={materialId}
                  disabled={!!editingRow}
                  onChange={(e) => setMaterialId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 disabled:bg-slate-100"
                >
                  {materials.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.sku} — {m.name} (Satuan: {m.unit})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700">
                  Kebutuhan Material per 1 Unit Produk
                </label>
                <input
                  type="number"
                  step="0.001"
                  min="0.001"
                  required
                  value={quantityPerUnit}
                  onChange={(e) => setQuantityPerUnit(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {loading ? "Menyimpan..." : "Simpan Komponen"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
