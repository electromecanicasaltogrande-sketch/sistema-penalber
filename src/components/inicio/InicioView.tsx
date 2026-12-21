"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { money } from "@/lib/format";
import { prefijoBorrador } from "@/lib/ventanas";
import { buscarArticuloExacto, buscarArticulosAvanzado, buscarArticulosParecidos } from "@/lib/articulos/search";
import type { Articulo } from "@/lib/articulos/types";
import { clienteFromRow, type Cliente, type ClienteRow } from "@/lib/clientes/types";
import { CONDICIONES_IVA } from "@/lib/clientes/documento";
import { docSugerido, type CartItem, type CondicionPago } from "@/lib/ventas/types";

// Página "todo en uno": un buscador para artículos y clientes, con acciones directas
// (agregar a la venta o al presupuesto, cobrar, vender), lo que está en curso y accesos rápidos.

const leer = <T,>(clave: string, def: T): T => {
  try {
    const g = localStorage.getItem(prefijoBorrador() + clave);
    return g ? (JSON.parse(g) as T) : def;
  } catch {
    return def;
  }
};
const guardar = (clave: string, v: unknown) => localStorage.setItem(prefijoBorrador() + clave, JSON.stringify(v));

function agregarAlCarrito(pantalla: "ventas" | "presupuestos", a: Articulo, precio: number): number {
  const cart = leer<CartItem[]>(`${pantalla}:cart`, []);
  const i = cart.findIndex((c) => c.codigo === a.codigo);
  if (i >= 0) cart[i] = { ...cart[i], cantidad: cart[i].cantidad + 1 };
  else
    cart.push({
      codigo: a.codigo,
      descripcion: a.descripcion,
      marca: a.marca,
      precio,
      cantidad: 1,
      iva: a.iva,
      ...(pantalla === "ventas" ? { stockDisponible: a.stock } : {}),
    });
  guardar(`${pantalla}:cart`, cart);
  return cart.reduce((s, c) => s + c.cantidad, 0);
}

const ACCESOS = [
  { href: "/ventas", t: "Nueva venta", d: "Contado, factura o remito", e: "🧾" },
  { href: "/presupuestos", t: "Presupuesto", d: "Cotizar a un cliente", e: "📝" },
  { href: "/clientes", t: "Cuentas corrientes", d: "Saldos y cobros", e: "👥" },
  { href: "/caja", t: "Caja", d: "Arqueo y cierre", e: "💵" },
  { href: "/devoluciones", t: "Devolución", d: "Cambio o devolución", e: "↩️" },
  { href: "/reparaciones", t: "Taller", d: "Reparaciones", e: "🔧" },
  { href: "/articulos", t: "Artículos y stock", d: "Precios y existencias", e: "📦" },
  { href: "/historial", t: "Historial", d: "Comprobantes emitidos", e: "🗂️" },
];

export default function InicioView() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const inputRef = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [arts, setArts] = useState<Articulo[]>([]);
  const [parecidos, setParecidos] = useState(false);
  const [clis, setClis] = useState<Cliente[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; href: string } | null>(null);
  const [enCurso, setEnCurso] = useState<{ venta: CartItem[]; presupuesto: CartItem[] }>({ venta: [], presupuesto: [] });
  const [hoy, setHoy] = useState<{ cantidad: number; total: number; caja: "abierta" | "cerrada" | null }>({
    cantidad: 0,
    total: 0,
    caja: null,
  });

  const refrescarEnCurso = () =>
    setEnCurso({ venta: leer<CartItem[]>("ventas:cart", []), presupuesto: leer<CartItem[]>("presupuestos:cart", []) });

  useEffect(() => {
    refrescarEnCurso();
    const desde = new Date();
    desde.setHours(0, 0, 0, 0);
    Promise.all([
      supabase.from("ventas").select("doc_type, total").gte("creado_en", desde.toISOString()).limit(1000),
      supabase.from("cajas").select("id").eq("estado", "abierta").maybeSingle(),
    ]).then(([v, c]) => {
      const filas = (v.data ?? []) as { doc_type: string; total: number }[];
      setHoy({
        cantidad: filas.length,
        total: filas.reduce((s, f) => s + (f.doc_type.startsWith("nc_") ? -1 : 1) * Number(f.total), 0),
        caja: c.error ? null : c.data ? "abierta" : "cerrada",
      });
    });
  }, [supabase]);

  // Si lo que estaba en curso se pasó a una ventana, acá deja de figurar
  useEffect(() => {
    window.addEventListener("borrador-descartar", refrescarEnCurso);
    return () => window.removeEventListener("borrador-descartar", refrescarEnCurso);
  }, []);

  useEffect(() => {
    const texto = q.trim();
    if (texto.length < 2) {
      setArts([]);
      setClis([]);
      setParecidos(false);
      return;
    }
    let cancelado = false;
    setBuscando(true);
    const t = setTimeout(async () => {
      const patron = `%${texto.replace(/[%_,()]/g, " ")}%`;
      const [exacto, porTexto, porCodigo, clientes] = await Promise.all([
        buscarArticuloExacto(supabase, texto),
        buscarArticulosAvanzado(supabase, { descripcion: texto }, 12),
        /\d/.test(texto) ? buscarArticulosAvanzado(supabase, { codigo: texto }, 6) : Promise.resolve([] as Articulo[]),
        supabase
          .from("clientes")
          .select(
            "id, razon_social, cuit, telefono, direccion, localidad, es_consumidor_final, tipo_comprobante_default, condicion_iva, codigo",
          )
          .or(`razon_social.ilike.${patron},cuit.ilike.${patron}`)
          .order("razon_social")
          .limit(6),
      ]);
      if (cancelado) return;
      const vistos = new Set<string>();
      let lista = [...(exacto ? [exacto] : []), ...porCodigo, ...porTexto].filter((a) => !vistos.has(a.id) && vistos.add(a.id));
      let fueParecido = false;
      if (lista.length === 0 && texto.length >= 3) {
        lista = await buscarArticulosParecidos(supabase, texto, 12);
        fueParecido = lista.length > 0;
      }
      if (cancelado) return;
      setArts(lista.slice(0, 14));
      setParecidos(fueParecido);
      setClis(((clientes.data ?? []) as ClienteRow[]).map(clienteFromRow));
      setBuscando(false);
    }, 250);
    return () => {
      cancelado = true;
      clearTimeout(t);
    };
  }, [q, supabase]);

  function aVenta(a: Articulo) {
    const n = agregarAlCarrito("ventas", a, a.precioMinorista);
    refrescarEnCurso();
    setAviso({ texto: `“${a.descripcion}” agregado a la venta (${n} artículo${n === 1 ? "" : "s"})`, href: "/ventas" });
  }
  function aPresupuesto(a: Articulo) {
    const lista = leer<"minorista" | "mayorista">("presupuestos:lista", "minorista");
    const n = agregarAlCarrito("presupuestos", a, lista === "mayorista" ? a.precioMayorista : a.precioMinorista);
    refrescarEnCurso();
    setAviso({ texto: `“${a.descripcion}” agregado al presupuesto (${n} artículo${n === 1 ? "" : "s"})`, href: "/presupuestos" });
  }
  function verCuenta(c: Cliente) {
    guardar("clientes:elegido", c.id);
    router.push("/clientes");
  }
  function venderA(c: Cliente) {
    guardar("ventas:cliente", c);
    guardar("ventas:datosManuales", null);
    // Mismas reglas que al elegir el cliente dentro de Ventas
    const docActual = leer<string>("ventas:docType", "factura_b");
    if (!docActual.startsWith("nc_")) {
      let pago = leer<CondicionPago>("ventas:pago", "efectivo");
      if (c.esConsumidorFinal) {
        guardar("ventas:empresa", 0);
        if (pago === "cta_cte") {
          pago = "efectivo";
          guardar("ventas:pago", pago);
        }
      }
      const llevaA = !!CONDICIONES_IVA.find((x) => x.id === c.condicionIva)?.facturaA;
      guardar("ventas:docType", docSugerido(pago, c.esConsumidorFinal ? null : c.tipoComprobanteDefault, llevaA));
    }
    router.push("/ventas");
  }

  const totalCarrito = (c: CartItem[]) => c.reduce((s, i) => s + i.precio * i.cantidad, 0);
  const hayResultados = arts.length > 0 || clis.length > 0;

  return (
    <div className="mx-auto max-w-6xl">
      {/* Buscador */}
      <div className="relative">
        <svg
          className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-faint"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          ref={inputRef}
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setQ("")}
          placeholder="Buscá un artículo (código, descripción, marca, rubro) o un cliente…"
          className="h-14 w-full rounded-2xl border border-border bg-surface pl-12 pr-12 text-base shadow-sm outline-none focus:border-ink/40"
        />
        {q && (
          <button
            onClick={() => {
              setQ("");
              inputRef.current?.focus();
            }}
            aria-label="Borrar búsqueda"
            className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-ink-faint hover:bg-bg"
          >
            ✕
          </button>
        )}
      </div>

      {aviso && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-success-soft px-4 py-2.5 text-sm text-success">
          <span>{aviso.texto}</span>
          <span className="flex gap-2">
            <Link href={aviso.href} className="rounded-full bg-success px-3 py-1.5 text-xs font-semibold text-white">
              Ir a terminarlo →
            </Link>
            <button onClick={() => setAviso(null)} className="rounded-full px-2 py-1.5 text-xs font-semibold">
              Seguir buscando
            </button>
          </span>
        </div>
      )}

      {/* Resultados */}
      {q.trim().length >= 2 && (
        <div className="mt-3 grid gap-3 lg:grid-cols-[1fr_320px]">
          <div className="overflow-hidden rounded-[var(--radius-app)] border border-border bg-surface">
            <p className="border-b border-border px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">
              Artículos {buscando && "· buscando…"}
            </p>
            {parecidos && (
              <p className="border-b border-border bg-warning-soft px-4 py-1.5 text-xs font-medium text-warning">
                No encontré “{q.trim()}” tal cual. ¿Quisiste decir alguno de estos?
              </p>
            )}
            {arts.length === 0 && !buscando && <p className="px-4 py-6 text-center text-sm text-ink-faint">Sin artículos.</p>}
            <ul className="divide-y divide-border">
              {arts.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">{a.descripcion}</p>
                    <p className="font-mono text-xs text-ink-faint">
                      {a.codigo} · {a.marca || "—"}
                      {a.rubro ? ` · ${a.rubro}` : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-sm font-semibold text-ink">{money(a.precioMinorista)}</p>
                    <p
                      className={`text-xs ${a.stock <= 0 ? "text-danger" : a.stock <= a.stockMinimo ? "text-warning" : "text-ink-faint"}`}
                    >
                      {a.stock <= 0 ? "Sin stock" : `${a.stock} en stock`} · may. {money(a.precioMayorista)}
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => aVenta(a)}
                      className="min-h-[38px] rounded-full bg-ink px-3 text-xs font-semibold text-white hover:opacity-90"
                    >
                      + Venta
                    </button>
                    <button
                      onClick={() => aPresupuesto(a)}
                      className="min-h-[38px] rounded-full border border-border px-3 text-xs font-semibold text-ink-soft hover:bg-bg"
                    >
                      + Presupuesto
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="h-fit overflow-hidden rounded-[var(--radius-app)] border border-border bg-surface">
            <p className="border-b border-border px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">
              Clientes
            </p>
            {clis.length === 0 && !buscando && <p className="px-4 py-6 text-center text-sm text-ink-faint">Sin clientes.</p>}
            <ul className="divide-y divide-border">
              {clis.map((c) => (
                <li key={c.id} className="px-4 py-2.5">
                  <p className="truncate text-sm font-medium text-ink">{c.razonSocial}</p>
                  <p className="text-xs text-ink-faint">
                    {c.codigo ? `N° ${c.codigo} · ` : ""}
                    {c.cuit || "sin CUIT"}
                    {c.direccion || c.localidad ? ` · ${[c.direccion, c.localidad].filter(Boolean).join(", ")}` : ""}
                  </p>
                  <div className="mt-1.5 flex gap-1.5">
                    <button
                      onClick={() => verCuenta(c)}
                      className="min-h-[34px] rounded-full border border-border px-3 text-xs font-semibold text-ink-soft hover:bg-bg"
                    >
                      Cuenta / cobrar
                    </button>
                    <button
                      onClick={() => venderA(c)}
                      className="min-h-[34px] rounded-full border border-border px-3 text-xs font-semibold text-ink-soft hover:bg-bg"
                    >
                      Venderle
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* En curso + hoy */}
      {!hayResultados && (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <Link href="/ventas" className="rounded-[var(--radius-app)] border border-border bg-surface p-4 hover:border-ink/30">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-faint">Venta en curso</p>
              {enCurso.venta.length ? (
                <>
                  <p className="mt-1 font-mono text-xl font-bold text-ink">{money(totalCarrito(enCurso.venta))}</p>
                  <p className="text-xs text-ink-soft">{enCurso.venta.length} artículo(s) · tocá para terminarla</p>
                </>
              ) : (
                <p className="mt-1 text-sm text-ink-soft">No hay ninguna empezada</p>
              )}
            </Link>
            <Link
              href="/presupuestos"
              className="rounded-[var(--radius-app)] border border-border bg-surface p-4 hover:border-ink/30"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-faint">Presupuesto en curso</p>
              {enCurso.presupuesto.length ? (
                <>
                  <p className="mt-1 font-mono text-xl font-bold text-ink">{money(totalCarrito(enCurso.presupuesto))}</p>
                  <p className="text-xs text-ink-soft">{enCurso.presupuesto.length} artículo(s) · tocá para terminarlo</p>
                </>
              ) : (
                <p className="mt-1 text-sm text-ink-soft">No hay ninguno empezado</p>
              )}
            </Link>
            <Link href="/caja" className="rounded-[var(--radius-app)] border border-copper/40 bg-copper-soft p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-copper-dark">Hoy</p>
              <p className="mt-1 font-mono text-xl font-bold text-copper-dark">{money(hoy.total)}</p>
              <p className="text-xs text-copper-dark">
                {hoy.cantidad} comprobante{hoy.cantidad === 1 ? "" : "s"}
                {hoy.caja && ` · caja ${hoy.caja}`}
              </p>
            </Link>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {ACCESOS.map((a) => (
              <Link
                key={a.href}
                href={a.href}
                className="flex min-h-[92px] flex-col justify-between rounded-[var(--radius-app)] border border-border bg-surface p-4 transition hover:-translate-y-0.5 hover:border-ink/30 hover:shadow-sm"
              >
                <span className="text-2xl" aria-hidden>
                  {a.e}
                </span>
                <span>
                  <span className="block text-sm font-semibold text-ink">{a.t}</span>
                  <span className="block text-xs text-ink-faint">{a.d}</span>
                </span>
              </Link>
            ))}
          </div>
          <p className="mt-4 text-center text-xs text-ink-faint">
            Escribí arriba para buscar artículos o clientes: desde los resultados podés agregar a la venta, al presupuesto o
            cobrar.
          </p>
        </>
      )}
    </div>
  );
}
