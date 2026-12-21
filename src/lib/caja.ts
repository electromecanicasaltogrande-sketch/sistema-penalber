import type { SupabaseClient } from "@supabase/supabase-js";
import { traerTodo } from "@/lib/supabase/traerTodo";

// ---------- Tipos ----------

export interface Caja {
  id: string;
  estado: "abierta" | "cerrada";
  abierta_en: string;
  abierta_por_nombre: string;
  fondo_inicial: number;
  cerrada_en: string | null;
  cerrada_por_nombre: string | null;
  efectivo_esperado: number | null;
  efectivo_contado: number | null;
  diferencia: number | null;
  fondo_siguiente: number | null;
  retiro: number | null;
  billetes: Billetes | null;
  resumen: ResumenCaja | null;
  observaciones: string;
}

export const COLUMNAS_CAJA =
  "id, estado, abierta_en, abierta_por_nombre, fondo_inicial, cerrada_en, cerrada_por_nombre, efectivo_esperado, efectivo_contado, diferencia, fondo_siguiente, retiro, billetes, resumen, observaciones";

export function cajaDeFila(r: Record<string, unknown>): Caja {
  const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return {
    id: String(r.id),
    estado: r.estado as Caja["estado"],
    abierta_en: String(r.abierta_en),
    abierta_por_nombre: String(r.abierta_por_nombre ?? ""),
    fondo_inicial: Number(r.fondo_inicial ?? 0),
    cerrada_en: (r.cerrada_en as string) ?? null,
    cerrada_por_nombre: (r.cerrada_por_nombre as string) ?? null,
    efectivo_esperado: n(r.efectivo_esperado),
    efectivo_contado: n(r.efectivo_contado),
    diferencia: n(r.diferencia),
    fondo_siguiente: n(r.fondo_siguiente),
    retiro: n(r.retiro),
    billetes: (r.billetes as Billetes) ?? null,
    resumen: (r.resumen as ResumenCaja) ?? null,
    observaciones: String(r.observaciones ?? ""),
  };
}

export interface MovimientoManual {
  id: string;
  tipo: "ingreso" | "egreso";
  categoria: string;
  concepto: string;
  monto: number;
  creado_por_nombre: string;
  creado_en: string;
}

export interface Arqueo {
  id: string;
  tipo: "parcial" | "cierre";
  billetes: Billetes;
  contado: number;
  esperado: number;
  diferencia: number;
  observaciones: string;
  hecho_por_nombre: string;
  creado_en: string;
}

// Línea de la lista de movimientos de la caja (todo junto: ventas, cobros, taller, manuales…)
export interface LineaCaja {
  id: string;
  hora: string; // ISO
  origen: "venta" | "cobro" | "taller" | "devolucion" | "ingreso" | "egreso";
  detalle: string;
  forma: string; // efectivo, transferencia, tarjeta…
  importe: number; // con signo: + entra, − sale
  efectivo: boolean; // si mueve plata del cajón
  facturado?: boolean; // ventas: factura / NC (true) o comprobante sin factura (false)
}

export interface ResumenCaja {
  fondoInicial: number;
  ventasEfectivo: number;
  cobrosEfectivo: number;
  tallerEfectivo: number;
  devolucionesEfectivo: number;
  ingresos: number;
  egresos: number;
  esperado: number;
  porForma: Record<string, number>; // todo lo vendido/cobrado por forma de pago (incluye no efectivo)
  cantidadVentas: number;
  // Ventas del día (todas las formas de pago) separadas en facturado y sin factura
  ventasFacturado?: number;
  ventasSinFactura?: number;
  efectivoFacturado?: number;
  efectivoSinFactura?: number;
}

// ---------- Billetes ----------

export const DENOMINACIONES = [20000, 10000, 2000, 1000, 500, 200, 100] as const;
// Billetes: cantidad por denominación (los arqueos viejos pueden tener "monedas")
export type Billetes = Record<string, number>;

export function totalBilletes(b: Billetes): number {
  let t = 0;
  for (const d of DENOMINACIONES) t += (Number(b[String(d)]) || 0) * d;
  t += Number(b.monedas) || 0;
  return Math.round(t * 100) / 100;
}

// ---------- Formas de pago ----------

export const ETIQUETA_FORMA: Record<string, string> = {
  efectivo: "Efectivo",
  transferencia: "Transferencia",
  tarjeta: "Tarjeta",
  cheque: "Cheque",
  echeq: "eCheq",
  cta_cte: "Cuenta corriente",
};

function normalizarForma(f: string): string {
  const k = (f || "").toLowerCase().trim();
  if (k.startsWith("efect")) return "efectivo";
  if (k.startsWith("transf")) return "transferencia";
  if (k.startsWith("tarj")) return "tarjeta";
  if (k === "echeq" || k === "e-cheq") return "echeq";
  if (k.startsWith("cheq")) return "cheque";
  if (k.startsWith("cta") || k.startsWith("cuenta")) return "cta_cte";
  return k || "otro";
}

export const CATEGORIAS_INGRESO = ["Aporte / cambio", "Cobro varios", "Otro"];
export const CATEGORIAS_EGRESO = ["Gasto", "Pago a proveedor", "Retiro", "Sueldo / adelanto", "Otro"];

// ---------- Carga de una caja ----------

export async function cargarMovimientosCaja(
  supabase: SupabaseClient,
  caja: Pick<Caja, "id" | "abierta_en" | "cerrada_en">,
): Promise<{ lineas: LineaCaja[]; manuales: MovimientoManual[]; arqueos: Arqueo[] }> {
  const desde = caja.abierta_en;
  const hasta = caja.cerrada_en ?? new Date(Date.now() + 60_000).toISOString();

  const [ventas, cobros, taller, ajustes, manualesRes, arqueosRes] = await Promise.all([
    traerTodo<Record<string, unknown>>((a, b) =>
      supabase
        .from("ventas")
        .select("id, numero, doc_type, cliente_nombre, condicion_pago, total, creado_en")
        .gte("creado_en", desde)
        .lt("creado_en", hasta)
        .order("creado_en")
        .range(a, b),
    ),
    traerTodo<Record<string, unknown>>((a, b) =>
      supabase
        .from("cta_cte_pagos")
        .select("id, numero, monto, forma_pago, creado_en, clientes(razon_social)")
        .gte("creado_en", desde)
        .lt("creado_en", hasta)
        .order("creado_en")
        .range(a, b),
    ),
    supabase
      .from("reparaciones")
      .select("id, numero, cliente_nombre, condicion_pago, total, creado_en")
      .gte("creado_en", desde)
      .lt("creado_en", hasta),
    supabase.from("caja_ajustes").select("id, monto, motivo, creado_en").gte("creado_en", desde).lt("creado_en", hasta),
    supabase
      .from("caja_movimientos")
      .select("id, tipo, categoria, concepto, monto, creado_por_nombre, creado_en")
      .eq("caja_id", caja.id)
      .order("creado_en"),
    supabase
      .from("caja_arqueos")
      .select("id, tipo, billetes, contado, esperado, diferencia, observaciones, hecho_por_nombre, creado_en")
      .eq("caja_id", caja.id)
      .order("creado_en"),
  ]);

  const lineas: LineaCaja[] = [];
  for (const v of ventas) {
    const esNC = String(v.doc_type).startsWith("nc_");
    const forma = normalizarForma(String(v.condicion_pago));
    const total = Number(v.total) * (esNC ? -1 : 1);
    lineas.push({
      id: "v" + v.id,
      hora: String(v.creado_en),
      origen: "venta",
      detalle: `${v.numero} · ${v.cliente_nombre}`,
      forma,
      importe: total,
      efectivo: forma === "efectivo",
      facturado: /^(factura|nc)_/.test(String(v.doc_type)),
    });
  }
  for (const c of cobros) {
    const forma = normalizarForma(String(c.forma_pago));
    const cli = (c.clientes as { razon_social?: string } | null)?.razon_social ?? "";
    lineas.push({
      id: "c" + c.id,
      hora: String(c.creado_en),
      origen: "cobro",
      detalle: `Cobro cta. cte.${c.numero ? ` Recibo ${c.numero}` : ""} · ${cli}`,
      forma,
      importe: Number(c.monto),
      efectivo: forma === "efectivo",
    });
  }
  for (const r of (taller.data ?? []) as Record<string, unknown>[]) {
    const forma = normalizarForma(String(r.condicion_pago));
    lineas.push({
      id: "t" + r.id,
      hora: String(r.creado_en),
      origen: "taller",
      detalle: `Taller ${r.numero} · ${r.cliente_nombre}`,
      forma,
      importe: Number(r.total),
      efectivo: forma === "efectivo",
    });
  }
  for (const a of (ajustes.data ?? []) as Record<string, unknown>[]) {
    lineas.push({
      id: "a" + a.id,
      hora: String(a.creado_en),
      origen: "devolucion",
      detalle: String(a.motivo),
      forma: "efectivo",
      importe: Number(a.monto),
      efectivo: true,
    });
  }
  const manuales: MovimientoManual[] = ((manualesRes.data ?? []) as Record<string, unknown>[]).map((m) => ({
    id: String(m.id),
    tipo: m.tipo as MovimientoManual["tipo"],
    categoria: String(m.categoria),
    concepto: String(m.concepto),
    monto: Number(m.monto),
    creado_por_nombre: String(m.creado_por_nombre ?? ""),
    creado_en: String(m.creado_en),
  }));
  for (const m of manuales) {
    lineas.push({
      id: "m" + m.id,
      hora: m.creado_en,
      origen: m.tipo,
      detalle: `${m.categoria}${m.concepto ? ` — ${m.concepto}` : ""}${m.creado_por_nombre ? ` (${m.creado_por_nombre})` : ""}`,
      forma: "efectivo",
      importe: m.tipo === "ingreso" ? m.monto : -m.monto,
      efectivo: true,
    });
  }
  lineas.sort((x, y) => x.hora.localeCompare(y.hora));

  const arqueos: Arqueo[] = ((arqueosRes.data ?? []) as Record<string, unknown>[]).map((a) => ({
    id: String(a.id),
    tipo: a.tipo as Arqueo["tipo"],
    billetes: (a.billetes as Billetes) ?? {},
    contado: Number(a.contado),
    esperado: Number(a.esperado),
    diferencia: Number(a.diferencia),
    observaciones: String(a.observaciones ?? ""),
    hecho_por_nombre: String(a.hecho_por_nombre ?? ""),
    creado_en: String(a.creado_en),
  }));

  return { lineas, manuales, arqueos };
}

export function resumir(fondoInicial: number, lineas: LineaCaja[]): ResumenCaja {
  const r: ResumenCaja = {
    fondoInicial,
    ventasEfectivo: 0,
    cobrosEfectivo: 0,
    tallerEfectivo: 0,
    devolucionesEfectivo: 0,
    ingresos: 0,
    egresos: 0,
    esperado: 0,
    porForma: {},
    cantidadVentas: 0,
    ventasFacturado: 0,
    ventasSinFactura: 0,
    efectivoFacturado: 0,
    efectivoSinFactura: 0,
  };
  for (const l of lineas) {
    if (l.origen === "venta" || l.origen === "cobro" || l.origen === "taller") {
      r.porForma[l.forma] = (r.porForma[l.forma] ?? 0) + l.importe;
    }
    if (l.origen === "venta") {
      r.cantidadVentas++;
      if (l.facturado) {
        r.ventasFacturado! += l.importe;
        if (l.efectivo) r.efectivoFacturado! += l.importe;
      } else {
        r.ventasSinFactura! += l.importe;
        if (l.efectivo) r.efectivoSinFactura! += l.importe;
      }
    }
    if (!l.efectivo) continue;
    if (l.origen === "venta") r.ventasEfectivo += l.importe;
    else if (l.origen === "cobro") r.cobrosEfectivo += l.importe;
    else if (l.origen === "taller") r.tallerEfectivo += l.importe;
    else if (l.origen === "devolucion") r.devolucionesEfectivo += l.importe;
    else if (l.origen === "ingreso") r.ingresos += l.importe;
    else if (l.origen === "egreso") r.egresos += -l.importe;
  }
  const red = (n: number) => Math.round(n * 100) / 100;
  r.esperado = red(
    fondoInicial + r.ventasEfectivo + r.cobrosEfectivo + r.tallerEfectivo + r.devolucionesEfectivo + r.ingresos - r.egresos,
  );
  return r;
}
