"use client";

import FechaInput from "@/components/ui/FechaInput";
import { useGuardado, descartarBorrador } from "@/lib/borrador";
import BotonDescartar from "@/components/ui/BotonDescartar";
import Cantidad from "@/components/ui/Cantidad";
import { BotonQuitar, Interruptor } from "@/components/ui/Controles";
import { BotonRedondearItem, PASO_REDONDEO, RedondearTotal } from "@/components/ui/Redondeo";
import { descuento10, precioCobrado, r2, redondearItem, redondearTotal } from "@/lib/redondeo";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import DatosCliente from "@/components/clientes/DatosCliente";
import { money } from "@/lib/format";
import type { Articulo } from "@/lib/articulos/types";
import type { Cliente } from "@/lib/clientes/types";
import type { CartItem } from "@/lib/ventas/types";
import type { PresupuestoConfig, PresupuestoVenta } from "@/lib/presupuestos/types";
import PresupuestoPrint, { type PresupuestoPrintData } from "@/lib/presupuestos/print";
import BuscadorArticulos from "@/components/articulos/BuscadorArticulos";

type TopTab = "nuevo" | "historial";
type SubTab = "datos" | "config";

const FIELD_BASE =
  "rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-copper focus:ring-1 focus:ring-copper";
const FIELD = `${FIELD_BASE} w-full`;
const LABEL = "text-xs font-semibold text-ink-soft";

export default function PresupuestosView({
  initialClientes,
  initialConfig,
  initialPresupuestos,
}: {
  initialClientes: Cliente[];
  initialConfig: PresupuestoConfig;
  initialPresupuestos: PresupuestoVenta[];
}) {
  const router = useRouter();
  const [topTab, setTopTab] = useGuardado<TopTab>("presupuestos:topTab", "nuevo");
  const [subTab, setSubTab] = useState<SubTab>("datos");

  const [clientes] = useState(initialClientes);
  const [presupuestos, setPresupuestos] = useState(initialPresupuestos);
  const [config, setConfig] = useState(initialConfig);

  const [clienteSearch, setClienteSearch] = useState("");
  const [selectedCliente, setSelectedCliente] = useGuardado<Cliente | null>("presupuestos:selectedCliente", null);
  const [lista, setLista] = useGuardado<"minorista" | "mayorista">("presupuestos:lista", "minorista");

  const [entryMode, setEntryMode] = useGuardado<"code" | "manual">("presupuestos:entryMode", "code");
  const [manDesc, setManDesc] = useGuardado("presupuestos:manDesc", "");
  const [manQty, setManQty] = useGuardado("presupuestos:manQty", "1");
  const [manPrice, setManPrice] = useGuardado("presupuestos:manPrice", "");
  const [cart, setCart] = useGuardado<CartItem[]>("presupuestos:cart", []);
  const [discIva, setDiscIva] = useGuardado("presupuestos:discIva", false);
  const [desc10, setDesc10] = useGuardado("presupuestos:desc10", false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [printDoc, setPrintDoc] = useState<PresupuestoPrintData | null>(null);

  const [histCliente, setHistCliente] = useState("");
  const [histNumero, setHistNumero] = useState("");
  const [histDesde, setHistDesde] = useState("");
  const [histHasta, setHistHasta] = useState("");

  const clienteSuggestions = useMemo(() => {
    const q = clienteSearch.trim().toLowerCase();
    if (!q) return [];
    return clientes.filter((c) => c.razonSocial.toLowerCase().includes(q)).slice(0, 20);
  }, [clienteSearch, clientes]);

  function addToCart(a: Articulo) {
    const precio = lista === "minorista" ? a.precioMinorista : a.precioMayorista;
    setCart((prev) => {
      const existing = prev.find((c) => c.codigo === a.codigo);
      if (existing) return prev.map((c) => (c.codigo === a.codigo ? { ...c, cantidad: c.cantidad + 1 } : c));
      return [...prev, { codigo: a.codigo, descripcion: a.descripcion, marca: a.marca, precio, cantidad: 1, iva: a.iva }];
    });
  }

  function addManual() {
    const price = parseFloat(manPrice) || 0;
    const qty = parseFloat(manQty) || 1;
    if (!manDesc.trim() || price <= 0) return setError("Completá descripción y precio.");
    setCart((prev) => [...prev, { codigo: null, descripcion: manDesc.trim(), marca: "", precio: price, cantidad: qty, iva: 21 }]);
    setManDesc("");
    setManQty("1");
    setManPrice("");
  }

  // Igual que en Ventas: con "Sin IVA" se cotiza el precio sin el IVA que trae adentro,
  // y el 10% off se descuenta del subtotal.
  const opciones = { sinIva: discIva, desc10 };
  const cobrado = (c: CartItem) => precioCobrado(c.precio, c.iva, discIva);
  const itemsPresupuesto: CartItem[] = discIva ? cart.map((c) => ({ ...c, precio: cobrado(c) })) : cart;
  const subtotalLista = r2(cart.reduce((s, c) => s + c.precio * c.cantidad, 0));
  const subtotal = r2(itemsPresupuesto.reduce((s, c) => s + c.precio * c.cantidad, 0));
  const ivaQuitado = r2(subtotalLista - subtotal);
  const descuento = desc10 ? descuento10(subtotal) : 0;
  const total = r2(subtotal - descuento);

  async function guardarConfig() {
    const supabase = createClient();
    await supabase
      .from("presupuesto_config")
      .update({
        texto_intro: config.textoIntro,
        observaciones: config.observaciones,
        dias_validez: config.diasValidez,
        firma: config.firma,
        mostrar_empresa: config.mostrarEmpresa,
      })
      .eq("id", true);
  }

  async function generarPresupuesto() {
    if (cart.length === 0) return;
    setSaving(true);
    setError("");
    const supabase = createClient();
    const clienteLabel = selectedCliente?.razonSocial ?? "Consumidor Final";
    try {
      const { data: n, error: seqErr } = await supabase.rpc("next_presupuesto_numero");
      if (seqErr) throw seqErr;
      const numero = `PV-${n}`;
      const { data: row, error: insErr } = await supabase
        .from("presupuestos_venta")
        .insert({
          numero,
          cliente_id: selectedCliente?.id ?? null,
          cliente_nombre: clienteLabel,
          lista_precio: lista,
          subtotal: total,
        })
        .select("id, numero, cliente_id, cliente_nombre, lista_precio, subtotal, estado, creado_en")
        .single();
      if (insErr || !row) throw insErr;

      await supabase.from("presupuesto_venta_items").insert(
        itemsPresupuesto.map((c) => ({
          presupuesto_id: row.id,
          codigo: c.codigo,
          descripcion: c.descripcion,
          marca: c.marca,
          cantidad: c.cantidad,
          precio: c.precio,
          iva: c.iva,
        })),
      );

      setPresupuestos((prev) => [
        {
          id: row.id,
          numero: row.numero,
          clienteId: row.cliente_id,
          clienteNombre: row.cliente_nombre,
          listaPrecio: row.lista_precio,
          subtotal: Number(row.subtotal),
          estado: row.estado,
          creadoEn: row.creado_en,
        },
        ...prev,
      ]);

      setPrintDoc({
        numero,
        clienteNombre: clienteLabel,
        items: itemsPresupuesto,
        total,
        sinIva: discIva,
        fecha: new Date().toLocaleDateString("es-AR"),
        config,
      });
      setCart([]);
    } catch {
      setError("No se pudo generar el presupuesto.");
    }
    setSaving(false);
  }

  async function verImprimirHistorial(p: PresupuestoVenta) {
    const supabase = createClient();
    const { data } = await supabase
      .from("presupuesto_venta_items")
      .select("codigo, descripcion, marca, cantidad, precio, iva")
      .eq("presupuesto_id", p.id);
    setPrintDoc({
      numero: p.numero,
      clienteNombre: p.clienteNombre,
      items: (data ?? []).map((it) => ({
        codigo: it.codigo,
        descripcion: it.descripcion,
        marca: it.marca ?? "",
        cantidad: Number(it.cantidad),
        precio: Number(it.precio),
        iva: Number(it.iva),
      })),
      total: p.subtotal,
      fecha: new Date(p.creadoEn).toLocaleDateString("es-AR"),
      config,
    });
  }

  async function facturar(p: PresupuestoVenta) {
    const supabase = createClient();
    await supabase.from("presupuestos_venta").update({ estado: "Facturado" }).eq("id", p.id);
    setPresupuestos((prev) => prev.map((x) => (x.id === p.id ? { ...x, estado: "Facturado" } : x)));
    router.push(`/ventas?presupuesto=${p.id}`);
  }

  const presupuestosFiltrados = presupuestos.filter((p) => {
    if (histCliente && !p.clienteNombre.toLowerCase().includes(histCliente.toLowerCase())) return false;
    if (histNumero && !p.numero.toLowerCase().includes(histNumero.toLowerCase())) return false;
    if ((histDesde || histHasta) && p.creadoEn.slice(0, 10) < (histDesde || histHasta)) return false;
    if ((histHasta || histDesde) && p.creadoEn.slice(0, 10) > (histHasta || histDesde)) return false;
    return true;
  });

  return (
    <div>
      <div className="mb-4 flex gap-1 border-b border-border">
        {(
          [
            ["nuevo", "Nuevo presupuesto"],
            ["historial", "Historial de presupuestos"],
          ] as [TopTab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTopTab(id)}
            className={`-mb-px border-b-2 px-4 py-2.5 text-sm font-medium ${
              topTab === id ? "border-copper text-ink" : "border-transparent text-ink-faint"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {topTab === "nuevo" && (
        <div>
          <div className="mb-4 flex gap-1 border-b border-border">
            {(
              [
                ["datos", "Presupuesto"],
                ["config", "Configuración"],
              ] as [SubTab, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setSubTab(id)}
                className={`-mb-px border-b-2 px-3.5 py-2 text-sm font-medium ${
                  subTab === id ? "border-copper text-ink" : "border-transparent text-ink-faint"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {subTab === "datos" && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.4fr_1fr]">
              <div>
                <div className="mb-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="relative">
                    <label className={LABEL}>Cliente</label>
                    {selectedCliente ? (
                      <div className="mt-1 flex items-center justify-between rounded-lg bg-bg px-3 py-2 text-sm">
                        <div>
                          <p className="font-semibold">{selectedCliente.razonSocial}</p>
                          <DatosCliente cliente={selectedCliente} />
                        </div>
                        <button onClick={() => setSelectedCliente(null)} className="text-xs font-medium text-danger">
                          Quitar
                        </button>
                      </div>
                    ) : (
                      <>
                        <input
                          value={clienteSearch}
                          onChange={(e) => setClienteSearch(e.target.value)}
                          placeholder="Nombre o razón social"
                          className={`${FIELD} mt-1`}
                        />
                        {clienteSuggestions.length > 0 && (
                          <div className="absolute z-20 mt-1 max-h-80 w-full overflow-y-auto rounded-lg border border-border bg-surface shadow-md">
                            {clienteSuggestions.map((c) => (
                              <button
                                key={c.id}
                                onClick={() => {
                                  setSelectedCliente(c);
                                  setClienteSearch("");
                                }}
                                className="block w-full border-b border-border px-3 py-2 text-left text-sm last:border-none hover:bg-bg"
                              >
                                <b>{c.razonSocial}</b>
                                <DatosCliente cliente={c} />
                              </button>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                  <div>
                    <label className={LABEL}>Lista de precios</label>
                    <select value={lista} onChange={(e) => setLista(e.target.value as "minorista" | "mayorista")} className={`${FIELD} mt-1`}>
                      <option value="minorista">Lista minorista</option>
                      <option value="mayorista">Lista mayorista</option>
                    </select>
                  </div>
                </div>

                <div className="mb-3 rounded-[var(--radius-app)] border border-border bg-surface p-3.5">
                  <div className="mb-2 flex items-end gap-1 border-b border-border">
                    {(["code", "manual"] as const).map((m) => (
                      <button
                        key={m}
                        onClick={() => setEntryMode(m)}
                        className={`-mb-px border-b-2 px-3 py-1.5 text-xs font-medium ${
                          entryMode === m ? "border-copper text-ink" : "border-transparent text-ink-faint"
                        }`}
                      >
                        {m === "code" ? "Por código" : "Manual"}
                      </button>
                    ))}
                   <BotonDescartar visible={cart.length > 0 || !!selectedCliente || !!manDesc || !!manPrice || discIva || desc10} que="este presupuesto" className="mb-1 ml-auto" onDescartar={() => descartarBorrador("presupuestos")} />
                  </div>
                  {entryMode === "code" ? (
                    <BuscadorArticulos onSelect={addToCart} mostrarPrecio={lista} mostrarStock={false} />
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <input value={manDesc} onChange={(e) => setManDesc(e.target.value)} placeholder="Descripción" className={`${FIELD_BASE} min-w-0 basis-full sm:basis-0 sm:flex-1`} />
                      <Cantidad value={manQty} onChange={(n) => setManQty(String(n))} />
                      <input type="number" inputMode="decimal" value={manPrice} onChange={(e) => setManPrice(e.target.value)} placeholder="Precio" className={`${FIELD_BASE} w-28 min-w-0 flex-1 sm:flex-none`} />
                      <button onClick={addManual} className="min-h-[44px] whitespace-nowrap rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white hover:opacity-90">
                        Agregar
                      </button>
                    </div>
                  )}
                </div>

                <div className="overflow-x-auto rounded-[var(--radius-app)] border border-border bg-surface">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-[10.5px] font-bold uppercase tracking-wide text-ink-faint">
                        <th className="px-2.5 py-2">Código</th>
                        <th className="px-2.5 py-2">Artículo</th>
                        <th className="px-2.5 py-2">Cant.</th>
                        <th className="px-2.5 py-2">Precio</th>
                        <th className="px-2.5 py-2">Subtotal</th>
                        <th className="px-2.5 py-2"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {cart.map((c, i) => (
                        <tr key={i} className="border-b border-border last:border-none">
                          <td className="px-2.5 py-2 font-mono text-xs">{c.codigo ?? "—"}</td>
                          <td className="px-2.5 py-2">{c.descripcion}</td>
                          <td className="px-2.5 py-2">
                  <Cantidad
                    value={c.cantidad}
                    size="sm"
                    onChange={(n) => setCart((prev) => prev.map((x, idx) => (idx === i ? { ...x, cantidad: n } : x)))}
                  />
                </td>
                          <td className="px-2.5 py-2 font-mono text-xs">
                            {money(c.precio)}
                            {discIva && <span className="block text-[11px] text-success">sin IVA {money(cobrado(c))}</span>}
                            <BotonRedondearItem
                              precio={cobrado(c)}
                             
                              onClick={() => setCart((prev) => prev.map((x, idx) => (idx === i ? redondearItem(x, opciones, PASO_REDONDEO) : x)))}
                            />
                          </td>
                          <td className="px-2.5 py-2 font-mono text-xs">{money(cobrado(c) * c.cantidad)}</td>
                          <td className="px-2.5 py-2">
                            <BotonQuitar onClick={() => setCart((prev) => prev.filter((_, idx) => idx !== i))} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {cart.length === 0 && <p className="px-4 py-8 text-center text-sm text-ink-faint">Sin ítems todavía.</p>}
                </div>
              </div>

              <div className="rounded-[var(--radius-app)] border border-border bg-surface p-4">
                <div className="mb-3 flex flex-col gap-1.5">
                  <Interruptor activo={discIva} onChange={setDiscIva} texto="Sin IVA" detalle="Descuenta el IVA que incluye el precio" />
                  <Interruptor activo={desc10} onChange={setDesc10} texto="Aplicar 10% off" />
                </div>
                {discIva && (
                  <>
                    <div className="flex justify-between border-b border-border py-1.5 text-sm">
                      <span className="text-ink-soft">Precio de lista (con IVA)</span>
                      <span className="font-mono">{money(subtotalLista)}</span>
                    </div>
                    <div className="flex justify-between border-b border-border py-1.5 text-sm text-danger">
                      <span>IVA descontado</span>
                      <span className="font-mono">-{money(ivaQuitado)}</span>
                    </div>
                  </>
                )}
                {(discIva || desc10) && (
                  <div className="flex justify-between border-b border-border py-1.5 text-sm">
                    <span className="text-ink-soft">{discIva ? "Subtotal sin IVA" : "Subtotal"}</span>
                    <span className="font-mono">{money(subtotal)}</span>
                  </div>
                )}
                {desc10 && (
                  <div className="flex justify-between border-b border-border py-1.5 text-sm text-danger">
                    <span>Descuento 10%</span>
                    <span className="font-mono">-{money(descuento)}</span>
                  </div>
                )}
                <div className="flex justify-between border-b border-border py-2 text-base font-bold">
                  <span>{discIva ? "Total sin IVA" : "Total"}</span>
                  <span className="font-mono">{money(total)}</span>
                </div>
                <RedondearTotal
                  total={total}
                  onRedondear={() => setCart((prev) => redondearTotal(prev, opciones, PASO_REDONDEO))}
                />
                {error && <p className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-xs font-medium text-danger">{error}</p>}
                <button
                  onClick={generarPresupuesto}
                  disabled={cart.length === 0 || saving}
                  className="mt-3 w-full rounded-lg bg-copper px-4 py-2.5 text-sm font-semibold text-white hover:bg-copper-dark disabled:opacity-40"
                >
                  {saving ? "Generando…" : "Generar presupuesto"}
                </button>
              </div>
            </div>
          )}

          {subTab === "config" && (
            <div className="max-w-lg rounded-[var(--radius-app)] border border-border bg-surface p-4">
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                  <label className={LABEL}>Texto de introducción</label>
                  <textarea
                    value={config.textoIntro}
                    onChange={(e) => setConfig({ ...config, textoIntro: e.target.value })}
                    className={`${FIELD} h-16`}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className={LABEL}>Observaciones</label>
                  <textarea
                    value={config.observaciones}
                    onChange={(e) => setConfig({ ...config, observaciones: e.target.value })}
                    className={`${FIELD} h-20`}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className={LABEL}>Días de validez</label>
                  <input
                    type="number"
                    value={config.diasValidez}
                    onChange={(e) => setConfig({ ...config, diasValidez: Number(e.target.value) || 0 })}
                    className={FIELD}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className={LABEL}>Firma</label>
                  <input value={config.firma} onChange={(e) => setConfig({ ...config, firma: e.target.value })} className={FIELD} />
                </div>
                <label className="flex items-center gap-2 text-sm text-ink-soft">
                  <input
                    type="checkbox"
                    checked={config.mostrarEmpresa}
                    onChange={(e) => setConfig({ ...config, mostrarEmpresa: e.target.checked })}
                  />
                  Imprimir empresa bajo la firma
                </label>
                <button onClick={guardarConfig} className="rounded-lg bg-copper px-4 py-2.5 text-sm font-semibold text-white hover:bg-copper-dark">
                  Guardar configuración
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {topTab === "historial" && (
        <div>
          <div className="mb-4 flex flex-wrap items-center gap-2.5">
            <input value={histCliente} onChange={(e) => setHistCliente(e.target.value)} placeholder="Cliente…" className={`${FIELD} w-full sm:max-w-[200px]`} />
            <input value={histNumero} onChange={(e) => setHistNumero(e.target.value)} placeholder="N° presupuesto…" className={`${FIELD} w-full sm:max-w-[160px]`} />
            <FechaInput value={histDesde} onChange={setHistDesde} className={FIELD} />
            <span className="text-xs text-ink-faint">a</span>
            <FechaInput value={histHasta} onChange={setHistHasta} className={FIELD} />
          </div>

          <div className="overflow-x-auto rounded-[var(--radius-app)] border border-border bg-surface">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-[10.5px] font-bold uppercase tracking-wide text-ink-faint">
                  <th className="px-3 py-2">N°</th>
                  <th className="px-3 py-2">Fecha</th>
                  <th className="px-3 py-2">Cliente</th>
                  <th className="px-3 py-2">Lista</th>
                  <th className="px-3 py-2">Total</th>
                  <th className="px-3 py-2">Estado</th>
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {presupuestosFiltrados.map((p) => (
                  <tr key={p.id} className="border-b border-border last:border-none">
                    <td className="px-3 py-2.5 font-mono text-xs">{p.numero}</td>
                    <td className="px-3 py-2.5">{new Date(p.creadoEn).toLocaleDateString("es-AR")}</td>
                    <td className="px-3 py-2.5">{p.clienteNombre}</td>
                    <td className="px-3 py-2.5 text-xs capitalize">{p.listaPrecio}</td>
                    <td className="px-3 py-2.5 font-mono font-semibold">{money(p.subtotal)}</td>
                    <td className="px-3 py-2.5">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${p.estado === "Facturado" ? "bg-success-soft text-success" : "bg-warning-soft text-warning"}`}>
                        {p.estado}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex gap-1.5">
                        <button onClick={() => verImprimirHistorial(p)} className="rounded-full border border-border px-2.5 py-1 text-xs font-medium text-ink-soft hover:bg-bg">
                          Ver / Imprimir
                        </button>
                        {p.estado === "Pendiente" && (
                          <button onClick={() => facturar(p)} className="rounded-full bg-copper px-2.5 py-1 text-xs font-semibold text-white hover:bg-copper-dark">
                            Facturar
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {presupuestosFiltrados.length === 0 && (
              <p className="px-4 py-10 text-center text-sm text-ink-faint">Sin presupuestos que coincidan.</p>
            )}
          </div>
        </div>
      )}

      {printDoc && <PresupuestoPrint doc={printDoc} onClose={() => setPrintDoc(null)} />}
    </div>
  );
}
