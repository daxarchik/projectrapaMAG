import { useEffect, useRef } from "react";
import { Leaf, Lock } from "lucide-react";

function TreeIcon({ status }) {
  if (status === "completed") {
    return (
      <svg viewBox="0 0 64 64" className="w-14 h-14 drop-shadow">
        <ellipse cx="32" cy="52" rx="22" ry="7" fill="#5c3a21" />
        <path d="M16 32 L12 52 Q32 58 52 52 L48 32 Z" fill="#8b5a2b" />
        <ellipse cx="32" cy="32" rx="16" ry="6" fill="#d2a679" stroke="#6f4518" strokeWidth="2" />
        <ellipse cx="32" cy="32" rx="9" ry="3.2" fill="none" stroke="#a67c52" strokeWidth="1.5" />
        <circle cx="48" cy="46" r="4" fill="#4ade80" />
      </svg>
    );
  }

  if (status === "damaged") {
    return (
      <svg viewBox="0 0 64 64" className="w-16 h-16 drop-shadow">
        <rect x="27" y="40" width="10" height="16" rx="2" fill="#7c4a21" />
        <path d="M27 42 L37 38 L33 44 Z" fill="#fef08a" />
        <g transform="rotate(14 32 38)">
          <circle cx="32" cy="24" r="15" fill="#65a30d" />
          <circle cx="22" cy="28" r="10" fill="#84cc16" />
          <circle cx="42" cy="28" r="10" fill="#4d7c0f" />
        </g>
      </svg>
    );
  }

  const locked = status === "locked";
  return (
    <svg viewBox="0 0 64 64" className={`w-16 h-16 drop-shadow ${locked ? "opacity-45 grayscale" : ""}`}>
      <rect x="27" y="38" width="10" height="18" rx="3" fill="#7c4a21" />
      <circle cx="32" cy="22" r="16" fill="#16a34a" />
      <circle cx="21" cy="28" r="11" fill="#22c55e" />
      <circle cx="43" cy="28" r="11" fill="#15803d" />
      <circle cx="32" cy="14" r="10" fill="#4ade80" />
    </svg>
  );
}

export default function ForestMap({ levelsData, onSelectLevel }) {
  const levels = levelsData?.levels || [];
  const reversedLevels = [...levels].reverse();
  const offsets = [0, 44, 62, 34, -14, -54, -38, 8];
  const bottomRef = useRef(null);

  useEffect(() => {
    if (levels.length > 0) {
      bottomRef.current?.scrollIntoView({ behavior: "instant" });
    }
  }, [levels.length]);

  return (
    <div className="relative min-h-full w-full bg-lime-400 pb-24 pt-3 px-4 overflow-x-hidden">
      {/* Листочки у правому верхньому куті */}
      <div className="sticky top-3 z-20 flex justify-end pointer-events-none mb-2">
        <div className="pointer-events-auto bg-white/90 backdrop-blur border-2 border-emerald-700 rounded-2xl px-3 py-1 shadow-md flex items-center gap-1.5 font-extrabold text-emerald-900 text-sm">
          <Leaf className="w-4 h-4 text-emerald-600 fill-emerald-500" />
          <span>{levelsData?.total_leaves ?? 0}</span>
          <span className="text-xs font-semibold text-emerald-700/80">/ {levelsData?.max_leaves ?? 200}</span>
        </div>
      </div>

      {levels.length === 0 ? (
        <div className="text-center py-16 text-emerald-950/70 text-sm font-semibold">
          Завантаження рівнів...
        </div>
      ) : (
        <div className="relative flex flex-col items-center gap-7 pt-4">
          {reversedLevels.map((lvl) => {
            const shift = offsets[(lvl.id - 1) % offsets.length];
            const isLocked = lvl.status === "locked";

            return (
              <div
                key={lvl.id}
                style={{ transform: `translateX(${shift}px)` }}
                className="relative flex flex-col items-center"
              >
                <button
                  disabled={isLocked}
                  onClick={() => onSelectLevel(lvl.id)}
                  className={`relative group flex flex-col items-center transition-transform ${
                    isLocked ? "cursor-not-allowed" : "active:scale-95 hover:scale-105"
                  }`}
                >
                  <div
                    className={`w-20 h-20 rounded-full flex items-center justify-center border-4 shadow-md ${
                      lvl.status === "completed"
                        ? "bg-amber-100 border-amber-500"
                        : lvl.status === "damaged"
                        ? "bg-orange-100 border-orange-500"
                        : lvl.status === "available"
                        ? "bg-emerald-50 border-emerald-700 ring-4 ring-white/50"
                        : "bg-slate-200/80 border-slate-500"
                    }`}
                  >
                    <TreeIcon status={lvl.status} />
                    {isLocked && (
                      <div className="absolute inset-0 flex items-center justify-center">
                        <Lock className="w-6 h-6 text-slate-700 bg-white/80 rounded-full p-1" />
                      </div>
                    )}
                  </div>

                  <span className="absolute -top-1 -left-1 w-6 h-6 rounded-full bg-emerald-900 text-white text-xs font-bold flex items-center justify-center shadow">
                    {lvl.id}
                  </span>

                  {lvl.best_leaves > 0 && (
                    <span className="absolute -top-1 -right-2 bg-amber-400 text-amber-950 text-[11px] font-extrabold px-1.5 py-0.5 rounded-full shadow flex items-center gap-0.5">
                      <Leaf className="w-3 h-3 fill-emerald-700 text-emerald-700" />
                      {lvl.best_leaves}
                    </span>
                  )}
                </button>

                <div className="mt-1.5 bg-white/90 backdrop-blur px-2.5 py-0.5 rounded-xl shadow-sm text-center max-w-[150px]">
                  <p className="text-xs font-bold text-emerald-950 truncate">{lvl.title}</p>
                  <p className="text-[10px] font-semibold text-emerald-700">{lvl.cefr}</p>
                </div>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>
      )}
    </div>
  );
}