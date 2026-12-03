export default function StatTile({ label, value, sub, destacado, compact = false }) {
  return (
    <div
      className={`glass rounded-xl ${compact ? "px-2.5 py-1.5" : "px-3 py-2"} ${
        destacado ? "border-t-2 border-t-xuma-green-dark" : ""
      }`}
    >
      <div className="text-[10px] uppercase tracking-wide text-white/60 whitespace-nowrap">{label}</div>
      <div className={`mt-0.5 ${compact ? "text-base" : "text-lg"} font-bold text-white leading-tight`}>{value}</div>
      {sub && <div className="mt-0.5 text-[10px] text-white/50 whitespace-nowrap">{sub}</div>}
    </div>
  );
}
