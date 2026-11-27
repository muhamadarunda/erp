"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { loginAction } from "@/lib/actions/auth.actions";
import {
  Factory,
  Lock,
  Mail,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Shield,
} from "lucide-react";

const DEMO_ACCOUNTS = [
  {
    role: "Admin",
    email: "admin@mfgflow.local",
    desc: "Akses penuh seluruh modul & user demo",
  },
  {
    role: "PPIC",
    email: "ppic@mfgflow.local",
    desc: "Buat Production Order, BOM & PR kekurangan material",
  },
  {
    role: "Purchasing",
    email: "purchasing@mfgflow.local",
    desc: "Verifikasi & setujui Purchase Request",
  },
  {
    role: "Warehouse",
    email: "warehouse@mfgflow.local",
    desc: "Terima material PR & Issue material ke produksi",
  },
  {
    role: "Operator",
    email: "operator@mfgflow.local",
    desc: "Catat hasil produksi harian & produk defect",
  },
  {
    role: "QC",
    email: "qc@mfgflow.local",
    desc: "Inspeksi akhir kualitas & transfer ke Finished Goods",
  },
  {
    role: "Management",
    email: "manager@mfgflow.local",
    desc: "Monitoring KPI eksekutif & laporan operasional",
  },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("ppic@mfgflow.local");
  const [password, setPassword] = useState("demo123");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const res = await loginAction({ email, password });
    if (!res.success) {
      setError(res.error || "Gagal login.");
      setLoading(false);
      return;
    }

    router.push("/dashboard");
    router.refresh();
  };

  const handleQuickFill = (selectedEmail: string) => {
    setEmail(selectedEmail);
    setPassword("demo123");
    setError(null);
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-900 py-10 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-5xl">
        <div className="grid grid-cols-1 overflow-hidden rounded-2xl border border-slate-800 bg-white shadow-2xl lg:grid-cols-12">
          {/* Left Panel: Industrial Context & Login Form */}
          <div className="flex flex-col justify-between p-8 sm:p-10 lg:col-span-6">
            <div>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
                  <Factory className="h-5 w-5" />
                </div>
                <div>
                  <span className="text-lg font-bold tracking-tight text-slate-900">
                    MFG FLOW
                  </span>
                  <p className="text-xs font-medium text-slate-500">
                    Manufacturing Operations Management System
                  </p>
                </div>
              </div>

              <div className="mt-6">
                <h1 className="text-2xl font-bold text-slate-900">
                  Masuk ke Sistem Operasional
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  PT Sinar Komponen Nusantara — Pabrik Manufaktur Komponen Logam
                  & Pendukung Industri.
                </p>
              </div>

              {error && (
                <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3.5 text-xs font-medium text-rose-700">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                    Email Perusahaan
                  </label>
                  <div className="relative mt-1.5">
                    <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      placeholder="nama@mfgflow.local"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                    Kata Sandi
                  </label>
                  <div className="relative mt-1.5">
                    <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      placeholder="••••••••"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-50"
                >
                  <span>{loading ? "Memverifikasi..." : "Login ke MFG FLOW"}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            </div>

            <div className="mt-8 border-t border-slate-100 pt-4 text-[11px] text-slate-500">
              Catatan: Seluruh data perusahaan, pemasok, pengguna, dan angka
              operasional merupakan data simulasi portofolio sistem informasi
              industri.
            </div>
          </div>

          {/* Right Panel: Interactive Demo Role Selector */}
          <div className="bg-slate-50 border-t border-slate-200 p-8 sm:p-10 lg:col-span-6 lg:border-l lg:border-t-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-blue-600" />
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-900">
                  Akun Demo Berdasarkan Role
                </h2>
              </div>
              <span className="rounded-md bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-800">
                Password: demo123
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Klik salah satu akun di bawah ini untuk mengisi form login secara
              otomatis dan menguji alur bisnis sesuai tanggung jawab role:
            </p>

            <div className="mt-4 space-y-2">
              {DEMO_ACCOUNTS.map((acc) => {
                const isSelected = email === acc.email;
                return (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => handleQuickFill(acc.email)}
                    className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition ${
                      isSelected
                        ? "border-blue-600 bg-blue-50/70 ring-1 ring-blue-600"
                        : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-100/60"
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-900">
                          {acc.role}
                        </span>
                        <span className="font-mono text-xs text-blue-700">
                          {acc.email}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-slate-500">
                        {acc.desc}
                      </p>
                    </div>
                    {isSelected && (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-600" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
