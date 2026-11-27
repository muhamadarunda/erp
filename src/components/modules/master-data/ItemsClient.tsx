"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  saveItemAction,
  toggleItemStatusAction,
  deleteItemAction,
} from "@/lib/actions/master-data.actions";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { CsvExportButton } from "@/components/shared/CsvExportButton";
import { formatNumber } from "@/lib/utils";
import { ITEM_UNITS } from "@/lib/constants";
import {
  Plus,
  Search,
  Edit3,
  Power,
  Trash2,
  X,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";

interface ItemRow {
  id: string;
  sku: string;
  name: string;
  type: string;
  unit: string;
  minimumStock: number;
  currentStock: number;
  isActive: boolean;
  _count: {
    inventoryTransactions: number;
    productionOrders: number;
    productionOrderMaterials: number;
    purchaseRequestItems: number;
  };
}

export function ItemsClient({
  initialItems,
  canEdit,
}: {
  initialItems: ItemRow[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ItemRow | null>(null);

  const [sku, setSku] = useState("");
  const [name, setName] = useState("");
  const [type, setType] = useState<"RAW_MATERIAL" | "FINISHED_GOOD">(
    "RAW_MATERIAL"
  );
  const [unit, setUnit] = useState("KG");
  const [minimumStock, setMinimumStock] = useState<number>(10);
  const [initialStock, setInitialStock] = useState<number>(0);
  const [isActive, setIsActive] = useState(true);

  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const filtered = initialItems.filter((item) => {
    const matchSearch =
      item.sku.toLowerCase().includes(search.toLowerCase()) ||
      item.name.toLowerCase().includes(search.toLowerCase());
    const matchType = typeFilter === "ALL" || item.type === typeFilter;
    return matchSearch && matchType;
  });

  const openCreateModal = () => {
    setEditingItem(null);
    setSku("");
    setName("");
    setType("RAW_MATERIAL");
    setUnit("KG");
    setMinimumStock(10);
    setInitialStock(0);
    setIsActive(true);
    setModalOpen(true);
  };

  const openEditModal = (item: ItemRow) => {
    setEditingItem(item);
    setSku(item.sku);
    setName(item.name);
    setType(item.type as "RAW_MATERIAL" | "FINISHED_GOOD");
    setUnit(item.unit);
    setMinimumStock(item.minimumStock);
    setInitialStock(item.currentStock);
    setIsActive(item.isActive);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setFeedback(null);

    const res = await saveItemAction({
      id: editingItem?.id,
      sku,
      name,
      type,
      unit,
      minimumStock: Number(minimumStock),
      initialStock: editingItem ? undefined : Number(initialStock),
      isActive,
    });

    setLoading(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Gagal menyimpan." });
      return;
    }

    setModalOpen(false);
    setFeedback({
      type: "success",
      message: `Data item ${sku.toUpperCase()} berhasil disimpan.`,
    });
    router.refresh();
  };

  const handleToggleStatus = async (item: ItemRow) => {
    setFeedback(null);
    const res = await toggleItemStatusAction(item.id);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Gagal." });
      return;
    }
    setFeedback({
      type: "success",
      message: `Status item ${item.sku} diperbarui.`,
    });
    router.refresh();
  };

  const handleDelete = async (item: ItemRow) => {
    setFeedback(null);
    const res = await deleteItemAction(item.id);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Gagal menghapus." });
      return;
    }
    setFeedback({
      type: "success",
      message: `Item ${item.sku} berhasil dihapus.`,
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
          <div className="relative min-w-[240px] flex-1 max-w-sm">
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
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="ALL">Semua Jenis Item</option>
            <option value="RAW_MATERIAL">RAW MATERIAL (Bahan Baku)</option>
            <option value="FINISHED_GOOD">FINISHED GOOD (Barang Jadi)</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <CsvExportButton
            filename="item-master-mfgflow"
            headers={[
              "SKU",
              "Nama Item",
              "Jenis",
              "Satuan",
              "Current Stock",
              "Minimum Stock",
              "Status",
            ]}
            rows={filtered.map((i) => [
              i.sku,
              i.name,
              i.type,
              i.unit,
              i.currentStock,
              i.minimumStock,
              i.isActive ? "Active" : "Inactive",
            ])}
          />
          {canEdit && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              Tambah Item
            </button>
          )}
        </div>
      </div>

      {/* Items Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-4 py-3 font-semibold">SKU</th>
                <th className="px-4 py-3 font-semibold">Nama Item</th>
                <th className="px-4 py-3 font-semibold">Jenis Item</th>
                <th className="px-4 py-3 font-semibold">Satuan</th>
                <th className="px-4 py-3 text-right font-semibold">
                  Current Stock
                </th>
                <th className="px-4 py-3 text-right font-semibold">
                  Minimum Stock
                </th>
                <th className="px-4 py-3 font-semibold">Status</th>
                {canEdit && (
                  <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={canEdit ? 8 : 7}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    Tidak ada item yang sesuai dengan pencarian.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const hasHistory =
                    item._count.inventoryTransactions +
                      item._count.productionOrders +
                      item._count.productionOrderMaterials +
                      item._count.purchaseRequestItems >
                    0;
                  return (
                    <tr
                      key={item.id}
                      className="transition hover:bg-slate-50/80"
                    >
                      <td className="px-4 py-3 font-mono font-bold text-slate-900">
                        {item.sku}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {item.name}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={item.type} />
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-600">
                        {item.unit}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                        {formatNumber(item.currentStock)} {item.unit}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-600">
                        {formatNumber(item.minimumStock)} {item.unit}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            item.isActive
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {item.isActive ? "Aktif" : "Nonaktif"}
                        </span>
                      </td>
                      {canEdit && (
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                              title="Ubah Item"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(item)}
                              className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                              title={
                                item.isActive
                                  ? "Nonaktifkan Item"
                                  : "Aktifkan Item"
                              }
                            >
                              <Power className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(item)}
                              className={`rounded-md border p-1.5 ${
                                hasHistory
                                  ? "border-slate-100 text-slate-300 cursor-not-allowed"
                                  : "border-rose-200 text-rose-600 hover:bg-rose-50"
                              }`}
                              title={
                                hasHistory
                                  ? "Tidak dapat dihapus karena sudah memiliki histori transaksi"
                                  : "Hapus Item"
                              }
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

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                {editingItem ? `Ubah Item ${editingItem.sku}` : "Tambah Item Baru"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700">
                    Kode SKU
                  </label>
                  <input
                    type="text"
                    required
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    placeholder="MAT-004 / FG-002"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">
                    Jenis Item
                  </label>
                  <select
                    value={type}
                    onChange={(e) =>
                      setType(
                        e.target.value as "RAW_MATERIAL" | "FINISHED_GOOD"
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  >
                    <option value="RAW_MATERIAL">RAW MATERIAL</option>
                    <option value="FINISHED_GOOD">FINISHED GOOD</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700">
                  Nama Item
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Steel Plate 2mm"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700">
                    Satuan
                  </label>
                  <select
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  >
                    {ITEM_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">
                    Minimum Stock
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={minimumStock}
                    onChange={(e) => setMinimumStock(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>

              {!editingItem ? (
                <div>
                  <label className="block font-semibold text-slate-700">
                    Saldo Awal (Opening Stock)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={initialStock}
                    onChange={(e) => setInitialStock(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Akan otomatis dicatat sebagai transaksi OPENING di Inventory
                    Movement.
                  </p>
                </div>
              ) : (
                <div className="rounded-lg bg-slate-50 p-3 text-[11px] text-slate-600">
                  Current Stock saat ini:{" "}
                  <strong>
                    {formatNumber(editingItem.currentStock)} {editingItem.unit}
                  </strong>
                  . Perubahan stok hanya dapat dilakukan melalui transaksi
                  penerimaan, pengeluaran, atau koreksi stok (Adjustment).
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="item-active"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                />
                <label htmlFor="item-active" className="text-slate-700">
                  Item berstatus Aktif
                </label>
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
                  {loading ? "Menyimpan..." : "Simpan Item"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
