export default function StatCard({ icon: Icon, label, value, foot, tint }) {
  const palette =
    tint === 'mint'
      ? 'bg-emerald-50 text-emerald-600'
      : tint === 'amber'
        ? 'bg-amber-50 text-amber-600'
        : 'bg-violet-50 text-violet-600';
  return (
    <div className="soft-card flex min-h-[92px] items-center gap-3.5 px-4 py-4 sm:px-5">
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${palette}`}>
        <Icon size={19} strokeWidth={1.8} />
      </span>
      <div className="min-w-0">
        <p className="text-[10px] font-medium text-slate-400">{label}</p>
        <div className="mt-1 flex items-baseline gap-2">
          <span className="text-[22px] font-bold tracking-[-.04em] text-slate-800">{value}</span>
          <span className="hidden truncate text-[9px] text-slate-400 sm:inline">{foot}</span>
        </div>
      </div>
    </div>
  );
}
