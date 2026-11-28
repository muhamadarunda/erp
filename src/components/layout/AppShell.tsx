"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Package,
  Layers,
  Truck,
  Boxes,
  ArrowLeftRight,
  FileSpreadsheet,
  Factory,
  ShieldCheck,
  BarChart3,
  Users,
  LogOut,
  Menu,
  X,
  ChevronRight,
  Building2,
} from "lucide-react";
import { SessionUser } from "@/lib/auth/session";
import { ROLE_LABELS, UserRole } from "@/lib/constants";
import { logoutAction } from "@/lib/actions/auth.actions";
import { cn } from "@/lib/utils";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
}

interface NavSection {
  title: string;
  items: NavItem[];
}

const NAV_SECTIONS: NavSection[] = [
  {
    title: "Overview",
    items: [
      {
        label: "Dashboard",
        href: "/dashboard",
        icon: LayoutDashboard,
        roles: [
          "ADMIN",
          "PPIC",
          "PURCHASING",
          "WAREHOUSE",
          "OPERATOR",
          "QC",
          "MANAGEMENT",
        ],
      },
    ],
  },
  {
    title: "Master Data",
    items: [
      {
        label: "Items Master",
        href: "/master-data/items",
        icon: Package,
        roles: ["ADMIN", "PPIC", "PURCHASING", "WAREHOUSE", "MANAGEMENT"],
      },
      {
        label: "Bill of Materials",
        href: "/master-data/bom",
        icon: Layers,
        roles: ["ADMIN", "PPIC", "MANAGEMENT"],
      },
      {
        label: "Suppliers",
        href: "/master-data/suppliers",
        icon: Truck,
        roles: ["ADMIN", "PURCHASING", "PPIC", "MANAGEMENT"],
      },
    ],
  },
  {
    title: "Inventory & Procurement",
    items: [
      {
        label: "Stock Overview",
        href: "/inventory/stock",
        icon: Boxes,
        roles: ["ADMIN", "PPIC", "PURCHASING", "WAREHOUSE", "MANAGEMENT"],
      },
      {
        label: "Inventory Movement",
        href: "/inventory/movements",
        icon: ArrowLeftRight,
        roles: ["ADMIN", "PPIC", "WAREHOUSE", "MANAGEMENT"],
      },
      {
        label: "Purchase Requests",
        href: "/procurement/requests",
        icon: FileSpreadsheet,
        roles: ["ADMIN", "PPIC", "PURCHASING", "WAREHOUSE", "MANAGEMENT"],
      },
    ],
  },
  {
    title: "Manufacturing & QC",
    items: [
      {
        label: "Production Orders",
        href: "/production/orders",
        icon: Factory,
        roles: ["ADMIN", "PPIC", "WAREHOUSE", "OPERATOR", "QC", "MANAGEMENT"],
      },
      {
        label: "QC Inspection",
        href: "/quality/inspections",
        icon: ShieldCheck,
        roles: ["ADMIN", "QC", "PPIC", "MANAGEMENT"],
      },
    ],
  },
  {
    title: "Analytics & System",
    items: [
      {
        label: "Operational Reports",
        href: "/reports",
        icon: BarChart3,
        roles: ["ADMIN", "PPIC", "PURCHASING", "WAREHOUSE", "QC", "MANAGEMENT"],
      },
      {
        label: "User Management",
        href: "/users",
        icon: Users,
        roles: ["ADMIN"],
      },
    ],
  },
];

const BREADCRUMB_MAP: Record<string, { section: string; title: string }> = {
  "/dashboard": { section: "Overview", title: "Operational Dashboard" },
  "/master-data/items": { section: "Master Data", title: "Item Master (Raw Materials & Finished Goods)" },
  "/master-data/bom": { section: "Master Data", title: "Bill of Materials (BOM)" },
  "/master-data/suppliers": { section: "Master Data", title: "Supplier Master" },
  "/inventory/stock": { section: "Inventory", title: "Stock Overview & Control" },
  "/inventory/movements": { section: "Inventory", title: "Inventory Movement Ledger" },
  "/procurement/requests": { section: "Procurement", title: "Purchase Requests & Goods Receipt" },
  "/production/orders": { section: "Production", title: "Production Orders & Material Planning" },
  "/quality/inspections": { section: "Quality Control", title: "QC Final Inspection & FG Receipt" },
  "/reports": { section: "Reports", title: "Manufacturing Operational Reports" },
  "/users": { section: "Administration", title: "User & Role Management" },
};

export function AppShell({
  user,
  children,
}: {
  user: SessionUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const visibleSections = NAV_SECTIONS.map((sec) => ({
    ...sec,
    items: sec.items.filter(
      (item) => user.role === "ADMIN" || item.roles.includes(user.role)
    ),
  })).filter((sec) => sec.items.length > 0);

  const currentMeta =
    BREADCRUMB_MAP[pathname] ||
    (pathname.startsWith("/production/orders/")
      ? {
          section: "Production Management",
          title: "Production Order Detail & Execution",
        }
      : { section: "MFG FLOW", title: "Manufacturing Operations" });

  const handleLogout = async () => {
    setLoggingOut(true);
    await logoutAction();
    router.push("/login");
    router.refresh();
  };

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex h-full w-64 shrink-0 flex-col bg-slate-900 text-slate-200 transition-transform duration-200 lg:static lg:translate-x-0",
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        {/* Brand Header */}
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-800 px-5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 font-bold text-white shadow-sm">
              MF
            </div>
            <div>
              <div className="text-sm font-bold tracking-wide text-white">
                MFG FLOW
              </div>
              <div className="text-[11px] text-slate-400">
                PT Sinar Komponen Nusantara
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded p-1 text-slate-400 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-5 overflow-y-auto overscroll-y-none px-3 py-4">
          {visibleSections.map((section) => (
            <div key={section.title}>
              <div className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {section.title}
              </div>
              <div className="space-y-1">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const active =
                    pathname === item.href ||
                    (item.href !== "/dashboard" &&
                      pathname.startsWith(item.href));
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      prefetch={true}
                      onClick={() => setSidebarOpen(false)}
                      className={cn(
                        "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                        active
                          ? "bg-blue-600 text-white shadow-sm"
                          : "text-slate-300 hover:bg-slate-800 hover:text-white"
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* User Footer inside Sidebar */}
        <div className="shrink-0 border-t border-slate-800 p-4">
          <div className="mb-3 rounded-lg bg-slate-800/80 p-3">
            <div className="truncate text-xs font-semibold text-white">
              {user.name}
            </div>
            <div className="truncate text-[11px] text-slate-400">
              {user.email}
            </div>
            <div className="mt-1.5 inline-block rounded bg-blue-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-blue-300">
              Role: {user.role}
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-rose-600 hover:border-rose-600 hover:text-white disabled:opacity-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            {loggingOut ? "Keluar..." : "Logout Sistem"}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0 h-full overflow-hidden">
        {/* Top Header */}
        <header className="z-30 flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 shadow-sm sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <span>MFG FLOW</span>
                <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                <span>{currentMeta.section}</span>
              </div>
              <h1 className="text-sm font-bold text-slate-900 sm:text-base">
                {currentMeta.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-600 md:flex">
              <Building2 className="h-3.5 w-3.5 text-blue-600" />
              <span className="font-medium">PT Sinar Komponen Nusantara</span>
              <span className="text-slate-300">|</span>
              <span className="text-slate-500">
                {ROLE_LABELS[user.role]}
              </span>
            </div>
          </div>
        </header>

        {/* Scrollable Content + Footer */}
        <div className="flex flex-1 flex-col overflow-y-auto overscroll-y-none">
          {/* Page Container */}
          <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
            {children}
          </main>

          {/* Footer */}
          <footer className="border-t border-slate-200 bg-white px-6 py-3 text-center text-xs text-slate-500">
            MFG FLOW — Manufacturing Operations Management System • Simulasi
            Portofolio Sistem Informasi Industri (PT Sinar Komponen Nusantara)
          </footer>
        </div>
      </div>
    </div>
  );
}
