"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  approveOrRejectPurchaseRequestAction,
  createManualPurchaseRequestAction,
  receivePurchaseRequestMaterialsAction,
} from "@/lib/actions/inventory-procurement.actions";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { CsvExportButton } from "@/components/shared/CsvExportButton";
import { formatDate, formatNumber, roundQty } from "@/lib/utils";
import {
  Plus,
  Check,
  X,
  PackagePlus,
  Search,
  CheckCircle2,
  AlertCircle,
  Trash2,
} from "lucide-react";

interface PRItemRow {
  id: string;
  itemId: string;
  requestedQuantity: number;
  receivedQuantity: number;
  item: {
    sku: string;
    name: string;
    unit: string;
  };
}

interface PRRow {
  id: string;
  requestNumber: string;
  status: string;
  notes: string | null;
  createdAt: Date | string;
  supplier: { id: string; name: string; supplierCode: string } | null;
  productionOrder: { id: string; orderNumber: string } | null;
  requestedBy: { name: string };
  approvedBy: { name: string } | null;
  items: PRItemRow[];
}

export function PurchaseRequestsClient({
  purchaseRequests,
  suppliers,
  rawMaterials,
  userRole,
}: {
  purchaseRequests: PRRow[];
  suppliers: Array<{ id: string; supplierCode: string; name: string }>;
  rawMaterials: Array<{ id: string; sku: string; name: string; unit: string }>;
  userRole: string;
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [createModal, setCreateModal] = useState(false);
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id || "");
  const [notes, setNotes] = useState("");
  const [manualItems, setManualItems] = useState<
    Array<{ itemId: string; requestedQuantity: number }>
  >([{ itemId: rawMaterials[0]?.id || "", requestedQuantity: 10 }]);

  const [receiveModalPR, setReceiveModalPR] = useState<PRRow | null>(null);
  const [receiveQuantities, setReceiveQuantities] = useState<
    Record<string, number>
  >({});
  const [supplierRef, setSupplierRef] = useState("");
  const [receiveNotes, setReceiveNotes] = useState("");

  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const canCreatePR = ["ADMIN", "PPIC", "PURCHASING"].includes(userRole);
  const canApprovePR = ["ADMIN", "PURCHASING"].includes(userRole);
  const canReceivePR = ["ADMIN", "WAREHOUSE"].includes(userRole);

  const filtered = purchaseRequests.filter((pr) => {
    const matchSearch =
      pr.requestNumber.toLowerCase().includes(search.toLowerCase()) ||
      (pr.productionOrder?.orderNumber || "")
        .toLowerCase()
        .includes(search.toLowerCase()) ||
      (pr.supplier?.name || "").toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === "ALL" || pr.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const handleCreateManualPR = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setFeedback(null);

    const res = await createManualPurchaseRequestAction({
      supplierId: supplierId || undefined,
      notes,
      items: manualItems,
    });

    setLoading(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Gagal." });
      return;
    }

    setCreateModal(false);
    setNotes("");
    setFeedback({
      type: "success",
      message: `Purchase Request ${res.data?.requestNumber} berhasil dibuat.`,
    });
    router.refresh();
  };

  const handleDecision = async (
    pr: PRRow,
    decision: "APPROVED" | "REJECTED"
  ) => {
    setLoading(true);
    setFeedback(null);

    const res = await approveOrRejectPurchaseRequestAction({
      purchaseRequestId: pr.id,
      decision,
    });

    setLoading(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Gagal." });
      return;
    }

    setFeedback({
      type: "success",
      message: `Purchase Request ${pr.requestNumber} berhasil diubah menjadi ${decision}.`,
    });
    router.refresh();
  };

  const openReceiveModal = (pr: PRRow) => {
    const initialMap: Record<string, number> = {};
    for (const item of pr.items) {
      const rem = roundQty(
        Math.max(item.requestedQuantity - item.receivedQuantity, 0)
      );
      initialMap[item.id] = rem;
    }
    setReceiveQuantities(initialMap);
    setSupplierRef(`SJ-${pr.requestNumber.slice(-4)}`);
    setReceiveNotes("");
    setReceiveModalPR(pr);
  };

  const handleReceiveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiveModalPR) return;
    setLoading(true);
    setFeedback(null);

    const itemsPayload = receiveModalPR.items.map((i) => ({
      purchaseRequestItemId: i.id,
      quantity: Number(receiveQuantities[i.id] || 0),
    }));

    const res = await receivePurchaseRequestMaterialsAction({
      purchaseRequestId: receiveModalPR.id,
      supplierReference: supplierRef,
      notes: receiveNotes,
      items: itemsPayload,
    });

    setLoading(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Gagal." });
      return;
    }

    setReceiveModalPR(null);
    setFeedback({
      type: "success",
      message: `Material atas ${receiveModalPR.requestNumber} berhasil diterima ke Gudang dan stok otomatis diperbarui.`,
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
              placeholder="Cari nomor PR, Production Order, supplier..."
              className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-xs focus:border-blue-600 focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700"
          >
            <option value="ALL">Semua Status PR</option>
            <option value="SUBMITTED">SUBMITTED</option>
            <option value="APPROVED">APPROVED</option>
            <option value="PARTIALLY_RECEIVED">PARTIALLY_RECEIVED</option>
            <option value="RECEIVED">RECEIVED</option>
            <option value="REJECTED">REJECTED</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <CsvExportButton
            filename="purchase-requests-mfgflow"
            headers={[
              "PR Number",
              "Tanggal",
              "Peminta",
              "Ref Production Order",
              "Supplier",
              "Daftar Material",
              "Status",
            ]}
            rows={filtered.map((pr) => [
              pr.requestNumber,
              formatDate(pr.createdAt),
              pr.requestedBy.name,
              pr.productionOrder?.orderNumber || "Manual",
              pr.supplier?.name || "-",
              pr.items
                .map(
                  (i) =>
                    `${i.item.name}: Req ${i.requestedQuantity} / Rec ${i.receivedQuantity} ${i.item.unit}`
                )
                .join("; "),
              pr.status,
            ])}
          />
          {canCreatePR && (
            <button
              type="button"
              onClick={() => setCreateModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              Buat Manual PR
            </button>
          )}
        </div>
      </div>

      {/* PR List */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-4 py-3 font-semibold">PR Number</th>
                <th className="px-4 py-3 font-semibold">Tanggal</th>
                <th className="px-4 py-3 font-semibold">Peminta</th>
                <th className="px-4 py-3 font-semibold">Ref. Order</th>
                <th className="px-4 py-3 font-semibold">Supplier</th>
                <th className="px-4 py-3 font-semibold">
                  Daftar Material (Requested vs Received)
                </th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 text-right font-semibold">
                  Tindakan Operasional
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    Belum ada Purchase Request. Anda dapat membuatnya secara
                    otomatis dari halaman detail Production Order yang
                    kekurangan material atau tombol Buat Manual PR.
                  </td>
                </tr>
              ) : (
                filtered.map((pr) => (
                  <tr key={pr.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-mono font-bold text-slate-900">
                      {pr.requestNumber}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                      {formatDate(pr.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {pr.requestedBy.name}
                    </td>
                    <td className="px-4 py-3 font-mono">
                      {pr.productionOrder ? (
                        <Link
                          href={`/production/orders/${pr.productionOrder.id}`}
                          className="font-bold text-blue-600 hover:underline"
                        >
                          {pr.productionOrder.orderNumber}
                        </Link>
                      ) : (
                        <span className="text-slate-400">Manual</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {pr.supplier ? pr.supplier.name : "-"}
                    </td>
                    <td className="px-4 py-3">
                      <div className="space-y-1">
                        {pr.items.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-3 rounded bg-slate-50 px-2 py-1 text-[11px]"
                          >
                            <span className="font-semibold text-slate-800">
                              {item.item.sku} — {item.item.name}
                            </span>
                            <span className="font-mono text-slate-700">
                              Diminta:{" "}
                              <strong>
                                {formatNumber(item.requestedQuantity)}{" "}
                                {item.item.unit}
                              </strong>{" "}
                              | Diterima:{" "}
                              <strong className="text-emerald-700">
                                {formatNumber(item.receivedQuantity)}{" "}
                                {item.item.unit}
                              </strong>
                            </span>
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={pr.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        {canApprovePR &&
                          ["DRAFT", "SUBMITTED"].includes(pr.status) && (
                            <>
                              <button
                                type="button"
                                disabled={loading}
                                onClick={() => handleDecision(pr, "APPROVED")}
                                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
                              >
                                <Check className="h-3.5 w-3.5" />
                                Approve
                              </button>
                              <button
                                type="button"
                                disabled={loading}
                                onClick={() => handleDecision(pr, "REJECTED")}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                              >
                                <X className="h-3.5 w-3.5" />
                                Reject
                              </button>
                            </>
                          )}

                        {canReceivePR &&
                          ["APPROVED", "PARTIALLY_RECEIVED"].includes(
                            pr.status
                          ) && (
                            <button
                              type="button"
                              onClick={() => openReceiveModal(pr)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700"
                            >
                              <PackagePlus className="h-3.5 w-3.5" />
                              Receive Materials
                            </button>
                          )}

                        {!["DRAFT", "SUBMITTED", "APPROVED", "PARTIALLY_RECEIVED"].includes(
                          pr.status
                        ) && (
                          <span className="text-[11px] text-slate-400">
                            Selesai
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Manual PR Modal */}
      {createModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                Buat Purchase Request Manual
              </h3>
              <button
                type="button"
                onClick={() => setCreateModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleCreateManualPR}
              className="mt-4 space-y-4 text-xs"
            >
              <div>
                <label className="block font-semibold text-slate-700">
                  Pilih Supplier
                </label>
                <select
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.supplierCode} — {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-slate-700">
                    Daftar Material yang Diminta
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setManualItems([
                        ...manualItems,
                        {
                          itemId: rawMaterials[0]?.id || "",
                          requestedQuantity: 10,
                        },
                      ])
                    }
                    className="text-xs font-semibold text-blue-600 hover:underline"
                  >
                    + Tambah Baris
                  </button>
                </div>

                <div className="mt-2 space-y-2">
                  {manualItems.map((row, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <select
                        value={row.itemId}
                        onChange={(e) => {
                          const next = [...manualItems];
                          next[idx].itemId = e.target.value;
                          setManualItems(next);
                        }}
                        className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5"
                      >
                        {rawMaterials.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.sku} — {m.name} ({m.unit})
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={row.requestedQuantity}
                        onChange={(e) => {
                          const next = [...manualItems];
                          next[idx].requestedQuantity = Number(e.target.value);
                          setManualItems(next);
                        }}
                        className="w-28 rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
                      />
                      {manualItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setManualItems(
                              manualItems.filter((_, i) => i !== idx)
                            )
                          }
                          className="rounded border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700">
                  Catatan Pengadaan
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Contoh: Restock bahan baku rutin"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setCreateModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 font-medium text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {loading ? "Menyimpan..." : "Kirim Purchase Request"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Warehouse Goods Receipt Modal */}
      {receiveModalPR && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Penerimaan Material Gudang ({receiveModalPR.requestNumber})
                </h3>
                <p className="text-xs text-slate-500">
                  Mencatat Goods Receipt, menambah stok bahan baku, dan membuat
                  Inventory Movement
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReceiveModalPR(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleReceiveSubmit}
              className="mt-4 space-y-4 text-xs"
            >
              <div className="space-y-2.5">
                {receiveModalPR.items.map((item) => {
                  const remaining = roundQty(
                    Math.max(
                      item.requestedQuantity - item.receivedQuantity,
                      0
                    )
                  );
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900">
                          {item.item.sku} — {item.item.name}
                        </span>
                        <span className="font-mono text-slate-600">
                          Sisa belum diterima:{" "}
                          <strong className="text-blue-700">
                            {formatNumber(remaining)} {item.item.unit}
                          </strong>
                        </span>
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-3">
                        <span className="text-slate-500">
                          Diminta: {formatNumber(item.requestedQuantity)}{" "}
                          {item.item.unit} • Sudah diterima:{" "}
                          {formatNumber(item.receivedQuantity)} {item.item.unit}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <label className="font-semibold text-slate-700">
                            Terima Sekarang:
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max={remaining}
                            disabled={remaining <= 0}
                            value={receiveQuantities[item.id] ?? 0}
                            onChange={(e) =>
                              setReceiveQuantities({
                                ...receiveQuantities,
                                [item.id]: Number(e.target.value),
                              })
                            }
                            className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-right font-mono font-bold text-slate-900"
                          />
                          <span className="font-mono text-slate-600">
                            {item.item.unit}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700">
                    No. Surat Jalan Supplier
                  </label>
                  <input
                    type="text"
                    value={supplierRef}
                    onChange={(e) => setSupplierRef(e.target.value)}
                    placeholder="SJ-..."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">
                    Catatan Gudang
                  </label>
                  <input
                    type="text"
                    value={receiveNotes}
                    onChange={(e) => setReceiveNotes(e.target.value)}
                    placeholder="Kondisi fisik baik & lengkap"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setReceiveModalPR(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 font-medium text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {loading ? "Memproses..." : "Konfirmasi Penerimaan Material"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
