"use client";

import { useState } from "react";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { CsvExportButton } from "@/components/shared/CsvExportButton";
import { formatDateTime, formatNumber } from "@/lib/utils";
import { Search } from "lucide-react";

interface MovementRow {
  id: string;
  transactionType: string;
  quantity: number;
  balanceAfter: number;
  referenceType: string | null;
  referenceId: string | null;
  notes: string | null;
  createdAt: Date | string;
  item: {
    sku: string;
    name: string;
    unit: string;
  };
  createdBy: {
    name: string;
    role: string;
  };
}

export function MovementsClient({ movements }: { movements: MovementRow[] }) {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");

  const filtered = movements.filter((m) => {
    const matchSearch =
      m.item.sku.toLowerCase().includes(search.toLowerCase()) ||
      m.item.name.toLowerCase().includes(search.toLowerCase()) ||
      (m.referenceId || "").toLowerCase().includes(search.toLowerCase()) ||
      (m.notes || "").toLowerCase().includes(search.toLowerCase());
    const matchType =
      typeFilter === "ALL" || m.transactionType === typeFilter;
    return matchSearch && matchType;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative min-w-[240px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari SKU, item, atau nomor referensi..."
              className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-xs focus:border-blue-600 focus:outline-none"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700"
          >
            <option value="ALL">Semua Jenis Transaksi</option>
            <option value="OPENING">OPENING (Saldo Awal)</option>
            <option value="RECEIPT">RECEIPT (Penerimaan Pembelian)</option>
            <option value="ISSUE">ISSUE (Pengeluaran Produksi)</option>
            <option value="FINISHED_GOODS_RECEIPT">
              FINISHED_GOODS_RECEIPT (Hasil Lolos QC)
            </option>
            <option value="ADJUSTMENT">ADJUSTMENT (Koreksi Stok)</option>
          </select>
        </div>

        <CsvExportButton
          filename="inventory-movements-mfgflow"
          headers={[
            "Tanggal",
            "SKU",
            "Nama Item",
            "Jenis Transaksi",
            "Quantity",
            "Saldo Setelah Transaksi",
            "Satuan",
            "Referensi",
            "Pengguna",
            "Catatan",
          ]}
          rows={filtered.map((m) => [
            formatDateTime(m.createdAt),
            m.item.sku,
            m.item.name,
            m.transactionType,
            m.quantity,
            m.balanceAfter,
            m.item.unit,
            m.referenceId || "-",
            m.createdBy.name,
            m.notes || "-",
          ])}
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-4 py-3 font-semibold">Tanggal & Waktu</th>
                <th className="px-4 py-3 font-semibold">Item</th>
                <th className="px-4 py-3 font-semibold">Jenis Transaksi</th>
                <th className="px-4 py-3 text-right font-semibold">
                  Quantity (+)
                </th>
                <th className="px-4 py-3 text-right font-semibold">
                  Saldo Akhir
                </th>
                <th className="px-4 py-3 font-semibold">Referensi Dokumen</th>
                <th className="px-4 py-3 font-semibold">Pengguna</th>
                <th className="px-4 py-3 font-semibold">Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    Tidak ada histori pergerakan stok yang ditemukan.
                  </td>
                </tr>
              ) : (
                filtered.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                      {formatDateTime(m.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-mono font-bold text-slate-900">
                        {m.item.sku}
                      </span>{" "}
                      <span className="font-medium text-slate-800">
                        {m.item.name}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={m.transactionType} />
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                      {formatNumber(m.quantity)} {m.item.unit}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-blue-700">
                      {formatNumber(m.balanceAfter)} {m.item.unit}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-700">
                      {m.referenceId || "-"}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {m.createdBy.name}
                    </td>
                    <td className="px-4 py-3 text-slate-500 max-w-xs truncate">
                      {m.notes || "-"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
