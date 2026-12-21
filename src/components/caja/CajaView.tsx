"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { money } from "@/lib/format";
import { prefijoBorrador } from "@/lib/ventanas";
import { useGuardado } from "@/lib/borrador";
import {
  CATEGORIAS_EGRESO,
  CATEGORIAS_INGRESO,
  COLUMNAS_CAJA,
  ETIQUETA_FORMA,
  cajaDeFila,
  cargarMovimientosCaja,
  resumir,
  type Arqueo,
  type Caja,
  type LineaCaja,
} from "@/lib/caja";
import ArqueoModal, { type ResultadoArqueo } from "./ArqueoModal";
import CierreCajaPrint from "./CierreCajaPrint";

const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
const fechaLarga = (iso: string) =>
  new Date(iso).toLocaleDateString("es-AR", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
const fechaCorta = (iso: string) => new Date(iso).toLocaleDateString("es-AR");

const ORIGEN: Record<LineaCaja["origen"], { label: string; clase: string }> = {
  venta: { label: "Venta", clase: "bg-bg text-ink-soft" },
  cobro: { label: "Cobro", clase: "bg-copper-soft text-copper-dark" },
  taller: { label: "Taller", clase: "bg-bg text-ink-soft" },
  devolucion: { label: "Devolución", clase: "bg-warning-soft text-warning" },
  ingreso: { label: "Ingreso", clase: "bg-success-soft text-success" },
  egreso: { label: "Egreso", clase: "bg-danger-soft text-danger" },
};

function Dif({ valor }: { valor: number }) {
  if (Math.abs(valor) < 0.01) return <span className="font-semibold text-success">Justa</span>;
  return (
    <span className={`font-semibold ${valor > 0 ? "text-warning" : "text-danger"}`}>
      {valor > 0 ? "Sobran " : "Faltan "}
      {money(Math.abs(valor))}
    </span>
  );
}

export default function CajaView({
  esAdmin,
  nombreUsuario,
  inicialAbierta,
  fondoSugerido,
  inicialHistorial,
}: {
  esAdmin: boolean;
  nombreUsuario: string;
  inicialAbierta: Caja | null;
  fondoSugerido: number;
  inicialHistorial: Caja[];
}) {
  const supabase = useMemo(() => createClient(), []);
  const [pestaña, setPestaña] = useGuardado<"hoy" | "historial">("caja:pestaña", "hoy");
  const [caja, setCaja] = useState<Caja | null>(inicialAbierta);
  const [historial, setHistorial] = useState<Caja[]>(inicialHistorial);
  const [lineas, setLineas] = useState<LineaCaja[]>([]);
  const [arqueos, setArqueos] = useState<Arqueo[]>([]);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  // Abrir
  const [fondo, setFondo] = useState(fondoSugerido ? String(fondoSugerido) : "");
  // Ingreso / egreso manual
  const [mov, setMov] = useState<null | "ingreso" | "egreso">(null);
  const [movCat, setMovCat] = useState("");
  const [movConcepto, setMovConcepto] = useState("");
  const [movMonto, setMovMonto] = useState("");
  // Arqueo / cierre
  const [arqueo, setArqueo] = useState<null | "parcial" | "cierre">(null);
  // Filtro de la lista
  const [filtro, setFiltro] = useState<"todo" | "efectivo" | "manual">("todo");
  // Reporte de cierre para imprimir
  const [reporte, setReporte] = useState<null | { caja: Caja; lineas: LineaCaja[]; arqueos: Arqueo[] }>(null);

  const recargar = useCallback(async () => {
    if (!caja) return;
    setCargando(true);
    try {
      const r = await cargarMovimientosCaja(supabase, caja);
      setLineas(r.lineas);
      setArqueos(r.arqueos);
    } finally {
      setCargando(false);
    }
  }, [caja, supabase]);

  useEffect(() => {
    recargar();
  }, [recargar]);

  // Se actualiza sola cuando entra una venta, un cobro o un movimiento
  useEffect(() => {
    if (!caja) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const pedir = () => {
      clearTimeout(t);
      t = setTimeout(recargar, 600);
    };
    const canal = supabase
      .channel("caja-diaria")
      .on("postgres_changes", { event: "*", schema: "public", table: "ventas" }, pedir)
      .on("postgres_changes", { event: "*", schema: "public", table: "caja_movimientos" }, pedir)
      .on("postgres_changes", { event: "*", schema: "public", table: "caja_ajustes" }, pedir)
      .on("postgres_changes", { event: "*", schema: "public", table: "cajas" }, async () => {
        const { data } = await supabase.from("cajas").select(COLUMNAS_CAJA).eq("id", caja.id).maybeSingle();
        if (data && (data as { estado: string }).estado === "cerrada") setCaja(null);
      })
      .subscribe();
    const intervalo = setInterval(recargar, 60_000); // cobros de cta. cte. y taller no tienen aviso en vivo
    return () => {
      clearTimeout(t);
      clearInterval(intervalo);
      supabase.removeChannel(canal);
    };
  }, [caja, recargar, supabase]);

  const resumen = useMemo(() => resumir(caja?.fondo_inicial ?? 0, lineas), [caja, lineas]);

  const visibles = useMemo(() => {
    const l =
      filtro === "efectivo"
        ? lineas.filter((x) => x.efectivo)
        : filtro === "manual"
          ? lineas.filter((x) => x.origen === "ingreso" || x.origen === "egreso")
          : lineas;
    return [...l].reverse();
  }, [lineas, filtro]);

  // ---------- Acciones ----------

  async function abrirCaja() {
    setError("");
    setGuardando(true);
    try {
      const { data, error: e } = await supabase
        .from("cajas")
        .insert({ fondo_inicial: Number(String(fondo).replace(",", ".")) || 0, abierta_por_nombre: nombreUsuario })
        .select(COLUMNAS_CAJA)
        .single();
      if (e) {
        if (e.code === "23505") {
          const { data: ya } = await supabase.from("cajas").select(COLUMNAS_CAJA).eq("estado", "abierta").maybeSingle();
          if (ya) return setCaja(cajaDeFila(ya as Record<string, unknown>));
        }
        throw e;
      }
      setCaja(cajaDeFila(data as Record<string, unknown>));
    } catch (e) {
      setError(mensaje(e));
    } finally {
      setGuardando(false);
    }
  }

  async function guardarMovimiento() {
    if (!caja || !mov) return;
    const monto = Number(String(movMonto).replace(",", "."));
    if (!(monto > 0)) return setError("Poné un monto mayor a cero.");
    setError("");
    setGuardando(true);
    try {
      const { error: e } = await supabase.from("caja_movimientos").insert({
        caja_id: caja.id,
        tipo: mov,
        categoria: movCat || "Otro",
        concepto: movConcepto.trim(),
        monto,
        creado_por_nombre: nombreUsuario,
      });
      if (e) throw e;
      setMov(null);
      setMovCat("");
      setMovConcepto("");
      setMovMonto("");
      await recargar();
    } catch (e) {
      setError(mensaje(e));
    } finally {
      setGuardando(false);
    }
  }

  async function borrarMovimiento(lineaId: string) {
    if (!confirm("¿Borrar este movimiento de caja?")) return;
    const { error: e } = await supabase.from("caja_movimientos").delete().eq("id", lineaId.slice(1));
    if (e) setError(mensaje(e));
    await recargar();
  }

  async function guardarArqueo(r: ResultadoArqueo) {
    if (!caja || !arqueo) return;
    setError("");
    setGuardando(true);
    try {
      // Se vuelve a calcular con lo último, por si entró una venta mientras se contaba
      const ult = await cargarMovimientosCaja(supabase, caja);
      const res = resumir(caja.fondo_inicial, ult.lineas);
      const diferencia = Math.round((r.contado - res.esperado) * 100) / 100;
      const { error: e1 } = await supabase.from("caja_arqueos").insert({
        caja_id: caja.id,
        tipo: arqueo,
        billetes: r.billetes,
        contado: r.contado,
        esperado: res.esperado,
        diferencia,
        observaciones: r.observaciones,
        hecho_por_nombre: nombreUsuario,
      });
      if (e1) throw e1;

      if (arqueo === "cierre") {
        const fondoSig = Math.min(r.fondoSiguiente ?? 0, r.contado);
        const cambios = {
          estado: "cerrada",
          cerrada_en: new Date().toISOString(),
          cerrada_por_nombre: nombreUsuario,
          efectivo_esperado: res.esperado,
          efectivo_contado: r.contado,
          diferencia,
          fondo_siguiente: fondoSig,
          retiro: Math.round((r.contado - fondoSig) * 100) / 100,
          billetes: r.billetes,
          resumen: res,
          observaciones: r.observaciones,
        };
        const { data, error: e2 } = await supabase.from("cajas").update(cambios).eq("id", caja.id).select(COLUMNAS_CAJA).single();
        if (e2) throw e2;
        const cerrada = cajaDeFila(data as Record<string, unknown>);
        const final = await cargarMovimientosCaja(supabase, cerrada);
        localStorage.removeItem(`${prefijoBorrador()}caja-arqueo:${caja.id}:billetes`);
        localStorage.removeItem(`${prefijoBorrador()}caja-arqueo:${caja.id}:obs`);
        localStorage.removeItem(`${prefijoBorrador()}caja-arqueo:${caja.id}:fondo`);
        setArqueo(null);
        setCaja(null);
        setFondo(String(fondoSig || ""));
        setLineas([]);
        setArqueos([]);
        setHistorial((h) => [cerrada, ...h]);
        setReporte({ caja: cerrada, lineas: final.lineas, arqueos: final.arqueos });
      } else {
        localStorage.removeItem(`${prefijoBorrador()}caja-arqueo:${caja.id}:billetes`);
        localStorage.removeItem(`${prefijoBorrador()}caja-arqueo:${caja.id}:obs`);
        setArqueo(null);
        setArqueos(ult.arqueos.concat());
        await recargar();
      }
    } catch (e) {
      setError(mensaje(e));
    } finally {
      setGuardando(false);
    }
  }

  async function verCajaCerrada(c: Caja) {
    setCargando(true);
    try {
      const r = await cargarMovimientosCaja(supabase, c);
      setReporte({ caja: c, lineas: r.lineas, arqueos: r.arqueos });
    } finally {
      setCargando(false);
    }
  }

  // ---------- Render ----------

  const pestañas = esAdmin && (
    <div className="mb-4 flex gap-1.5">
      {(
        [
          ["hoy", "Caja del día"],
          ["historial", "Cajas anteriores"],
        ] as const
      ).map(([k, t]) => (
        <button
          key={k}
          onClick={() => setPestaña(k)}
          className={`min-h-[40px] rounded-full px-4 text-sm font-semibold ${pestaña === k ? "bg-ink text-white" : "border border-border bg-surface text-ink-soft hover:bg-bg"}`}
        >
          {t}
        </button>
      ))}
    </div>
  );

  const reporteModal = reporte && (
    <CierreCajaPrint caja={reporte.caja} lineas={reporte.lineas} arqueos={reporte.arqueos} onClose={() => setReporte(null)} />
  );

  if (esAdmin && pestaña === "historial") {
    return (
      <div>
        {pestañas}
        <HistorialCajas cajas={historial} onVer={verCajaCerrada} cargando={cargando} />
        {reporteModal}
      </div>
    );
  }

  if (!caja) {
    return (
      <div>
        {pestañas}
        <div className="mx-auto mt-4 max-w-md rounded-[var(--radius-app)] border border-border bg-surface p-6 text-center">
          <p className="text-3xl">🔒</p>
          <h2 className="titulo-display mt-2 text-xl font-semibold text-ink">La caja está cerrada</h2>
          <p className="mt-1 text-sm text-ink-soft">
            Para empezar el día, contá la plata con la que arranca el cajón y abrí la caja.
          </p>
          <label className="mt-5 flex flex-col gap-1 text-left">
            <span className="text-xs font-semibold text-ink-soft">Fondo inicial (cambio en el cajón)</span>
            <input
              type="number"
              inputMode="decimal"
              value={fondo}
              onChange={(e) => setFondo(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && abrirCaja()}
              placeholder="$ 0"
              autoFocus
              className="h-12 rounded-xl border border-border bg-surface px-3 text-center font-mono text-xl"
            />
            {fondoSugerido > 0 && (
              <span className="text-xs text-ink-faint">En el último cierre quedaron {money(fondoSugerido)} para hoy.</span>
            )}
          </label>
          {error && <p className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-xs font-medium text-danger">{error}</p>}
          <button
            onClick={abrirCaja}
            disabled={guardando}
            className="mt-4 min-h-[50px] w-full rounded-full bg-ink text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
          >
            {guardando ? "Abriendo…" : "Abrir caja"}
          </button>
        </div>
        {reporteModal}
      </div>
    );
  }

  const tarjetas: { label: string; valor: number; signo?: string }[] = [
    { label: "Fondo inicial", valor: resumen.fondoInicial },
    { label: "Ventas en efectivo", valor: resumen.ventasEfectivo },
    { label: "Cobros cta. cte. en efectivo", valor: resumen.cobrosEfectivo },
    ...(resumen.tallerEfectivo ? [{ label: "Taller en efectivo", valor: resumen.tallerEfectivo }] : []),
    ...(resumen.devolucionesEfectivo ? [{ label: "Devoluciones", valor: resumen.devolucionesEfectivo }] : []),
    { label: "Ingresos", valor: resumen.ingresos, signo: "+" },
    { label: "Egresos / retiros", valor: resumen.egresos, signo: "−" },
  ];
  const ultimoArqueo = arqueos[arqueos.length - 1];

  return (
    <div>
      {pestañas}

      {/* Encabezado */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-success" />
            <h2 className="titulo-display text-lg font-semibold text-ink">Caja abierta</h2>
          </div>
          <p className="text-xs text-ink-faint">
            Desde el {fechaLarga(caja.abierta_en)} a las {hora(caja.abierta_en)}
            {caja.abierta_por_nombre ? ` · la abrió ${caja.abierta_por_nombre}` : ""}
            {cargando ? " · actualizando…" : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => {
              setMov("ingreso");
              setMovCat(CATEGORIAS_INGRESO[0]);
              setError("");
            }}
            className="min-h-[44px] rounded-full border border-border bg-surface px-4 text-sm font-semibold text-success hover:bg-bg"
          >
            + Ingreso
          </button>
          <button
            onClick={() => {
              setMov("egreso");
              setMovCat(CATEGORIAS_EGRESO[0]);
              setError("");
            }}
            className="min-h-[44px] rounded-full border border-border bg-surface px-4 text-sm font-semibold text-danger hover:bg-bg"
          >
            − Egreso / retiro
          </button>
          <button
            onClick={() => {
              setArqueo("parcial");
              setError("");
            }}
            className="min-h-[44px] rounded-full border border-border bg-surface px-4 text-sm font-semibold text-ink hover:bg-bg"
          >
            Arqueo
          </button>
          <button
            onClick={() => {
              setArqueo("cierre");
              setError("");
            }}
            className="min-h-[44px] rounded-full bg-ink px-5 text-sm font-semibold text-white hover:opacity-90"
          >
            Cerrar caja
          </button>
        </div>
      </div>

      {error && !mov && !arqueo && (
        <p className="mb-3 rounded-lg bg-danger-soft px-3 py-2 text-sm font-medium text-danger">{error}</p>
      )}

      {/* Efectivo */}
      <div className="mb-4 grid gap-3 lg:grid-cols-[1fr_300px]">
        <div className="rounded-[var(--radius-app)] border border-border bg-surface p-4">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">Efectivo del cajón</p>
          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 sm:grid-cols-3">
            {tarjetas.map((t) => (
              <div key={t.label}>
                <p className="text-xs text-ink-soft">{t.label}</p>
                <p className="font-mono text-base font-semibold text-ink">
                  {t.signo && t.valor ? `${t.signo} ` : ""}
                  {money(t.valor)}
                </p>
              </div>
            ))}
          </div>
        </div>
        <div className="flex flex-col justify-center rounded-[var(--radius-app)] border border-copper/40 bg-copper-soft p-4">
          {esAdmin ? (
            <>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-copper-dark">Debería haber en el cajón</p>
              <p className="mt-1 font-mono text-3xl font-bold text-copper-dark">{money(resumen.esperado)}</p>
            </>
          ) : (
            <>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-copper-dark">Arqueo</p>
              <p className="mt-1 text-sm text-copper-dark">
                Contá la plata con “Arqueo”: el sistema la compara con lo que tendría que haber.
              </p>
            </>
          )}
          {ultimoArqueo && (
            <p className="mt-2 text-xs text-copper-dark">
              Último arqueo {hora(ultimoArqueo.creado_en)}: {money(ultimoArqueo.contado)} ·{" "}
              <Dif valor={ultimoArqueo.diferencia} />
            </p>
          )}
        </div>
      </div>

      {/* Facturado / sin factura */}
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {[
          { t: "Facturado", v: resumen.ventasFacturado ?? 0, e: resumen.efectivoFacturado ?? 0, c: "" },
          { t: "Sin factura (contado y remitos)", v: resumen.ventasSinFactura ?? 0, e: resumen.efectivoSinFactura ?? 0, c: "" },
          {
            t: "Total vendido",
            v: (resumen.ventasFacturado ?? 0) + (resumen.ventasSinFactura ?? 0),
            e: (resumen.efectivoFacturado ?? 0) + (resumen.efectivoSinFactura ?? 0),
            c: "border-ink/30",
          },
        ].map((x) => (
          <div key={x.t} className={`rounded-[var(--radius-app)] border border-border bg-surface p-4 ${x.c}`}>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-faint">{x.t}</p>
            <p className="mt-1 font-mono text-xl font-bold text-ink">{money(x.v)}</p>
            <p className="text-xs text-ink-soft">en efectivo {money(x.e)}</p>
          </div>
        ))}
      </div>

      {/* Por forma de pago */}
      <div className="mb-4 rounded-[var(--radius-app)] border border-border bg-surface p-4">
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">
          Vendido y cobrado por forma de pago · {resumen.cantidadVentas} comprobante{resumen.cantidadVentas === 1 ? "" : "s"}
        </p>
        <div className="flex flex-wrap gap-x-8 gap-y-2">
          {Object.keys(resumen.porForma).length === 0 && (
            <p className="text-sm text-ink-faint">Todavía no hay ventas ni cobros.</p>
          )}
          {Object.entries(resumen.porForma)
            .sort((a, b) => b[1] - a[1])
            .map(([f, v]) => (
              <div key={f}>
                <p className="text-xs text-ink-soft">{ETIQUETA_FORMA[f] ?? f}</p>
                <p className="font-mono text-base font-semibold text-ink">{money(v)}</p>
              </div>
            ))}
          {Object.keys(resumen.porForma).length > 0 && (
            <div className="border-l border-border pl-8">
              <p className="text-xs font-semibold text-ink-soft">Total</p>
              <p className="font-mono text-base font-bold text-ink">
                {money(Object.values(resumen.porForma).reduce((s, v) => s + v, 0))}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Movimientos */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-ink">Movimientos</p>
        <div className="flex gap-1">
          {(
            [
              ["todo", "Todo"],
              ["efectivo", "Solo efectivo"],
              ["manual", "Ingresos y egresos"],
            ] as const
          ).map(([k, t]) => (
            <button
              key={k}
              onClick={() => setFiltro(k)}
              className={`min-h-[34px] rounded-full px-3 text-xs font-semibold ${filtro === k ? "bg-ink text-white" : "text-ink-soft hover:bg-bg"}`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>
      <div className="overflow-hidden rounded-[var(--radius-app)] border border-border bg-surface">
        {visibles.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-ink-faint">Sin movimientos todavía.</p>
        ) : (
          <ul className="divide-y divide-border">
            {visibles.map((l) => (
              <li key={l.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                <span className="w-12 shrink-0 font-mono text-xs text-ink-faint">{hora(l.hora)}</span>
                <span
                  className={`hidden w-[88px] shrink-0 rounded-full px-2 py-0.5 text-center text-[11px] font-semibold sm:inline-block ${ORIGEN[l.origen].clase}`}
                >
                  {ORIGEN[l.origen].label}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-ink">{l.detalle}</span>
                  <span className="text-xs text-ink-faint">
                    <span className="sm:hidden">{ORIGEN[l.origen].label} · </span>
                    {ETIQUETA_FORMA[l.forma] ?? l.forma}
                  </span>
                </span>
                <span
                  className={`shrink-0 font-mono font-semibold ${l.importe < 0 ? "text-danger" : "text-ink"} ${l.efectivo ? "" : "opacity-60"}`}
                >
                  {l.importe < 0 ? "− " : ""}
                  {money(Math.abs(l.importe))}
                </span>
                {esAdmin && l.id.startsWith("m") && (
                  <button
                    onClick={() => borrarMovimiento(l.id)}
                    aria-label="Borrar movimiento"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-faint hover:bg-danger-soft hover:text-danger"
                  >
                    ✕
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Arqueos del día */}
      {arqueos.length > 0 && (
        <>
          <p className="mb-2 mt-5 text-sm font-semibold text-ink">Arqueos de esta caja</p>
          <div className="overflow-hidden rounded-[var(--radius-app)] border border-border bg-surface">
            <ul className="divide-y divide-border">
              {[...arqueos].reverse().map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2.5 text-sm">
                  <span className="font-mono text-xs text-ink-faint">{hora(a.creado_en)}</span>
                  <span className="text-ink">Contado {money(a.contado)}</span>
                  {esAdmin && <span className="text-ink-soft">esperado {money(a.esperado)}</span>}
                  <Dif valor={a.diferencia} />
                  <span className="text-xs text-ink-faint">{a.hecho_por_nombre}</span>
                  {a.observaciones && <span className="w-full text-xs text-ink-soft">“{a.observaciones}”</span>}
                </li>
              ))}
            </ul>
          </div>
        </>
      )}

      {/* Modal ingreso / egreso */}
      {mov && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/45 p-2 sm:items-center"
          role="dialog"
          aria-modal="true"
          onKeyDown={(e) => e.key === "Escape" && setMov(null)}
        >
          <div className="w-full max-w-md rounded-[22px] bg-surface p-5 shadow-[0_18px_50px_rgba(22,22,15,0.35)]">
            <h2 className={`titulo-display text-lg font-semibold ${mov === "ingreso" ? "text-success" : "text-danger"}`}>
              {mov === "ingreso" ? "Ingreso de efectivo" : "Egreso / retiro de efectivo"}
            </h2>
            <p className="mb-3 text-xs text-ink-faint">
              {mov === "ingreso"
                ? "Plata que entra al cajón y no es una venta (cambio, aporte, etc.)."
                : "Plata que sale del cajón: gastos, pagos a proveedores, retiros."}
            </p>
            <div className="mb-3 flex flex-wrap gap-1.5">
              {(mov === "ingreso" ? CATEGORIAS_INGRESO : CATEGORIAS_EGRESO).map((c) => (
                <button
                  key={c}
                  onClick={() => setMovCat(c)}
                  className={`min-h-[36px] rounded-full px-3 text-xs font-semibold ${movCat === c ? "bg-ink text-white" : "border border-border text-ink-soft hover:bg-bg"}`}
                >
                  {c}
                </button>
              ))}
            </div>
            <label className="mb-2 flex flex-col gap-1">
              <span className="text-xs font-semibold text-ink-soft">Monto</span>
              <input
                type="number"
                inputMode="decimal"
                autoFocus
                value={movMonto}
                onChange={(e) => setMovMonto(e.target.value)}
                placeholder="$ 0"
                className="h-12 rounded-xl border border-border bg-surface px-3 font-mono text-xl"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-ink-soft">Detalle</span>
              <input
                value={movConcepto}
                onChange={(e) => setMovConcepto(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && guardarMovimiento()}
                placeholder={mov === "ingreso" ? "Ej: cambio traído del banco" : "Ej: nafta, flete, pago a Bosch…"}
                className="h-11 rounded-xl border border-border bg-surface px-3 text-sm"
              />
            </label>
            {error && <p className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-xs font-medium text-danger">{error}</p>}
            <div className="mt-4 flex gap-2">
              <button
                onClick={() => setMov(null)}
                className="min-h-[48px] flex-1 rounded-full border border-border text-sm font-medium text-ink-soft hover:bg-bg"
              >
                Cancelar
              </button>
              <button
                onClick={guardarMovimiento}
                disabled={guardando}
                className={`min-h-[48px] flex-[1.4] rounded-full text-sm font-semibold text-white disabled:opacity-60 ${mov === "ingreso" ? "bg-success" : "bg-danger"}`}
              >
                {guardando ? "Guardando…" : mov === "ingreso" ? "Registrar ingreso" : "Registrar egreso"}
              </button>
            </div>
          </div>
        </div>
      )}

      {arqueo && (
        <ArqueoModal
          cajaId={caja.id}
          tipo={arqueo}
          esperado={resumen.esperado}
          fondoInicial={caja.fondo_inicial}
          verEsperado={esAdmin}
          guardando={guardando}
          error={error}
          onCancelar={() => {
            setArqueo(null);
            setError("");
          }}
          onGuardar={guardarArqueo}
        />
      )}
      {reporteModal}
    </div>
  );
}

function HistorialCajas({ cajas, onVer, cargando }: { cajas: Caja[]; onVer: (c: Caja) => void; cargando: boolean }) {
  const [mes, setMes] = useState("");
  const meses = useMemo(() => [...new Set(cajas.map((c) => c.abierta_en.slice(0, 7)))], [cajas]);
  const lista = mes ? cajas.filter((c) => c.abierta_en.startsWith(mes)) : cajas;
  const sumaDif = lista.reduce((s, c) => s + (c.diferencia ?? 0), 0);

  if (cajas.length === 0)
    return (
      <p className="rounded-[var(--radius-app)] border border-border bg-surface px-4 py-10 text-center text-sm text-ink-faint">
        Todavía no hay cajas cerradas.
      </p>
    );

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <select
          value={mes}
          onChange={(e) => setMes(e.target.value)}
          className="h-10 rounded-full border border-border bg-surface px-3 text-sm"
        >
          <option value="">Todas</option>
          {meses.map((m) => (
            <option key={m} value={m}>
              {new Date(m + "-15").toLocaleDateString("es-AR", { month: "long", year: "numeric" })}
            </option>
          ))}
        </select>
        <span className="text-sm text-ink-soft">
          {lista.length} caja{lista.length === 1 ? "" : "s"} · diferencias acumuladas: <Dif valor={sumaDif} />
        </span>
        {cargando && <span className="text-xs text-ink-faint">Cargando…</span>}
      </div>
      <div className="overflow-x-auto rounded-[var(--radius-app)] border border-border bg-surface">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-[10.5px] font-bold uppercase tracking-wide text-ink-faint">
              <th className="px-3 py-2">Fecha</th>
              <th className="px-3 py-2">Horario</th>
              <th className="px-3 py-2 text-right">Esperado</th>
              <th className="px-3 py-2 text-right">Contado</th>
              <th className="px-3 py-2">Diferencia</th>
              <th className="hidden px-3 py-2 text-right sm:table-cell">Retiro</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {lista.map((c) => (
              <tr key={c.id} className="border-b border-border last:border-none">
                <td className="px-3 py-2.5 font-medium text-ink">{fechaCorta(c.abierta_en)}</td>
                <td className="px-3 py-2.5 text-xs text-ink-soft">
                  {hora(c.abierta_en)}–{c.cerrada_en ? hora(c.cerrada_en) : ""}
                  {c.cerrada_por_nombre ? ` · ${c.cerrada_por_nombre}` : ""}
                </td>
                <td className="px-3 py-2.5 text-right font-mono">{money(c.efectivo_esperado ?? 0)}</td>
                <td className="px-3 py-2.5 text-right font-mono">{money(c.efectivo_contado ?? 0)}</td>
                <td className="px-3 py-2.5 text-xs">
                  <Dif valor={c.diferencia ?? 0} />
                </td>
                <td className="hidden px-3 py-2.5 text-right font-mono sm:table-cell">{money(c.retiro ?? 0)}</td>
                <td className="px-3 py-2.5 text-right">
                  <button
                    onClick={() => onVer(c)}
                    className="min-h-[34px] rounded-full border border-border px-3 text-xs font-semibold text-ink-soft hover:bg-bg"
                  >
                    Ver
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function mensaje(e: unknown): string {
  const m = (e as { message?: string })?.message ?? String(e);
  if (/relation .*cajas|caja_movimientos|caja_arqueos.*does not exist|schema cache/i.test(m))
    return "Falta crear las tablas de caja en la base de datos (migración 0020).";
  if (/row-level security/i.test(m)) return "No tenés permiso para hacer esto.";
  return m;
}
