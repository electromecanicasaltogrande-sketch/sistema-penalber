"use client";

import { useMemo, useState } from "react";
import { money } from "@/lib/format";

const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

export interface PuntoMes {
  clave: string; // yyyy-mm-dd (por día) o yyyy-mm (por mes)
  etiqueta: string;
  titulo: string;
  ventas: number;
  compras: number;
}

const fechaAr = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });

// Agrupa ventas y compras del período: por día si son hasta 62 días, si no por mes.
export function agruparPeriodo(
  desde: string,
  hasta: string,
  ventas: { creado_en: string; total: number; doc_type: string }[],
  compras: { fecha_factura: string; neto: number; iva: number; otros_impuestos: number }[],
): PuntoMes[] {
  const ini = new Date(desde + "T12:00:00");
  const fin = new Date(hasta + "T12:00:00");
  if (isNaN(ini.getTime()) || isNaN(fin.getTime()) || fin < ini) return [];
  const dias = Math.round((fin.getTime() - ini.getTime()) / 86400000) + 1;
  const porDia = dias <= 62;
  const puntos: PuntoMes[] = [];
  if (porDia) {
    for (let d = new Date(ini); d <= fin; d.setDate(d.getDate() + 1)) {
      const clave = d.toLocaleDateString("en-CA");
      puntos.push({
        clave,
        etiqueta: d.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" }),
        titulo: d.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
        ventas: 0,
        compras: 0,
      });
    }
  } else {
    for (let d = new Date(ini.getFullYear(), ini.getMonth(), 1); d <= fin; d.setMonth(d.getMonth() + 1)) {
      puntos.push({
        clave: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
        etiqueta: `${MESES[d.getMonth()]}${d.getMonth() === 0 || puntos.length === 0 ? ` ${String(d.getFullYear()).slice(2)}` : ""}`,
        titulo: `${MESES[d.getMonth()]} ${d.getFullYear()}`,
        ventas: 0,
        compras: 0,
      });
    }
  }
  const largo = porDia ? 10 : 7;
  const idx = new Map(puntos.map((m, i) => [m.clave, i]));
  for (const v of ventas) {
    // Fecha local argentina para que una venta de las 22 h no caiga en el día siguiente.
    const i = idx.get(fechaAr(v.creado_en).slice(0, largo));
    if (i === undefined) continue;
    puntos[i].ventas += (v.doc_type.startsWith("nc_") ? -1 : 1) * Number(v.total);
  }
  for (const c of compras) {
    const i = idx.get(c.fecha_factura.slice(0, largo));
    if (i === undefined) continue;
    puntos[i].compras += Number(c.neto) + Number(c.iva) + Number(c.otros_impuestos);
  }
  return puntos;
}

function abreviado(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `$${(n / 1_000_000).toFixed(1).replace(".", ",")} M`;
  if (Math.abs(n) >= 1_000) return `$${Math.round(n / 1_000)} mil`;
  return `$${Math.round(n)}`;
}

export default function ComprasVsVentas({ datos, subtitulo }: { datos: PuntoMes[]; subtitulo: string }) {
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
  const saltoEtiqueta = Math.max(1, Math.ceil(datos.length / 16));

  return (
    <div className="rounded-[28px] border border-border bg-surface/70 p-5 sm:p-6">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="titulo-display text-[24px] font-semibold text-ink">Compras vs. Ventas</p>
          <p className="text-xs text-ink-faint">{subtitulo}</p>
          <div className="mt-1 flex gap-4 text-xs text-ink-soft">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-verde" /> Ventas {money(totalV)}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-accent" /> Compras {money(totalC)}
            </span>
          </div>
        </div>
        <div className="min-h-[38px] text-right text-xs">
          {sel ? (
            <>
              <p className="font-semibold capitalize text-ink">{sel.titulo}</p>
              <p className="text-ink-soft">
                Ventas <b className="font-mono text-verde">{money(sel.ventas)}</b> · Compras{" "}
                <b className="font-mono text-ink">{money(sel.compras)}</b>
              </p>
              <p className={sel.ventas - sel.compras >= 0 ? "text-success" : "text-danger"}>
                Diferencia {money(sel.ventas - sel.compras)}
              </p>
            </>
          ) : (
            <p className="text-ink-faint">Pasá el mouse por una barra para ver el detalle</p>
          )}
        </div>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Gráfico de compras y ventas por mes">
        {[0.25, 0.5, 0.75, 1].map((p) => (
          <g key={p}>
            <line x1={PAD_L} x2={W} y1={(H - PAD_B) * (1 - p)} y2={(H - PAD_B) * (1 - p)} stroke="rgba(22,22,15,0.08)" strokeDasharray="3 5" />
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
              <rect x={x - barra - 1} y={H - PAD_B - hV} width={barra} height={hV} rx={3} fill="var(--verde)" />
              <rect x={x + 1} y={H - PAD_B - hC} width={barra} height={hC} rx={3} fill="var(--accent)" />
              <text x={x} y={H - 6} textAnchor="middle" fontSize={10} fill="var(--ink-soft)">
                {i % saltoEtiqueta === 0 ? d.etiqueta : ""}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
