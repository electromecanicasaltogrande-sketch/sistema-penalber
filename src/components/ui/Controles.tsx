"use client";

// Controles pensados para mouse y pantalla táctil (áreas de toque de 44px o más).

export function BotonQuitar({ onClick, label = "Quitar" }: { onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-danger transition-[background-color,transform] duration-150 hover:bg-danger/10 active:scale-[0.94]"
    >
      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
      </svg>
    </button>
  );
}

// Interruptor tipo "switch": toda la fila se puede tocar.
export function Interruptor({
  activo,
  onChange,
  texto,
  detalle,
}: {
  activo: boolean;
  onChange: (v: boolean) => void;
  texto: string;
  detalle?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={activo}
      onClick={() => onChange(!activo)}
      className={`flex min-h-[44px] w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition-colors duration-150 ${
        activo ? "border-copper bg-copper-soft" : "border-border hover:bg-bg"
      }`}
    >
      <span className="min-w-0">
        <span className="block text-sm font-medium text-ink">{texto}</span>
        {detalle && <span className="block text-[11px] text-ink-faint">{detalle}</span>}
      </span>
      <span
        aria-hidden
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors duration-150 ${activo ? "bg-ink" : "bg-border"}`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-150 ${
            activo ? "translate-x-[22px]" : "translate-x-0.5"
          }`}
        />
      </span>
    </button>
  );
}
