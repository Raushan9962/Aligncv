export default function IconTile({ icon: Icon, tint = 'violet', size = 18 }) {
  const color =
    tint === 'mint'
      ? 'bg-emerald-50 text-emerald-600'
      : tint === 'amber'
        ? 'bg-amber-50 text-amber-600'
        : tint === 'rose'
          ? 'bg-rose-50 text-rose-600'
          : 'bg-violet-50 text-violet-600';
  return (
    <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${color}`}>
      <Icon size={size} strokeWidth={1.8} />
    </span>
  );
}
