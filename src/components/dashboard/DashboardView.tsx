"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { money } from "@/lib/format";
import { diasHasta, type Cheque } from "@/lib/cheques/types";
import { createClient } from "@/lib/supabase/client";
import { traerTodo } from "@/lib/supabase/traerTodo";
import FechaInput from "@/components/ui/FechaInput";

export interface VentaDash {
  creado_en: string;
  total: number;
  doc_type: string;
  condicion_pago: string;
  cliente_nombre: string;
  empresa_cuit: string;
}

export interface DeudaProveedor {
  proveedor: string;
  total: number;
  facturas: number;
  masAntigua: string;
}

// Formas de cobro con el color de su tarjeta (fondo, texto, texto secundario).
const FORMAS = [
  { id: "efectivo", label: "Efectivo", bg: "#1E5B45", fg: "#F4F1E8", sub: "#CFE0D6" },
  { id: "transferencia", label: "Transferencia", bg: "#E8B931", fg: "#16160F", sub: "#4A3D0E" },
  { id: "cta_cte", label: "Cuenta corriente", bg: "#16160F", fg: "#F4F1E8", sub: "#C9C5B8" },
  { id: "tarjeta", label: "Tarjeta", bg: "#C93A25", fg: "#FFFFFF", sub: "#FBE3DE" },
  { id: "cheque", label: "Cheque / eCheq", bg: "#FBF9F4", fg: "#16160F", sub: "#5F5B4E" },
] as const;

const CAMPO =
  "rounded-full border border-border bg-surface px-4 py-2 text-sm text-ink outline-none focus:border-ink focus:ring-1 focus:ring-ink";

const fmtDia = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Argentina/Buenos_Aires" });
const diaAr = (d: Date | string) => fmtDia.format(typeof d === "string" ? new Date(d) : d);

function corto(n: number): string {
  const a = Math.abs(n);
  if (a >= 1e6) return `$${(n / 1e6).toLocaleString("es-AR", { maximumFractionDigits: 1 })} M`;
  if (a >= 1e3) return `$${Math.round(n / 1e3).toLocaleString("es-AR")} k`;
  return `$${Math.round(n)}`;
}

// Forma de cobro de una venta (las notas de crédito no suman a ninguna).
function formaDe(v: VentaDash): string | null {
  if (v.doc_type.startsWith("nc_") || v.condicion_pago === "nc") return null;
  if (v.condicion_pago === "echeq") return "cheque";
  return FORMAS.some((f) => f.id === v.condicion_pago) ? v.condicion_pago : "efectivo";
}

const neto = (v: VentaDash) => (v.doc_type.startsWith("nc_") ? -Number(v.total) : Number(v.total));

// Curva suave que pasa por todos los puntos (Catmull-Rom), sin bajar del piso.
function curva(pts: [number, number][], piso: number): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M${pts[0][0]},${pts[0][1]}`;
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1y = Math.min(piso, p1[1] + (p2[1] - p0[1]) / 6);
    const c2y = Math.min(piso, p2[1] - (p3[1] - p1[1]) / 6);
    d += ` C${p1[0] + (p2[0] - p0[0]) / 6},${c1y} ${p2[0] - (p3[0] - p1[0]) / 6},${c2y} ${p2[0]},${p2[1]}`;
  }
  return d;
}

type Balde = {
  total: number;
  n: number;
  facturado: number;
  nFact: number;
  formas: Record<string, number>;
  cantFormas: Record<string, number>;
};

const baldeVacio = (): Balde => ({ total: 0, n: 0, facturado: 0, nFact: 0, formas: {}, cantFormas: {} });

export default function DashboardView({
  nombre,
  ventas,
  cheques,
  deudas,
}: {
  nombre: string;
  ventas: VentaDash[];
  cheques: Cheque[];
  deudas: DeudaProveedor[];
}) {
  const [rango, setRango] = useState<7 | 14 | 30>(14);
  const [hover, setHover] = useState<number | null>(null);
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [ventasRango, setVentasRango] = useState<VentaDash[] | null>(null);
  const [cargando, setCargando] = useState(false);
  const [ahora, setAhora] = useState<Date | null>(null);
  useEffect(() => setAhora(new Date()), []);

  // Con una sola fecha se ve ese día; con las dos, el rango.
  const d0 = desde || hasta;
  const d1 = hasta || desde;
  const filtro = !!d0 && d1 >= d0;
  const diasRango = filtro
    ? Math.round((new Date(d1 + "T12:00:00").getTime() - new Date(d0 + "T12:00:00").getTime()) / 86400000) + 1
    : 0;
  const porMes = filtro && diasRango > 62;

  useEffect(() => {
    if (!filtro) {
      setVentasRango(null);
      return;
    }
    let cancelado = false;
    setCargando(true);
    const supabase = createClient();
    traerTodo<VentaDash>((a, b) =>
      supabase
        .from("ventas")
        .select("creado_en, total, doc_type, condicion_pago, cliente_nombre, empresa_cuit")
        .gte("creado_en", `${d0}T00:00:00-03:00`)
        .lte("creado_en", `${d1}T23:59:59.999-03:00`)
        .order("creado_en")
        .order("id")
        .range(a, b) as unknown as PromiseLike<{ data: VentaDash[] | null }>,
    ).then((filas) => {
      if (cancelado) return;
      setVentasRango(filas);
      setCargando(false);
    });
    return () => {
      cancelado = true;
    };
  }, [filtro, d0, d1]);

  const fuente = filtro ? (ventasRango ?? []) : ventas;

  const porClave = useMemo(() => {
    const m = new Map<string, Balde>();
    for (const v of fuente) {
      const k = porMes ? diaAr(v.creado_en).slice(0, 7) : diaAr(v.creado_en);
      const d = m.get(k) ?? baldeVacio();
      d.total += neto(v);
      d.n += 1;
      if (v.doc_type.startsWith("factura")) {
        d.facturado += Number(v.total);
        d.nFact += 1;
      }
      const f = formaDe(v);
      if (f) {
        d.formas[f] = (d.formas[f] ?? 0) + Number(v.total);
        d.cantFormas[f] = (d.cantFormas[f] ?? 0) + 1;
      }
      m.set(k, d);
    }
    return m;
  }, [fuente, porMes]);

  const diasAtras = (n: number) => {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return diaAr(d);
  };

  // Claves de los puntos del gráfico: últimos N días, o los días/meses del rango elegido.
  const claves = useMemo(() => {
    if (!filtro) return Array.from({ length: rango }, (_, i) => diasAtras(rango - 1 - i));
    const out: string[] = [];
    const ini = new Date(d0 + "T12:00:00");
    const fin = new Date(d1 + "T12:00:00");
    if (porMes) {
      for (let d = new Date(ini.getFullYear(), ini.getMonth(), 1, 12); d <= fin; d.setMonth(d.getMonth() + 1)) {
        out.push(d.toLocaleDateString("en-CA").slice(0, 7));
      }
    } else {
      for (let d = new Date(ini); d <= fin; d.setDate(d.getDate() + 1)) out.push(d.toLocaleDateString("en-CA"));
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtro, d0, d1, porMes, rango]);

  const sumar = (keys: string[]) => {
    const r = baldeVacio();
    for (const k of keys) {
      const d = porClave.get(k);
      if (!d) continue;
      r.total += d.total;
      r.n += d.n;
      r.facturado += d.facturado;
      r.nFact += d.nFact;
      for (const [f, v] of Object.entries(d.formas)) r.formas[f] = (r.formas[f] ?? 0) + v;
      for (const [f, v] of Object.entries(d.cantFormas)) r.cantFormas[f] = (r.cantFormas[f] ?? 0) + v;
    }
    return r;
  };

  // Los números grandes: hoy, o el período elegido. Las formas de cobro y el gráfico: el período del gráfico.
  const hoyKey = diasAtras(0);
  const principal = sumar(filtro ? claves : [hoyKey]);
  const ayer = porClave.get(diasAtras(1));
  const variacion = !filtro && ayer && ayer.total > 0 ? ((principal.total - ayer.total) / ayer.total) * 100 : null;
  const delGrafico = sumar(claves);
  const totalFormas = FORMAS.reduce((s, f) => s + (delGrafico.formas[f.id] ?? 0), 0);

  const puntos = claves.map((key) => {
    const d = porClave.get(key);
    const fecha = new Date((porMes ? key + "-01" : key) + "T12:00:00");
    return {
      key,
      fecha,
      label: porMes
        ? fecha.toLocaleDateString("es-AR", { month: "short", year: "2-digit" })
        : claves.length <= 7
          ? fecha.toLocaleDateString("es-AR", { weekday: "short" })
          : fecha.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" }),
      total: Math.max(0, d?.total ?? 0),
      n: d?.n ?? 0,
      formas: d?.formas ?? {},
    };
  });

  const W = 640;
  const H = 220;
  const PISO = H - 8;
  const max = Math.max(1, ...puntos.map((p) => p.total)) * 1.12;
  const paso = puntos.length > 1 ? W / (puntos.length - 1) : W;
  const coords: [number, number][] = puntos.map((p, i) => [
    puntos.length > 1 ? i * paso : W / 2,
    PISO - (p.total / max) * (PISO - 12),
  ]);
  const linea = curva(coords, PISO);
  const area = coords.length > 1 ? `${linea} L${coords[coords.length - 1][0]},${H} L${coords[0][0]},${H} Z` : "";
  const pHover = hover !== null ? puntos[hover] : null;
  const saltoEtiqueta = Math.max(1, Math.ceil(puntos.length / 10));

  // Lo que necesita atención: cheques vencidos o que vencen en 7 días, y lo que se debe a proveedores.
  const chequesUrgentes = [...cheques]
    .filter((c) => diasHasta(c.fechaVencimiento) <= 7)
    .sort((a, b) => a.fechaVencimiento.localeCompare(b.fechaVencimiento));
  const totalCheques = cheques.reduce((s, c) => s + c.importe, 0);
  const totalDeuda = deudas.reduce((s, d) => s + d.total, 0);
  const pendientes = chequesUrgentes.length + deudas.length;
  const chequesVisibles = chequesUrgentes.slice(0, 4);
  const deudasVisibles = deudas.slice(0, Math.max(1, 5 - chequesVisibles.length));

  const fCorta = (f: string) => f.split("-").reverse().join("/");
  const rotulo = d0 === d1 ? fCorta(d0) : `${fCorta(d0)} al ${fCorta(d1)}`;
  const hora = ahora?.getHours() ?? 9;
  const saludo = hora < 13 ? "Buen día" : hora < 20 ? "Buenas tardes" : "Buenas noches";
  const primerNombre = nombre.split(" ")[0];

  return (
    <div className="flex flex-col gap-6">
      <section className="dash-enter flex flex-wrap items-end justify-between gap-5" style={{ ["--i" as string]: 0 }}>
        <div>
          <p className="mb-2 min-h-[22px] text-[15px] text-ink-soft first-letter:uppercase">
            {ahora?.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" })}
          </p>
          <h2 className="titulo-display text-[34px] font-semibold leading-[1.06] text-ink sm:text-[46px]">
            <span className="block">
              {saludo}
              {primerNombre ? `, ${primerNombre}` : ""}.
            </span>
            <span className="block text-ink-soft">
              {filtro
                ? `${d0 === d1 ? `El ${rotulo}` : `Del ${rotulo}`}: ${corto(principal.total)} en ${principal.n} ventas.`
                : principal.n === 0
                  ? "Todavía no hay ventas hoy."
                  : `Hoy llevás ${corto(principal.total)} en ${principal.n} ${principal.n === 1 ? "venta" : "ventas"}.`}
            </span>
          </h2>
        </div>
        <Link
          href="/ventas"
          className="dash-press inline-flex min-h-[52px] items-center gap-3 rounded-full bg-ink px-7 text-[15px] font-medium text-[#F2EEE4]"
        >
          Nueva venta
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </Link>
      </section>

      <div className="dash-enter flex flex-wrap items-center gap-2.5" style={{ ["--i" as string]: 1 }}>
        <span className="text-sm font-medium text-ink-soft">Ver otras fechas</span>
        <FechaInput value={desde} onChange={setDesde} className={CAMPO} />
        <span className="text-sm text-ink-faint">a</span>
        <FechaInput value={hasta} onChange={setHasta} className={CAMPO} />
        {filtro && (
          <button
            type="button"
            onClick={() => {
              setDesde("");
              setHasta("");
            }}
            className="dash-press min-h-[40px] rounded-full bg-ink px-5 text-sm font-medium text-[#F2EEE4]"
          >
            Volver a hoy
          </button>
        )}
        {cargando && <span className="text-sm text-ink-faint">Buscando…</span>}
      </div>

      <section aria-label="Resumen" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          i={2}
          titulo={filtro ? (d0 === d1 ? "Vendido ese día" : "Vendido en el período") : "Vendido hoy"}
          valor={money(principal.total)}
          detalle={`${principal.n} comprobante${principal.n === 1 ? "" : "s"}`}
          variacion={variacion}
          icono={<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" />}
        />
        <Kpi
          i={3}
          titulo="Cobrado en efectivo"
          valor={money(principal.formas.efectivo ?? 0)}
          detalle="Con y sin factura"
          circulo="#1E5B45"
          claro
          icono={
            <>
              <rect x="3" y="7" width="18" height="10" rx="2" />
              <circle cx="12" cy="12" r="2.5" />
            </>
          }
        />
        <Kpi
          i={4}
          titulo="Facturado"
          valor={money(principal.facturado)}
          detalle={`${principal.nFact} factura${principal.nFact === 1 ? "" : "s"} A, B o C`}
          circulo="#E8B931"
          icono={<path d="M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6" />}
        />
        <Kpi
          i={5}
          titulo="Ticket promedio"
          valor={money(principal.n ? principal.total / principal.n : 0)}
          detalle="Por comprobante"
          icono={<path d="M4 19V9M10 19V5M16 19v-7M22 19H2" />}
        />
      </section>

      <section className="grid grid-cols-1 gap-5 xl:grid-cols-[2fr_1fr]">
        <div
          className="dash-enter flex min-w-0 flex-col gap-4 rounded-[32px] border border-border bg-surface/70 p-6 sm:p-7"
          style={{ ["--i" as string]: 6 }}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-[15px] text-ink-soft">{porMes ? "Ventas por mes" : "Ventas por día"}</p>
              <p className="titulo-display mt-1 text-[38px] font-semibold leading-none text-ink sm:text-[44px]">{money(delGrafico.total)}</p>
              <p className="mt-1.5 text-sm text-ink-soft">
                {filtro ? (d0 === d1 ? `el ${rotulo}` : `del ${rotulo}`) : `en los últimos ${rango} días`} · {delGrafico.n} comprobantes
              </p>
            </div>
            {!filtro && (
              <div className="flex gap-1 rounded-full bg-ink/[0.06] p-1">
                {([7, 14, 30] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRango(r)}
                    className={`dash-press min-h-[40px] rounded-full px-4 text-sm font-medium ${
                      rango === r ? "bg-ink text-[#F2EEE4]" : "text-ink hover:bg-ink/[0.06]"
                    }`}
                  >
                    {r} días
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="relative" onMouseLeave={() => setHover(null)}>
            <svg
              key={claves.join()}
              viewBox={`0 0 ${W} ${H}`}
              className="dash-fade block h-auto w-full overflow-visible"
              role="img"
              aria-label="Gráfico de ventas"
            >
              <defs>
                <linearGradient id="relleno-ventas" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#C93A25" stopOpacity="0.22" />
                  <stop offset="1" stopColor="#C93A25" stopOpacity="0" />
                </linearGradient>
              </defs>
              {[0.33, 0.66, 1].map((p) => {
                const y = PISO - (p * (PISO - 12)) / 1.12;
                return <line key={p} x1={0} x2={W} y1={y} y2={y} stroke="rgba(22,22,15,0.07)" strokeDasharray="3 5" />;
              })}
              {area && <path d={area} fill="url(#relleno-ventas)" />}
              <path d={linea} fill="none" stroke="#C93A25" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
              {hover !== null && coords[hover] && (
                <g>
                  <line x1={coords[hover][0]} x2={coords[hover][0]} y1={0} y2={H} stroke="rgba(22,22,15,0.18)" />
                  <circle cx={coords[hover][0]} cy={coords[hover][1]} r={5.5} fill="#FBF9F4" stroke="#C93A25" strokeWidth={2.5} />
                </g>
              )}
              {puntos.map((p, i) => (
                <rect
                  key={p.key}
                  x={(puntos.length > 1 ? i * paso : W / 2) - paso / 2}
                  y={0}
                  width={paso}
                  height={H}
                  fill="transparent"
                  onMouseEnter={() => setHover(i)}
                />
              ))}
            </svg>
            {pHover && (
              <div className="dash-tip pointer-events-none absolute right-0 top-0 z-10 w-56 rounded-[18px] bg-ink p-3.5 text-xs text-[#F4F1E8] shadow-lg">
                <p className="mb-1.5 font-semibold capitalize">
                  {porMes
                    ? pHover.fecha.toLocaleDateString("es-AR", { month: "long", year: "numeric" })
                    : pHover.fecha.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" })}
                </p>
                {FORMAS.filter((f) => pHover.formas[f.id]).map((f) => (
                  <p key={f.id} className="flex items-center justify-between gap-2 text-[#C9C5B8]">
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full" style={{ background: f.bg === "#FBF9F4" ? "#C9C5B8" : f.bg }} />
                      {f.label}
                    </span>
                    <span className="font-mono">{money(pHover.formas[f.id])}</span>
                  </p>
                ))}
                {pHover.n === 0 && <p className="text-[#C9C5B8]">Sin ventas.</p>}
                <p className="mt-1.5 flex justify-between border-t border-white/15 pt-1.5 font-semibold">
                  <span>{pHover.n} comp.</span>
                  <span className="font-mono">{money(pHover.total)}</span>
                </p>
              </div>
            )}
          </div>
          <div className="flex justify-between text-xs capitalize text-ink-soft">
            {puntos.map((p, i) => (
              <span key={p.key} className={i % saltoEtiqueta === 0 || i === puntos.length - 1 ? "" : "hidden"}>
                {p.label}
              </span>
            ))}
          </div>
        </div>

        <div
          className="dash-enter flex min-w-0 flex-col gap-1 rounded-[32px] bg-ink p-6 text-[#F4F1E8] sm:p-7"
          style={{ ["--i" as string]: 7 }}
        >
          <div className="flex items-center justify-between">
            <h2 className="titulo-display text-[26px] font-semibold">Te toca a vos</h2>
            <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-full bg-accent px-2.5 text-sm font-semibold text-ink">
              {pendientes}
            </span>
          </div>
          <p className="mb-2 text-sm text-[#C9C5B8]">Cheques por vencer y lo que se debe a proveedores.</p>

          {pendientes === 0 && <p className="border-t border-white/15 py-4 text-sm text-[#C9C5B8]">Todo al día.</p>}

          {chequesVisibles.map((c) => {
            const dias = diasHasta(c.fechaVencimiento);
            const texto =
              dias < 0 ? `venció hace ${-dias} d` : dias === 0 ? "vence hoy" : dias === 1 ? "vence mañana" : `vence en ${dias} días`;
            return (
              <Link key={c.id} href="/cheques" className="dash-press flex items-center gap-3 border-t border-white/15 py-3.5">
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${dias < 0 ? "bg-danger text-white" : "bg-[#F4F1E8] text-ink"}`}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="3" y="6" width="18" height="12" rx="2" />
                    <path d="M7 14h5" />
                  </svg>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium">Cheque de {c.titular}</span>
                  <span className={`block text-[13px] ${dias < 0 ? "text-[#F7B8AC]" : "text-[#C9C5B8]"}`}>{texto}</span>
                </span>
                <span className="titulo-display shrink-0 text-[17px] font-semibold">{corto(c.importe)}</span>
              </Link>
            );
          })}

          {deudasVisibles.map((d) => (
            <Link key={d.proveedor} href="/proveedores" className="dash-press flex items-center gap-3 border-t border-white/15 py-3.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent text-ink">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3 9l9-5 9 5v10H3zM9 19v-6h6v6" />
                </svg>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium">{d.proveedor}</span>
                <span className="block text-[13px] text-[#C9C5B8]">
                  {d.facturas} factura{d.facturas === 1 ? "" : "s"} sin pagar · desde {fCorta(d.masAntigua)}
                </span>
              </span>
              <span className="titulo-display shrink-0 text-[17px] font-semibold">{corto(d.total)}</span>
            </Link>
          ))}

          <div className="mt-auto grid grid-cols-2 gap-2 border-t border-white/15 pt-4 text-[13px] text-[#C9C5B8]">
            <Link href="/cheques" className="hover:text-white">
              Cheques en cartera
              <span className="titulo-display block text-[20px] font-semibold text-[#F4F1E8]">{corto(totalCheques)}</span>
            </Link>
            <Link href="/proveedores" className="hover:text-white">
              Deuda a proveedores
              <span className="titulo-display block text-[20px] font-semibold text-[#F4F1E8]">{corto(totalDeuda)}</span>
            </Link>
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <div className="dash-enter" style={{ ["--i" as string]: 8 }}>
          <h2 className="titulo-display text-[28px] font-semibold text-ink">Cómo te pagaron</h2>
          <p className="mt-1 text-[15px] text-ink-soft">
            {filtro ? (d0 === d1 ? `El ${rotulo}` : `Del ${rotulo}`) : `Últimos ${rango} días`}, según la forma de cobro.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {FORMAS.map((f, i) => {
            const monto = delGrafico.formas[f.id] ?? 0;
            const cant = delGrafico.cantFormas[f.id] ?? 0;
            const pct = totalFormas ? Math.round((monto / totalFormas) * 100) : 0;
            return (
              <div
                key={f.id}
                className="dash-enter dash-card flex min-h-[190px] flex-col justify-between gap-4 rounded-[28px] p-5"
                style={{
                  background: f.bg,
                  color: f.fg,
                  border: f.bg === "#FBF9F4" ? "1px solid var(--border)" : undefined,
                  ["--i" as string]: 9 + i,
                }}
              >
                <div>
                  <p className="text-[13px]" style={{ color: f.sub }}>
                    {cant} {cant === 1 ? "venta" : "ventas"}
                  </p>
                  <p className="titulo-display mt-2 text-[21px] font-semibold leading-tight">{f.label}</p>
                </div>
                <div>
                  <p className="titulo-display text-[28px] font-semibold leading-none">{corto(monto)}</p>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full" style={{ background: "rgba(127,127,127,0.25)" }}>
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, background: f.fg }} />
                  </div>
                  <p className="mt-1.5 text-[13px]" style={{ color: f.sub }}>
                    {pct}% del total
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function Kpi({
  i,
  titulo,
  valor,
  detalle,
  variacion,
  icono,
  circulo,
  claro,
}: {
  i: number;
  titulo: string;
  valor: string;
  detalle?: string;
  variacion?: number | null;
  icono: React.ReactNode;
  circulo?: string;
  claro?: boolean;
}) {
  return (
    <div
      className="dash-enter dash-card flex items-center gap-4 rounded-[28px] border border-border bg-surface/70 px-5 py-5"
      style={{ ["--i" as string]: i }}
    >
      <span
        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full"
        style={{ background: circulo ?? "rgba(22,22,15,0.07)", color: claro ? "#F4F1E8" : "#16160F" }}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {icono}
        </svg>
      </span>
      <div className="min-w-0">
        <p className="titulo-display truncate text-[27px] font-semibold leading-none text-ink">{valor}</p>
        <p className="mt-1.5 text-sm text-ink-soft">{titulo}</p>
        <p className="flex flex-wrap items-center gap-x-2 text-xs text-ink-faint">
          {detalle && <span>{detalle}</span>}
          {variacion !== undefined && variacion !== null && (
            <span className={`font-semibold ${variacion >= 0 ? "text-success" : "text-danger"}`}>
              {variacion >= 0 ? "▲" : "▼"} {Math.abs(variacion).toFixed(0)}% vs. ayer
            </span>
          )}
        </p>
      </div>
    </div>
  );
}
