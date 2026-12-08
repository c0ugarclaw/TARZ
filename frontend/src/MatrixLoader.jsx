import { useMemo } from 'react';

const GLYPHS = '01アイウエオカキクケコサシスセソタチツテトナニヌネノΣΠΔΩλμ01';

export default function MatrixLoader({ sourceCount = 0, model = 'qwen2.5:3b' }) {
  const columns = useMemo(() => {
    return Array.from({ length: 18 }, (_, colIdx) => {
      const chars = Array.from({ length: 7 }, (__, rowIdx) => {
        const pick = (colIdx * 7 + rowIdx * 13) % GLYPHS.length;
        return GLYPHS[pick];
      });
      return {
        id: colIdx,
        chars,
        duration: `${1.3 + (colIdx % 5) * 0.25}s`,
        delay: `-${(colIdx % 7) * 0.22}s`,
      };
    });
  }, []);

  return (
    <div className="relative overflow-hidden border-2 border-emerald-500/60 bg-zinc-950 p-4 select-none">
      {/* Falling Matrix Rain Columns */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex justify-between px-2 opacity-40 overflow-hidden"
      >
        {columns.map((col) => (
          <div
            key={col.id}
            style={{
              '--fall-dur': col.duration,
              '--fall-delay': col.delay,
            }}
            className="matrix-column flex flex-col items-center font-pixel-ui text-[10px] leading-tight text-emerald-400"
          >
            {col.chars.map((ch, idx) => (
              <span
                key={idx}
                className={idx === col.chars.length - 1 ? 'text-emerald-200 font-bold' : ''}
              >
                {ch}
              </span>
            ))}
          </div>
        ))}
      </div>

      {/* Foreground Status Readout */}
      <div className="relative z-10 flex flex-col items-center justify-center py-3 text-center space-y-1.5 bg-zinc-950/75 border border-emerald-500/30">
        <div className="flex items-center gap-2 font-pixel-title text-[10px] text-emerald-400 tracking-wider">
          <span className="inline-block w-2 h-2 bg-emerald-400 animate-ping" />
          <span>DECODING NEURAL MATRIX...</span>
        </div>
        <p className="font-pixel-ui text-[11px] text-emerald-300/80">
          MODEL: {model} · SCANNING {sourceCount} SOURCE(S)
        </p>
      </div>
    </div>
  );
}