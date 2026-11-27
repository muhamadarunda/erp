import { cn } from "@/lib/utils";

const STATUS_STYLES: Record<string, { bg: string; text: string; label: string }> = {
  // PO Statuses
  WAITING_MATERIAL: {
    bg: "bg-amber-50 border-amber-200",
    text: "text-amber-700",
    label: "Waiting Material",
  },
  READY: {
    bg: "bg-blue-50 border-blue-200",
    text: "text-blue-700",
    label: "Ready to Issue",
  },
  IN_PROGRESS: {
    bg: "bg-indigo-50 border-indigo-200",
    text: "text-indigo-700",
    label: "In Progress",
  },
  WAITING_QC: {
    bg: "bg-purple-50 border-purple-200",
    text: "text-purple-700",
    label: "Waiting QC",
  },
  COMPLETED: {
    bg: "bg-emerald-50 border-emerald-200",
    text: "text-emerald-700",
    label: "Completed",
  },
  CANCELLED: {
    bg: "bg-slate-100 border-slate-200",
    text: "text-slate-600",
    label: "Cancelled",
  },
  // PR Statuses
  DRAFT: {
    bg: "bg-slate-100 border-slate-200",
    text: "text-slate-700",
    label: "Draft",
  },
  SUBMITTED: {
    bg: "bg-amber-50 border-amber-200",
    text: "text-amber-700",
    label: "Submitted",
  },
  APPROVED: {
    bg: "bg-blue-50 border-blue-200",
    text: "text-blue-700",
    label: "Approved",
  },
  REJECTED: {
    bg: "bg-rose-50 border-rose-200",
    text: "text-rose-700",
    label: "Rejected",
  },
  PARTIALLY_RECEIVED: {
    bg: "bg-cyan-50 border-cyan-200",
    text: "text-cyan-700",
    label: "Partially Received",
  },
  RECEIVED: {
    bg: "bg-emerald-50 border-emerald-200",
    text: "text-emerald-700",
    label: "Received",
  },
  // Stock Statuses
  NORMAL: {
    bg: "bg-emerald-50 border-emerald-200",
    text: "text-emerald-700",
    label: "Normal",
  },
  LOW_STOCK: {
    bg: "bg-amber-50 border-amber-200",
    text: "text-amber-700",
    label: "Low Stock",
  },
  OUT_OF_STOCK: {
    bg: "bg-rose-50 border-rose-200",
    text: "text-rose-700",
    label: "Out of Stock",
  },
  SHORTAGE: {
    bg: "bg-rose-50 border-rose-200",
    text: "text-rose-700",
    label: "Shortage",
  },
  AVAILABLE: {
    bg: "bg-emerald-50 border-emerald-200",
    text: "text-emerald-700",
    label: "Available",
  },
  // Transaction Types
  OPENING: {
    bg: "bg-slate-100 border-slate-200",
    text: "text-slate-700",
    label: "OPENING",
  },
  RECEIPT: {
    bg: "bg-emerald-50 border-emerald-200",
    text: "text-emerald-700",
    label: "RECEIPT (+)",
  },
  ISSUE: {
    bg: "bg-amber-50 border-amber-200",
    text: "text-amber-700",
    label: "ISSUE (-)",
  },
  FINISHED_GOODS_RECEIPT: {
    bg: "bg-blue-50 border-blue-200",
    text: "text-blue-700",
    label: "FG RECEIPT (+)",
  },
  ADJUSTMENT: {
    bg: "bg-purple-50 border-purple-200",
    text: "text-purple-700",
    label: "ADJUSTMENT",
  },
  // Item types
  RAW_MATERIAL: {
    bg: "bg-slate-100 border-slate-200",
    text: "text-slate-700",
    label: "Raw Material",
  },
  FINISHED_GOOD: {
    bg: "bg-blue-50 border-blue-200",
    text: "text-blue-700",
    label: "Finished Good",
  },
};

export function StatusBadge({
  status,
  className,
}: {
  status: string;
  className?: string;
}) {
  const style = STATUS_STYLES[status] || {
    bg: "bg-slate-100 border-slate-200",
    text: "text-slate-700",
    label: status,
  };

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-medium",
        style.bg,
        style.text,
        className
      )}
    >
      {style.label}
    </span>
  );
}
