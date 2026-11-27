"use client";

import FechaInput from "@/components/ui/FechaInput";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { traerTodo } from "@/lib/supabase/traerTodo";
import { money } from "@/lib/format";
import type { VentaRow } from "@/lib/ventas/historial";
import ComprasVsVentas, { agruparPeriodo } from "./ComprasVsVentas";
import MasVendidos from "./MasVendidos";

interface FacturaCompraLite {
  id: string;
  tipo_comprobante: string;
  neto: number;
  iva: number;
  otros_impuestos: number;
  fecha_factura: string;
}
interface ReparacionLite {
  id: string;
  total: number;
  entregada: boolean;
  creado_en: string;
}
interface PresupuestoTallerLite {
  id: string;
  estado: string;
  cobro_no_hizo: number | null;
  creado_en: string;
}

const FIELD =
  "rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-copper focus:ring-1 focus:ring-copper";

const iso = (d: Date) => d.toLocaleDateString("en-CA");
function primerDiaMes() {
  const d = new Date();
  return iso(new Date(d.getFullYear(), d.getMonth(), 1));
}
function hoy() {
  return iso(new Date());
}

// Atajos de período: [etiqueta, desde, hasta].
function atajos(): [string, string, string][] {
  const h = new Date();
  const y = h.getFullYear();
  const m = h.getMonth();
  return [
    ["Hoy", hoy(), hoy()],
    ["Este mes", iso(new Date(y, m, 1)), hoy()],
    ["Mes pasado", iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))],
    ["Últimos 3 meses", iso(new Date(y, m - 2, 1)), hoy()],
    ["Últimos 12 meses", iso(new Date(y, m - 11, 1)), hoy()],
    ["Este año", iso(new Date(y, 0, 1)), hoy()],
  ];
}

// Lo que trae la página del servidor cubre ~400 días; antes de eso se consulta aparte.
const DIAS_PRECARGADOS = 395;

export default function ReportesView({
  ventas,
  facturasCompra,
  reparaciones,
  presupuestosTaller,
}: {
  ventas: VentaRow[];
  facturasCompra: FacturaCompraLite[];
  reparaciones: ReparacionLite[];
  presupuestosTaller: PresupuestoTallerLite[];
}) {
  const [desde, setDesde] = useState(primerDiaMes());
  const [hasta, setHasta] = useState(hoy());

  // Con una sola fecha cargada se muestra ese día.
  const d0 = desde || hasta;
  const d1 = hasta || desde;
  const enRango = (fecha: string) => !!d0 && fecha.slice(0, 10) >= d0 && fecha.slice(0, 10) <= d1;

  const [anteriores, setAnteriores] = useState<{ ventas: VentaRow[]; compras: FacturaCompraLite[] } | null>(null);
  const [buscando, setBuscando] = useState(false);
  useEffect(() => {
    const limite = iso(new Date(Date.now() - DIAS_PRECARGADOS * 86400000));
    if (!d0 || d0 >= limite) {
      setAnteriores(null);
      return;
    }
    let cancelado = false;
    setBuscando(true);
    const supabase = createClient();
    Promise.all([
      traerTodo<VentaRow>((a, b) =>
        supabase
          .from("ventas")
          .select("id, numero, tipo, doc_type, empresa_cuit, cliente_nombre, dni, condicion_pago, subtotal, descuento, total, discrimina_iva, cae, cae_vencimiento, creado_en")
          .gte("creado_en", `${d0}T00:00:00-03:00`)
          .lte("creado_en", `${d1}T23:59:59.999-03:00`)
          .order("id")
          .range(a, b) as unknown as PromiseLike<{ data: VentaRow[] | null }>,
      ),
      traerTodo<FacturaCompraLite>((a, b) =>
        supabase
          .from("facturas_compra")
          .select("id, tipo_comprobante, neto, iva, otros_impuestos, fecha_factura")
          .gte("fecha_factura", d0)
          .lte("fecha_factura", d1)
          .order("id")
          .range(a, b) as unknown as PromiseLike<{ data: FacturaCompraLite[] | null }>,
      ),
    ]).then(([v, c]) => {
      if (cancelado) return;
      setAnteriores({ ventas: v, compras: c });
      setBuscando(false);
    });
    return () => {
      cancelado = true;
    };
  }, [d0, d1]);

  const ventasBase = anteriores?.ventas ?? ventas;
  const comprasBase = anteriores?.compras ?? facturasCompra;

  const ventasFiltradas = useMemo(() => ventasBase.filter((v) => enRango(v.creado_en)), [ventasBase, d0, d1]);
  const comprasFiltradas = useMemo(() => comprasBase.filter((f) => enRango(f.fecha_factura)), [comprasBase, d0, d1]);
  const reparacionesFiltradas = useMemo(() => reparaciones.filter((r) => enRango(r.creado_en)), [reparaciones, d0, d1]);
  const presTallerFiltrados = useMemo(() => presupuestosTaller.filter((p) => enRango(p.creado_en)), [presupuestosTaller, d0, d1]);

  const ventasReporte = useMemo(() => {
    let efectivo = 0;
    let facturado = 0;
    let totalReal = 0;
    for (const v of ventasFiltradas) {
      const esNC = v.doc_type.startsWith("nc_");
      const signo = esNC ? -1 : 1;
      totalReal += signo * v.total;
      if (v.condicion_pago === "efectivo") efectivo += signo * v.total;
      if (v.doc_type.startsWith("factura")) facturado += signo * v.total;
    }
    return { efectivo, facturado, totalReal };
  }, [ventasFiltradas]);

  const comprasReporte = useMemo(() => {
    let facturado = 0;
    let remito = 0;
    for (const f of comprasFiltradas) {
      const total = f.neto + f.iva + f.otros_impuestos;
      if (f.tipo_comprobante === "Remito") remito += total;
      else facturado += total;
    }
    return { facturado, remito, total: facturado + remito };
  }, [comprasFiltradas]);

  const tallerReporte = useMemo(() => {
    const reparacionesCobradas = reparacionesFiltradas
      .filter((r) => r.entregada)
      .reduce((s, r) => s + r.total, 0);
    const presupuestosNoRealizados = presTallerFiltrados
      .filter((p) => p.estado === "NoLoHizo")
      .reduce((s, p) => s + (p.cobro_no_hizo ?? 0), 0);
    return { reparacionesCobradas, presupuestosNoRealizados, total: reparacionesCobradas + presupuestosNoRealizados };
  }, [reparacionesFiltradas, presTallerFiltrados]);

  const diferencia = ventasReporte.totalReal - comprasReporte.total;
  const porPeriodo = useMemo(() => agruparPeriodo(d0, d1, ventasFiltradas, comprasFiltradas), [d0, d1, ventasFiltradas, comprasFiltradas]);
  const fechaCorta = (f: string) => (f ? f.split("-").reverse().join("/") : "");
  const subtitulo = d0 === d1 ? fechaCorta(d0) : `${fechaCorta(d0)} al ${fechaCorta(d1)}`;

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-2.5">
        <label className="text-xs font-semibold text-ink-soft">Período</label>
        <FechaInput value={desde} onChange={setDesde} className={FIELD} />
        <span className="text-xs text-ink-faint">a</span>
        <FechaInput value={hasta} onChange={setHasta} className={FIELD} />
        <div className="flex flex-wrap gap-1">
          {atajos().map(([label, a, b]) => (
            <button
              key={label}
              type="button"
              onClick={() => {
                setDesde(a);
                setHasta(b);
              }}
              className={`rounded-full border px-3 py-1 text-xs font-medium ${
                desde === a && hasta === b ? "border-copper bg-copper text-white" : "border-border text-ink-soft hover:bg-bg"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {buscando && <span className="text-xs text-ink-faint">Buscando datos anteriores…</span>}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Seccion titulo="Ventas">
          <Fila label="Cobrado en efectivo" value={ventasReporte.efectivo} />
          <Fila label="Vendido facturado" value={ventasReporte.facturado} />
          <p className="mt-1 text-[11px] text-ink-faint">
            Estas dos cifras pueden superponerse (una venta facturada puede haberse cobrado en efectivo).
          </p>
          <Fila label="Total vendido (real)" value={ventasReporte.totalReal} strong />
        </Seccion>

        <Seccion titulo="Compras de mercadería">
          <Fila label="Comprado facturado" value={comprasReporte.facturado} />
          <Fila label="Comprado por remito" value={comprasReporte.remito} />
          <Fila label="Total comprado" value={comprasReporte.total} strong />
        </Seccion>

        <Seccion titulo="Taller">
          <Fila label="Reparaciones cobradas (entregadas)" value={tallerReporte.reparacionesCobradas} />
          <Fila label="Presupuestos no realizados (cobro)" value={tallerReporte.presupuestosNoRealizados} />
          <Fila label="Total taller" value={tallerReporte.total} strong />
        </Seccion>

        <Seccion titulo="Comprado vs. Vendido">
          <Fila label="Vendido (real)" value={ventasReporte.totalReal} />
          <Fila label="Comprado (total)" value={comprasReporte.total} />
          <div className="mt-2 flex items-center justify-between border-t border-border pt-2 text-sm font-bold">
            <span>{diferencia >= 0 ? "Se vendió más de lo que se compró" : "Se compró más de lo que se vendió"}</span>
            <span className={`font-mono ${diferencia >= 0 ? "text-success" : "text-danger"}`}>{money(Math.abs(diferencia))}</span>
          </div>
        </Seccion>
      </div>

      <div className="mt-4">
        <ComprasVsVentas datos={porPeriodo} subtitulo={subtitulo} />
      </div>

      <div className="mt-4">
        <MasVendidos desde={d0} hasta={d1} />
      </div>
    </div>
  );
}

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="rounded-[28px] border border-border bg-surface/70 p-5 sm:p-6">
      <p className="titulo-display mb-3 text-[22px] font-semibold text-ink">{titulo}</p>
      {children}
    </div>
  );
}

function Fila({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div
      className={`flex items-baseline justify-between gap-3 py-1.5 ${
        strong ? "mt-1 border-t border-border pt-3 text-ink" : "text-sm text-ink-soft"
      }`}
    >
      <span className={strong ? "text-sm font-semibold" : ""}>{label}</span>
      <span className={strong ? "titulo-display text-[26px] font-semibold" : "font-mono"}>{money(value)}</span>
    </div>
  );
}
