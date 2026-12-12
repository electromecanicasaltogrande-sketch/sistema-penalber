"use client";

import { money } from "@/lib/format";
import { haciaArriba } from "@/lib/redondeo";

// Siempre se redondea para arriba de a 500: 29.400 → 29.500, 29.600 → 30.000
export const PASO_REDONDEO = 500;

const yaRedondo = (n: number, paso: number) => haciaArriba(n, paso) === Math.round(n * 100) / 100;

// Botoncito debajo del precio de cada artículo
export function BotonRedondearItem({ precio, onClick }: { precio: number; onClick: () => void }) {
  const paso = PASO_REDONDEO;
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
      Redondear {money(nuevo)}
    </button>
  );
}

// Botón del total: redondea la cuenta ajustando los precios de los artículos
export function RedondearTotal({ total, onRedondear }: { total: number; onRedondear: () => void }) {
  if (total <= 0 || yaRedondo(total, PASO_REDONDEO)) return null;
  return (
    <button
      type="button"
      onClick={onRedondear}
      title="Ajusta el precio de los artículos para que la cuenta dé justo ese total"
      className="mt-1 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-dashed border-ink/30 px-3 text-sm font-semibold text-ink transition-[background-color,transform] duration-150 hover:bg-accent/30 active:scale-[0.98]"
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M12 19V5M6 11l6-6 6 6" />
      </svg>
      Redondear a {money(haciaArriba(total, PASO_REDONDEO))}
    </button>
  );
}
