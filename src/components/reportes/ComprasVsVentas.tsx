"use client";

import { useMemo, useState } from "react";
import { money } from "@/lib/format";

const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

export interface PuntoMes {
  clave: string; // yyyy-mm
  ventas: number;
  compras: number;
}

// Agrupa por mes (últimos 12 meses, incluido el actual) ventas y compras.
export function agruparPorMes(
  ventas: { creado_en: string; total: number; doc_type: string }[],
  compras: { fecha_factura: string; neto: number; iva: number; otros_impuestos: number }[],
): PuntoMes[] {
  const hoy = new Date();
  const meses: PuntoMes[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
    meses.push({ clave: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, ventas: 0, compras: 0 });
  }
  const idx = new Map(meses.map((m, i) => [m.clave, i]));
  for (const v of ventas) {
    // Fecha local argentina para que una venta de las 22 h no caiga en el mes siguiente.
    const f = new Date(v.creado_en).toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });
    const i = idx.get(f.slice(0, 7));
    if (i === undefined) continue;
    meses[i].ventas += (v.doc_type.startsWith("nc_") ? -1 : 1) * Number(v.total);
  }
  for (const c of compras) {
    const i = idx.get(c.fecha_factura.slice(0, 7));
    if (i === undefined) continue;
    meses[i].compras += Number(c.neto) + Number(c.iva) + Number(c.otros_impuestos);
  }
  return meses;
}

function abreviado(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `$${(n / 1_000_000).toFixed(1).replace(".", ",")} M`;
  if (Math.abs(n) >= 1_000) return `$${Math.round(n / 1_000)} mil`;
  return `$${Math.round(n)}`;
}

export default function ComprasVsVentas({ datos }: { datos: PuntoMes[] }) {
  const [activo, setActivo] = useState<number | null>(null);
  const max = useMemo(() => Math.max(1, ...datos.flatMap((d) => [d.ventas, d.compras])), [datos]);
  const totalV = datos.reduce((s, d) => s + d.ventas, 0);
  const totalC = datos.reduce((s, d) => s + d.compras, 0);
  const sel = activo !== null ? datos[activo] : null;

  const W = 720;
  const H = 220;
  const PAD_B = 22;
  const PAD_L = 52;
  const anchoGrupo = (W - PAD_L) / datos.length;
  const barra = Math.min(22, anchoGrupo / 3);

  return (
    <div className="rounded-[var(--radius-app)] border border-border bg-surface p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-ink">Compras vs. Ventas — últimos 12 meses</p>
          <div className="mt-1 flex gap-4 text-xs text-ink-soft">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-copper" /> Ventas {money(totalV)}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-ink-faint" /> Compras {money(totalC)}
            </span>
          </div>
        </div>
        <div className="min-h-[38px] text-right text-xs">
          {sel ? (
            <>
              <p className="font-semibold text-ink">
                {MESES[Number(sel.clave.slice(5)) - 1]} {sel.clave.slice(0, 4)}
              </p>
              <p className="text-ink-soft">
                Ventas <b className="font-mono text-copper">{money(sel.ventas)}</b> · Compras{" "}
                <b className="font-mono text-ink">{money(sel.compras)}</b>
              </p>
              <p className={sel.ventas - sel.compras >= 0 ? "text-success" : "text-danger"}>
                Diferencia {money(sel.ventas - sel.compras)}
              </p>
            </>
          ) : (
            <p className="text-ink-faint">Pasá el mouse por un mes para ver el detalle</p>
          )}
        </div>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="h-56 w-full" role="img" aria-label="Gráfico de compras y ventas por mes">
        {[0.25, 0.5, 0.75, 1].map((p) => (
          <g key={p}>
            <line x1={PAD_L} x2={W} y1={(H - PAD_B) * (1 - p)} y2={(H - PAD_B) * (1 - p)} stroke="var(--border)" strokeDasharray="3 4" />
            <text x={2} y={(H - PAD_B) * (1 - p) - 3} fontSize={9} fill="var(--ink-faint)">
              {abreviado(max * p)}
            </text>
          </g>
        ))}
        {datos.map((d, i) => {
          const x = PAD_L + i * anchoGrupo + anchoGrupo / 2;
          const hV = (Math.max(0, d.ventas) / max) * (H - PAD_B);
          const hC = (Math.max(0, d.compras) / max) * (H - PAD_B);
          const atenuado = activo !== null && activo !== i;
          return (
            <g
              key={d.clave}
              onMouseEnter={() => setActivo(i)}
              onMouseLeave={() => setActivo(null)}
              style={{ opacity: atenuado ? 0.45 : 1, transition: "opacity 150ms ease-out" }}
            >
              <rect x={PAD_L + i * anchoGrupo} y={0} width={anchoGrupo} height={H} fill="transparent" />
              <rect x={x - barra - 1} y={H - PAD_B - hV} width={barra} height={hV} rx={3} fill="var(--copper)" />
              <rect x={x + 1} y={H - PAD_B - hC} width={barra} height={hC} rx={3} fill="var(--ink-faint)" />
              <text x={x} y={H - 6} textAnchor="middle" fontSize={10} fill="var(--ink-soft)">
                {MESES[Number(d.clave.slice(5)) - 1]}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
