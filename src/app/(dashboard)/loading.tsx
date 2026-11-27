export default function DashboardLoading() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="h-16 rounded-xl bg-slate-200/70" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <div className="h-24 rounded-xl bg-slate-200/70" />
        <div className="h-24 rounded-xl bg-slate-200/70" />
        <div className="h-24 rounded-xl bg-slate-200/70" />
        <div className="h-24 rounded-xl bg-slate-200/70" />
      </div>
      <div className="h-72 rounded-xl bg-slate-200/70" />
    </div>
  );
}
