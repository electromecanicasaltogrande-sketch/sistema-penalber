"use client";

import { useEffect, useState } from "react";
import { money } from "@/lib/format";
import { PASOS_REDONDEO, haciaArriba } from "@/lib/redondeo";

const CLAVE = "redondeo-paso";

// Paso de redondeo elegido ($10, $100 o $1.000); queda guardado en el equipo.
export function usePasoRedondeo(): [number, (p: number) => void] {
  const [paso, setPaso] = useState(100);
  useEffect(() => {
    const g = Number(localStorage.getItem(CLAVE));
    if ((PASOS_REDONDEO as readonly number[]).includes(g)) setPaso(g);
  }, []);
  return [
    paso,
    (p: number) => {
      setPaso(p);
      try {
        localStorage.setItem(CLAVE, String(p));
      } catch {}
    },
  ];
}

const yaRedondo = (n: number, paso: number) => haciaArriba(n, paso) === Math.round(n * 100) / 100;

// Botoncito debajo del precio de cada artículo
export function BotonRedondearItem({ precio, paso, onClick }: { precio: number; paso: number; onClick: () => void }) {
  if (precio <= 0 || yaRedondo(precio, paso)) return null;
  const nuevo = haciaArriba(precio, paso);
  return (
    <button
      type="button"
      onClick={onClick}
      title={`Redondear a ${money(nuevo)}`}
      className="mt-1 inline-flex min-h-[28px] items-center gap-1 rounded-full border border-border px-2 text-[11px] font-semibold text-ink-soft transition-[background-color,transform] duration-150 hover:border-ink hover:bg-accent/30 hover:text-ink active:scale-[0.96]"
    >
      <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M12 19V5M6 11l6-6 6 6" />
      </svg>
      {money(nuevo)}
    </button>
  );
}

// Bloque del total: elegir de a cuánto se redondea y redondear la cuenta
export function RedondearTotal({
  total,
  paso,
  onPaso,
  onRedondear,
}: {
  total: number;
  paso: number;
  onPaso: (p: number) => void;
  onRedondear: () => void;
}) {
  const objetivo = haciaArriba(total, paso);
  const listo = total > 0 && yaRedondo(total, paso);
  return (
    <div className="mt-1 rounded-lg border border-dashed border-border p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-ink-soft">Redondear para arriba a</span>
        <div className="flex gap-1" role="radiogroup" aria-label="Redondear a">
          {PASOS_REDONDEO.map((p) => (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={paso === p}
              onClick={() => onPaso(p)}
              className={`min-h-[32px] rounded-full px-2.5 text-xs font-semibold transition-colors ${
                paso === p ? "bg-ink text-white" : "border border-border text-ink-soft hover:bg-bg"
              }`}
            >
              ${p.toLocaleString("es-AR")}
            </button>
          ))}
        </div>
      </div>
      <button
        type="button"
        onClick={onRedondear}
        disabled={total <= 0 || listo}
        className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-accent px-3 text-sm font-semibold text-ink transition-[filter,transform] duration-150 hover:brightness-95 active:scale-[0.98] disabled:opacity-40"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M12 19V5M6 11l6-6 6 6" />
        </svg>
        {listo ? "El total ya está redondeado" : `Redondear total a ${money(objetivo)}`}
      </button>
      {!listo && total > 0 && (
        <p className="mt-1 text-center text-[11px] text-ink-faint">Ajusta solo el precio de los artículos para que la cuenta dé justo ese total.</p>
      )}
    </div>
  );
}
