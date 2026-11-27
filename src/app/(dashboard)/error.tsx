"use client";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-center">
      <h2 className="text-sm font-bold text-rose-900">
        Terjadi Kesalahan Operasional
      </h2>
      <p className="mt-1 text-xs text-rose-700">
        {error.message || "Gagal memuat data halaman."}
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-4 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
      >
        Muat Ulang Halaman
      </button>
    </div>
  );
}
