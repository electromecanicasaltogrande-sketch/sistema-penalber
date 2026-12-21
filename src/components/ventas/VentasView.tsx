"use client";

import { useEffect, useMemo, useState } from "react";
import Cantidad from "@/components/ui/Cantidad";
import { BotonQuitar, Interruptor } from "@/components/ui/Controles";
import { BotonRedondearItem, PASO_REDONDEO, RedondearTotal } from "@/components/ui/Redondeo";
import { descuento10, redondearItem, redondearTotal } from "@/lib/redondeo";
import { useSearchParams } from "next/navigation";
import { useGuardado, descartarBorrador } from "@/lib/borrador";
import BotonDescartar from "@/components/ui/BotonDescartar";
import { createClient } from "@/lib/supabase/client";
import DatosCliente from "@/components/clientes/DatosCliente";
import { buscarArticulosPorCodigos } from "@/lib/articulos/search";
import type { Articulo } from "@/lib/articulos/types";
import { money } from "@/lib/format";
import { EMPRESAS } from "@/lib/empresas";
import { clienteFromRow, type Cliente, type ClienteRow } from "@/lib/clientes/types";
import { CONDICIONES_IVA, TIPOS_DOC, formatearCuit, soloDigitos, type DatosManuales } from "@/lib/clientes/documento";
import {
  DOC_LABELS,
  FORMAS_PAGO,
  docPermitido,
  docSugerido,
  type CartItem,
  type CondicionPago,
  type DocType,
} from "@/lib/ventas/types";
import ComprobantePrint, { type ComprobanteDocData } from "@/lib/ventas/print";
import ChequeModal, { type ChequeData } from "./ChequeModal";
import BuscadorArticulos from "@/components/articulos/BuscadorArticulos";
import DatosClienteManual from "./DatosClienteManual";

interface VentaHoy {
  id: string;
  numero: string;
  docType: DocType;
  clienteNombre: string;
  condicionPago: CondicionPago;
  total: number;
  hora: string;
}

const FIELD_BASE =
  "rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-copper focus:ring-1 focus:ring-copper";
const FIELD = `${FIELD_BASE} w-full`;

export default function VentasView({ initialClientes }: { initialClientes: Cliente[] }) {
  const [clientes, setClientes] = useState(initialClientes);
  const [datosManuales, setDatosManuales] = useGuardado<DatosManuales | null>("ventas:datosManuales", null);
  const [showManualCliente, setShowManualCliente] = useState(false);

  const [entryMode, setEntryMode] = useGuardado<"code" | "manual">("ventas:modo", "code");

  const [manDesc, setManDesc] = useGuardado("ventas:manDesc", "");
  const [manQty, setManQty] = useGuardado("ventas:manQty", "1");
  const [manPrice, setManPrice] = useGuardado("ventas:manPrice", "");

  const [cart, setCart] = useGuardado<CartItem[]>("ventas:cart", []);
  const [discIva, setDiscIva] = useGuardado("ventas:sinIva", false);
  const [desc10, setDesc10] = useGuardado("ventas:desc10", false);

  const [clienteSearch, setClienteSearch] = useState("");
  const [selectedCliente, setSelectedCliente] = useGuardado<Cliente | null>("ventas:cliente", null);
  const [dni, setDni] = useGuardado("ventas:dni", "");

  const [empresaIdx, setEmpresaIdx] = useGuardado("ventas:empresa", 0);
  const [docType, setDocTypeState] = useGuardado<DocType>("ventas:docType", "contado_x");
  const [condicionPago, setCondicionPago] = useGuardado<CondicionPago>("ventas:pago", "efectivo");
  const [ncRef, setNcRef] = useGuardado("ventas:ncRef", "");
  const [ncOptions, setNcOptions] = useState<{ numero: string; total: number }[]>([]);

  const [chequeModal, setChequeModal] = useState<{
    tipo: "cheque" | "echeq";
  } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [printDoc, setPrintDoc] = useState<ComprobanteDocData | null>(null);
  const [previa, setPrevia] = useState(false);

  const [ventasHoy, setVentasHoy] = useState<VentaHoy[]>([]);

  const searchParams = useSearchParams();
  useEffect(() => {
    const presupuestoId = searchParams.get("presupuesto");
    if (!presupuestoId) return;
    (async () => {
      const supabase = createClient();
      const { data: p } = await supabase
        .from("presupuestos_venta")
        .select("cliente_id, cliente_nombre, subtotal")
        .eq("id", presupuestoId)
        .single();
      const { data: items } = await supabase
        .from("presupuesto_venta_items")
        .select("codigo, descripcion, marca, cantidad, precio, iva")
        .eq("presupuesto_id", presupuestoId);
      if (items) {
        setCart(
          items.map((it) => ({
            codigo: it.codigo,
            descripcion: it.descripcion,
            marca: it.marca ?? "",
            cantidad: Number(it.cantidad),
            precio: Number(it.precio),
            iva: Number(it.iva),
          })),
        );
        // Si el presupuesto tenía 10% off (total menor que la suma de los artículos), se aplica igual
        const suma = items.reduce((a, it) => a + Number(it.precio) * Number(it.cantidad), 0);
        if (p && Number(p.subtotal) < suma - 0.01) setDesc10(true);
      }
      if (p) {
        const match = clientes.find((c) => c.razonSocial === p.cliente_nombre);
        if (match) selectCliente(match);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const isConsumidorFinal = selectedCliente?.esConsumidorFinal ?? true;
  const hayVentaEnCurso =
    cart.length > 0 || !!selectedCliente || !!datosManuales || !!dni || !!manDesc || !!manPrice || discIva || desc10 || !!ncRef;

  // Si se volvió a la pantalla con una nota de crédito a medio hacer, recargar las facturas para elegir
  useEffect(() => {
    if ((docType === "nc_a" || docType === "nc_b") && ncOptions.length === 0) loadNcOptions(selectedCliente);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docType, selectedCliente?.id]);
  const isNC = docType === "nc_a" || docType === "nc_b";
  const info = DOC_LABELS[docType];

  // El comprobante se elige solo según la forma de pago (y lo que lleva habitualmente el cliente)
  function sugerirDoc(cliente: Cliente | null, pago: CondicionPago, datos: DatosManuales | null = datosManuales): DocType {
    const condicion = datos ? datos.condicionIva : cliente?.condicionIva;
    const llevaA = !!CONDICIONES_IVA.find((c) => c.id === condicion)?.facturaA;
    // Si se cargaron los datos a mano es porque se quiere factura
    const habitual = datos
      ? llevaA
        ? "factura_a"
        : "factura_b"
      : cliente?.esConsumidorFinal
        ? null
        : cliente?.tipoComprobanteDefault;
    return docSugerido(pago, habitual, llevaA);
  }

  // Borradores viejos o cambios de pago: nunca queda un comprobante que no corresponde
  useEffect(() => {
    if (!docPermitido(docType, condicionPago)) setDocTypeState(sugerirDoc(selectedCliente, condicionPago));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docType, condicionPago]);

  function selectCliente(c: Cliente | null) {
    setSelectedCliente(c);
    setClienteSearch("");
    if (c?.esConsumidorFinal) setEmpresaIdx(0);
    // Sin cliente registrado no hay cuenta corriente
    const pago = (c?.esConsumidorFinal ?? true) && condicionPago === "cta_cte" ? "efectivo" : condicionPago;
    if (pago !== condicionPago) setCondicionPago(pago);
    if (!isNC) setDocTypeState(sugerirDoc(c, pago));
    if (isNC) loadNcOptions(c);
  }

  async function aplicarDatosManuales(d: DatosManuales, guardar: boolean): Promise<string | void> {
    const condicion = CONDICIONES_IVA.find((c) => c.id === d.condicionIva);
    const tipoSugerido: DocType = condicion?.facturaA ? "factura_a" : "factura_b";
    if (guardar) {
      const supabase = createClient();
      const { data, error: err } = await supabase
        .from("clientes")
        .insert({
          razon_social: d.razonSocial,
          cuit: d.tipoDoc === "CUIT" || d.tipoDoc === "CUIL" ? formatearCuit(d.numero) : d.numero,
          telefono: "",
          direccion: d.domicilio,
          localidad: d.localidad,
          es_consumidor_final: false,
        })
        .select("id, razon_social, cuit, telefono, direccion, localidad, es_consumidor_final, tipo_comprobante_default, codigo")
        .single();
      if (err || !data) return "No se pudo guardar el cliente.";
      const nuevo = clienteFromRow(data as ClienteRow);
      setClientes((prev) => [...prev, nuevo]);
      setDatosManuales(null);
      selectCliente(nuevo);
    } else {
      setDatosManuales(d);
      setSelectedCliente(null);
      if (condicionPago === "cta_cte") setCondicionPago("efectivo");
    }
    if (!isNC) setDocTypeState(tipoSugerido);
    setShowManualCliente(false);
  }

  function changeCondicionPago(pago: CondicionPago) {
    setCondicionPago(pago);
    if (!isNC) setDocTypeState(sugerirDoc(selectedCliente, pago));
  }

  async function loadNcOptions(cliente: Cliente | null) {
    const label = cliente?.razonSocial ?? "Consumidor Final";
    const supabase = createClient();
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const { data } = await supabase
      .from("ventas")
      .select("numero, total, doc_type")
      .eq("cliente_nombre", label)
      .in("doc_type", ["factura_a", "factura_b", "factura_c"])
      .gte("creado_en", startOfDay.toISOString());
    setNcOptions(
      (data ?? []).map((d) => ({
        numero: d.numero as string,
        total: Number(d.total),
      })),
    );
  }

  function changeDocType(t: DocType) {
    setDocTypeState(t);
    if (t === "nc_a" || t === "nc_b") {
      loadNcOptions(selectedCliente);
    }
  }

  const clienteSuggestions = useMemo(() => {
    const q = clienteSearch.trim().toLowerCase();
    if (!q) return [];
    return clientes
      .filter((c) => !c.esConsumidorFinal)
      .filter((c) => c.razonSocial.toLowerCase().includes(q) || c.cuit.includes(q))
      .slice(0, 20);
  }, [clienteSearch, clientes]);

  function addToCart(articulo: Articulo) {
    setCart((prev) => {
      const existing = prev.find((c) => c.codigo === articulo.codigo);
      if (existing) {
        return prev.map((c) => (c.codigo === articulo.codigo ? { ...c, cantidad: c.cantidad + 1 } : c));
      }
      return [
        ...prev,
        {
          codigo: articulo.codigo,
          descripcion: articulo.descripcion,
          marca: articulo.marca,
          precio: articulo.precioMinorista,
          cantidad: 1,
          iva: articulo.iva,
          stockDisponible: articulo.stock,
        },
      ];
    });
    setError("");
  }

  function addManual() {
    const price = parseFloat(manPrice) || 0;
    const qty = parseFloat(manQty) || 1;
    if (!manDesc.trim() || price <= 0) {
      setError("Completá la descripción y el precio.");
      return;
    }
    setCart((prev) => [
      ...prev,
      {
        codigo: null,
        descripcion: manDesc.trim(),
        marca: "",
        precio: price,
        cantidad: qty,
        iva: 21,
      },
    ]);
    setManDesc("");
    setManQty("1");
    setManPrice("");
  }

  function setQty(idx: number, val: number) {
    setCart((prev) =>
      prev.map((c, i) => {
        if (i !== idx) return c;
        let n = val;
        if (n < 1) n = 1;
        return { ...c, cantidad: n };
      }),
    );
  }
  function setPrecio(idx: number, val: number) {
    setCart((prev) => prev.map((c, i) => (i === idx ? { ...c, precio: Math.max(0, val) } : c)));
  }
  // Redondeo para arriba: de un artículo o del total (ajusta los precios de los artículos)
  function redondearLinea(idx: number) {
    setCart((prev) => prev.map((c, i) => (i === idx ? redondearItem(c, { sinIva: discIva, desc10 }, PASO_REDONDEO) : c)));
  }
  function redondearCuenta() {
    setCart((prev) => redondearTotal(prev, { sinIva: discIva, desc10 }, PASO_REDONDEO));
  }
  function removeLine(idx: number) {
    setCart((prev) => prev.filter((_, i) => i !== idx));
  }

  // Los precios cargados incluyen el IVA. Con "Sin IVA" se cobra el precio sin el IVA que trae
  // adentro (precio / 1,21 para 21%): eso es lo que se guarda, se factura y se imprime.
  const sinIva = (c: CartItem) => Math.round((c.precio / (1 + (c.iva ?? 21) / 100)) * 100) / 100;
  const itemsVenta: CartItem[] = discIva ? cart.map((c) => ({ ...c, precio: sinIva(c) })) : cart;
  const subtotalLista = cart.reduce((s, c) => s + c.precio * c.cantidad, 0);
  const subtotal = itemsVenta.reduce((s, c) => s + c.precio * c.cantidad, 0);
  const ivaQuitado = subtotalLista - subtotal;
  const descuento = desc10 ? descuento10(subtotal) : 0;
  const total = subtotal - descuento;

  // Arma el comprobante tal como se imprime (se usa para la vista previa y para el definitivo)
  function armarDoc(numero: string, totalVenta: number, cae?: string, caeVencimiento?: string): ComprobanteDocData {
    const empresa = EMPRESAS[empresaIdx];
    const clienteLabel = datosManuales?.razonSocial ?? selectedCliente?.razonSocial ?? "Consumidor Final";
    return {
      docType,
      numero,
      empresa,
      clienteNombre: clienteLabel,
      clienteCodigo: selectedCliente?.codigo ? String(selectedCliente.codigo) : undefined,
      dni:
        datosManuales?.numero ||
        dni ||
        (selectedCliente && !selectedCliente.esConsumidorFinal ? selectedCliente.cuit : "") ||
        undefined,
      clienteTipoDoc: datosManuales?.tipoDoc,
      clienteDomicilio: datosManuales?.domicilio || selectedCliente?.direccion || undefined,
      clienteLocalidad: datosManuales?.localidad || selectedCliente?.localidad || undefined,
      clienteCondicionIva: CONDICIONES_IVA.find(
        (c) => c.id === (datosManuales ? datosManuales.condicionIva : selectedCliente?.condicionIva),
      )?.label,
      condicionPagoLabel: isNC ? "Nota de crédito" : (FORMAS_PAGO.find((f) => f.id === condicionPago)?.label ?? condicionPago),
      items: itemsVenta,
      subtotal: totalVenta + descuento,
      descuento,
      total: totalVenta,
      cae,
      caeVencimiento,
      fecha: new Date().toLocaleDateString("es-AR"),
      hora: new Date().toLocaleTimeString("es-AR"),
    };
  }

  // "Confirmar venta" primero muestra la vista previa; recién al aceptarla se genera
  function confirmarVenta() {
    if (cart.length === 0 || !docPermitido(docType, condicionPago)) return;
    setError("");
    setPrevia(true);
  }
  function aceptarVistaPrevia() {
    if (!isNC && (condicionPago === "cheque" || condicionPago === "echeq")) {
      setPrevia(false);
      setChequeModal({ tipo: condicionPago });
      return;
    }
    finalizarVenta(null);
  }

  function receptorParaArca() {
    if (datosManuales) {
      return {
        tipoDoc: datosManuales.tipoDoc,
        numero: datosManuales.numero,
        condicionIva: datosManuales.condicionIva,
      };
    }
    if (selectedCliente && !selectedCliente.esConsumidorFinal) {
      const d = soloDigitos(selectedCliente.cuit);
      const tipoDoc = d.length === 11 ? "CUIT" : d.length >= 7 && d.length <= 8 ? "DNI" : "SIN";
      return {
        tipoDoc,
        numero: d,
        condicionIva: selectedCliente.condicionIva ?? undefined,
      };
    }
    const d = soloDigitos(dni);
    return d
      ? { tipoDoc: "DNI", numero: d, condicionIva: "consumidor_final" }
      : { tipoDoc: "SIN", numero: "", condicionIva: "consumidor_final" };
  }

  // Los remitos y comprobantes de contado no pasan por ARCA: cada uno sigue su propia numeración interna.
  async function siguienteNumeroInterno(supabase: ReturnType<typeof createClient>, empresaPv: string) {
    const prefijo = `${info.prefijo} ${empresaPv}-`;
    const { data } = await supabase
      .from("ventas")
      .select("numero")
      .like("numero", `${prefijo}%`)
      .lt("numero", `${prefijo}01000000`)
      .order("numero", { ascending: false })
      .limit(1);
    const ultimo = data?.[0]?.numero ? Number(String(data[0].numero).slice(prefijo.length)) : 0;
    return `${prefijo}${String(ultimo + 1).padStart(8, "0")}`;
  }

  async function finalizarVenta(chequeData: ChequeData | null) {
    setConfirming(true);
    setError("");
    const supabase = createClient();
    const empresa = EMPRESAS[empresaIdx];
    const clienteLabel = datosManuales?.razonSocial ?? selectedCliente?.razonSocial ?? "Consumidor Final";

    try {
      let numero: string;
      let cae: string | undefined;
      let caeVencimiento: string | undefined;
      let caeVencimientoIso: string | null = null;
      let totalVenta = total;

      if (info.hasCae) {
        // Factura / NC: se autoriza en ARCA y se usa el número y el CAE reales.
        const resp = await fetch("/api/arca/emitir", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            empresaCuit: empresa.cuit,
            docType,
            receptor: receptorParaArca(),
            items: itemsVenta.map((c) => ({
              cantidad: c.cantidad,
              precio: c.precio,
              iva: c.iva,
            })),
            descuento,
            ncReferencia: isNC ? ncRef || undefined : undefined,
          }),
        });
        const arca = await resp.json().catch(() => null);
        if (!arca?.ok) {
          setError(
            [arca?.error ?? "No se pudo conectar con ARCA.", ...(arca?.detalles ?? [])].join(" — ") +
              " (No se registró ninguna venta.)",
          );
          setConfirming(false);
          return;
        }
        numero = arca.numero;
        cae = arca.cae;
        caeVencimientoIso = arca.caeVencimiento;
        caeVencimiento = new Date(arca.caeVencimiento + "T12:00:00").toLocaleDateString("es-AR");
        totalVenta = arca.total;
      } else {
        numero = await siguienteNumeroInterno(supabase, empresa.puntoVenta);
      }

      const guardarVenta = () =>
        supabase
          .from("ventas")
          .insert({
            numero,
            tipo: info.nombre,
            doc_type: docType,
            empresa_cuit: empresa.cuit,
            cliente_id: selectedCliente?.id ?? null,
            cliente_nombre: clienteLabel,
            dni: datosManuales?.numero || dni || null,
            ...(datosManuales
              ? {
                  cliente_tipo_doc: datosManuales.tipoDoc,
                  cliente_domicilio: datosManuales.domicilio || null,
                  cliente_localidad: datosManuales.localidad || null,
                  cliente_condicion_iva: datosManuales.condicionIva,
                }
              : {}),
            condicion_pago: isNC ? "nc" : condicionPago,
            subtotal: totalVenta + descuento,
            descuento,
            total: totalVenta,
            discrimina_iva: discIva,
            cae: cae ?? null,
            cae_vencimiento: caeVencimientoIso,
            nc_referencia_numero: isNC ? ncRef || null : null,
          })
          .select("id")
          .single();
      let { data: ventaRow, error: ventaErr } = await guardarVenta();
      // Si justo otra ventana u otra PC usó ese número, se toma el siguiente
      for (let i = 0; i < 6 && ventaErr?.code === "23505" && !info.hasCae; i++) {
        await new Promise((r) => setTimeout(r, 80 + Math.random() * 200));
        numero = await siguienteNumeroInterno(supabase, empresa.puntoVenta);
        ({ data: ventaRow, error: ventaErr } = await guardarVenta());
      }
      if (ventaErr || !ventaRow) throw ventaErr;
      const ventaId = ventaRow.id;

      await supabase.from("venta_items").insert(
        itemsVenta.map((c) => ({
          venta_id: ventaId,
          codigo: c.codigo,
          descripcion: c.descripcion,
          marca: c.marca,
          cantidad: c.cantidad,
          precio: c.precio,
          iva: c.iva,
        })),
      );

      if (!isNC) {
        const codigosCarrito = cart.filter((c) => c.codigo).map((c) => c.codigo as string);
        const arts = await buscarArticulosPorCodigos(supabase, codigosCarrito);
        for (const c of cart) {
          if (!c.codigo) continue;
          const art = arts.find((a) => a.codigo === c.codigo);
          if (!art) continue;
          await supabase.rpc("descontar_stock", {
            p_articulo_id: art.id,
            p_cantidad: c.cantidad,
          });
        }
      }

      if (condicionPago === "cta_cte" && selectedCliente && !isNC) {
        await supabase.from("cta_cte_comprobantes").insert({
          cliente_id: selectedCliente.id,
          empresa_cuit: empresa.cuit,
          tipo: info.nombre,
          numero,
          total: totalVenta,
        });
      }

      if ((condicionPago === "cheque" || condicionPago === "echeq") && chequeData) {
        await supabase.from("cheques").insert({
          tipo: condicionPago,
          titular: chequeData.titular,
          importe: totalVenta,
          fecha_cobro: chequeData.fechaCobro,
          fecha_vencimiento: chequeData.fechaVencimiento,
          origen: "Venta",
          origen_numero: numero,
        });
      }

      setVentasHoy((prev) => [
        {
          id: ventaId,
          numero,
          docType,
          clienteNombre: clienteLabel,
          condicionPago,
          total: totalVenta,
          hora: new Date().toLocaleTimeString("es-AR", {
            hour: "2-digit",
            minute: "2-digit",
          }),
        },
        ...prev,
      ]);

      setPrintDoc(armarDoc(numero, totalVenta, cae, caeVencimiento));
      setPrevia(false);

      setCart([]);
      setDatosManuales(null);
      setChequeModal(null);
    } catch {
      setError("No se pudo registrar la venta. Reintentá.");
    }
    setConfirming(false);
  }

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.5fr_1fr]">
      <div>
        <div className="mb-4 rounded-[var(--radius-app)] border border-border bg-surface p-4">
          <div className="mb-3 flex items-end gap-1 border-b border-border">
            {(["code", "manual"] as const).map((m) => (
              <button
                key={m}
                onClick={() => setEntryMode(m)}
                className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${
                  entryMode === m ? "border-copper text-ink" : "border-transparent text-ink-faint"
                }`}
              >
                {m === "code" ? "Por código" : "Manual (nombre + precio)"}
              </button>
            ))}
            <BotonDescartar
              visible={hayVentaEnCurso}
              que="esta venta"
              className="mb-1.5 ml-auto"
              onDescartar={() => {
                descartarBorrador("ventas");
                setError("");
                setClienteSearch("");
              }}
            />
          </div>

          {entryMode === "code" ? (
            <BuscadorArticulos onSelect={addToCart} autoFocus conCamara />
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={manDesc}
                onChange={(e) => setManDesc(e.target.value)}
                placeholder="Descripción"
                className={`${FIELD_BASE} min-w-0 basis-full sm:basis-0 sm:flex-1`}
              />
              <Cantidad value={manQty} onChange={(n) => setManQty(String(n))} />
              <input
                type="number"
                inputMode="decimal"
                value={manPrice}
                onChange={(e) => setManPrice(e.target.value)}
                placeholder="Precio"
                className={`${FIELD_BASE} w-28 min-w-0 flex-1 sm:w-32 sm:flex-none`}
              />
              <button
                onClick={addManual}
                className="min-h-[44px] whitespace-nowrap rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
              >
                Agregar
              </button>
            </div>
          )}
        </div>

        <div className="overflow-x-auto rounded-[var(--radius-app)] border border-border bg-surface">
          {/* Celular: una tarjeta por artículo */}
          <div className="divide-y divide-border sm:hidden">
            {cart.map((c, i) => (
              <div key={i} className="p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold leading-snug text-ink">{c.descripcion}</p>
                    <p className="font-mono text-[11px] text-ink-faint">
                      {c.codigo ?? "Manual"}
                      {c.marca ? ` · ${c.marca}` : ""}
                    </p>
                  </div>
                  <BotonQuitar onClick={() => removeLine(i)} />
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <Cantidad value={c.cantidad} onChange={(n) => setQty(i, n)} />
                  <div className="flex items-center gap-1">
                    <span className="text-xs text-ink-faint">$</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      aria-label="Precio"
                      value={c.precio}
                      onChange={(e) => setPrecio(i, parseFloat(e.target.value) || 0)}
                      className="h-11 w-28 rounded-lg border border-border bg-surface px-2 text-right font-mono text-sm"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <BotonRedondearItem precio={discIva ? sinIva(c) : c.precio} onClick={() => redondearLinea(i)} />
                </div>
                <div className="mt-1.5 flex justify-between text-xs">
                  <span className={discIva ? "text-success" : "text-ink-faint"}>
                    {discIva ? `sin IVA ${money(sinIva(c))} c/u` : `IVA ${c.iva}%`}
                  </span>
                  <b className="font-mono text-sm">{money(discIva ? sinIva(c) * c.cantidad : c.precio * c.cantidad)}</b>
                </div>
              </div>
            ))}
          </div>
          <table className="hidden w-full text-sm sm:table">
            <thead>
              <tr className="border-b border-border text-left text-[10.5px] font-bold uppercase tracking-wide text-ink-faint">
                <th className="px-2.5 py-2">Código</th>
                <th className="px-2.5 py-2">Artículo</th>
                <th className="px-2.5 py-2">Marca</th>
                <th className="px-2.5 py-2">Cantidad</th>
                <th className="px-2.5 py-2">Precio</th>
                <th className="px-2.5 py-2">IVA</th>
                <th className="px-2.5 py-2">Subtotal</th>
                <th className="px-2.5 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {cart.map((c, i) => (
                <tr key={i} className="border-b border-border last:border-none">
                  <td className="px-2.5 py-2 font-mono text-xs">{c.codigo ?? "—"}</td>
                  <td className="px-2.5 py-2">{c.descripcion}</td>
                  <td className="px-2.5 py-2">{c.marca || "—"}</td>
                  <td className="px-2.5 py-2">
                    <Cantidad value={c.cantidad} onChange={(n) => setQty(i, n)} size="sm" />
                  </td>
                  <td className="px-2.5 py-2">
                    <input
                      type="number"
                      inputMode="decimal"
                      value={c.precio}
                      onChange={(e) => setPrecio(i, parseFloat(e.target.value) || 0)}
                      className="h-9 w-24 rounded-lg border border-border px-2 font-mono text-xs"
                    />
                    {discIva && (
                      <span className="mt-0.5 block font-mono text-[11px] text-success">sin IVA {money(sinIva(c))}</span>
                    )}
                    <BotonRedondearItem precio={discIva ? sinIva(c) : c.precio} onClick={() => redondearLinea(i)} />
                  </td>
                  <td className="px-2.5 py-2 font-mono text-xs">
                    {discIva ? <span className="text-danger">−{money((c.precio - sinIva(c)) * c.cantidad)}</span> : `${c.iva}%`}
                  </td>
                  <td className="px-2.5 py-2 font-mono text-xs">
                    {money(discIva ? sinIva(c) * c.cantidad : c.precio * c.cantidad)}
                  </td>
                  <td className="px-2.5 py-2">
                    <BotonQuitar onClick={() => removeLine(i)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {cart.length === 0 && <p className="px-4 py-10 text-center text-sm text-ink-faint">El carrito está vacío.</p>}
        </div>

        <div className="mt-4 rounded-[var(--radius-app)] border border-border bg-surface p-4">
          <p className="mb-2 text-sm font-semibold text-ink">Ventas registradas hoy</p>
          {ventasHoy.length === 0 ? (
            <p className="text-sm text-ink-faint">Sin ventas registradas todavía.</p>
          ) : (
            <div className="flex flex-col gap-1.5">
              {ventasHoy.map((v) => (
                <div key={v.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm">
                  <span>
                    {v.hora} · {v.clienteNombre} · {v.numero}
                  </span>
                  <span className="flex items-center gap-3">
                    <b className="font-mono">{money(v.total)}</b>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-4 self-start lg:sticky lg:top-[90px]">
        <div className="rounded-[var(--radius-app)] border border-border bg-surface p-4">
          <p className="mb-1.5 text-xs font-semibold text-ink-soft">Cliente</p>
          {selectedCliente ? (
            <div className="flex items-center justify-between rounded-lg bg-bg px-3 py-2">
              <div>
                <p className="text-sm font-semibold">{selectedCliente.razonSocial}</p>
                <DatosCliente cliente={selectedCliente} />
              </div>
              <button onClick={() => selectCliente(null)} className="text-xs font-medium text-danger">
                Quitar
              </button>
            </div>
          ) : (
            <div className="relative">
              <input
                value={clienteSearch}
                onChange={(e) => setClienteSearch(e.target.value)}
                placeholder="Nombre o razón social"
                className={FIELD}
              />
              {clienteSuggestions.length > 0 && (
                <div className="absolute z-20 mt-1.5 max-h-80 w-full overflow-y-auto rounded-lg border border-border bg-surface shadow-md">
                  {clienteSuggestions.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => selectCliente(c)}
                      className="block w-full border-b border-border px-3.5 py-2 text-left text-sm last:border-none hover:bg-bg"
                    >
                      <b>{c.razonSocial}</b>
                      <DatosCliente cliente={c} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {datosManuales && (
            <div className="mt-2 rounded-lg border border-copper/40 bg-copper-soft px-3 py-2 text-xs">
              <p className="text-sm font-semibold text-ink">{datosManuales.razonSocial}</p>
              <p className="text-ink-soft">
                {TIPOS_DOC.find((t) => t.id === datosManuales.tipoDoc)?.label}
                {datosManuales.numero ? `: ${datosManuales.numero}` : ""} ·{" "}
                {CONDICIONES_IVA.find((c) => c.id === datosManuales.condicionIva)?.label}
              </p>
              {(datosManuales.domicilio || datosManuales.localidad) && (
                <p className="text-ink-faint">{[datosManuales.domicilio, datosManuales.localidad].filter(Boolean).join(", ")}</p>
              )}
              <div className="mt-1 flex gap-3">
                <button onClick={() => setShowManualCliente(true)} className="font-semibold text-copper-dark hover:underline">
                  Editar
                </button>
                <button onClick={() => setDatosManuales(null)} className="font-semibold text-danger hover:underline">
                  Quitar
                </button>
              </div>
            </div>
          )}
          {isConsumidorFinal && !datosManuales && (
            <button
              onClick={() => setShowManualCliente(true)}
              className="mt-2 w-full rounded-lg border border-border px-3 py-2 text-sm font-medium text-ink-soft hover:bg-bg"
            >
              ✏️ Cargar datos del cliente a mano (CUIT / DNI)
            </button>
          )}
          <button
            onClick={() => {
              setDatosManuales(null);
              selectCliente(clientes.find((c) => c.esConsumidorFinal) ?? null);
            }}
            className="mt-2 w-full rounded-lg border border-copper/40 bg-copper-soft px-3 py-2 text-sm font-semibold text-copper-dark hover:bg-copper-soft/70"
          >
            ⚡ Consumidor Final
          </button>
          {isConsumidorFinal && !datosManuales && (
            <input
              value={dni}
              onChange={(e) => setDni(e.target.value)}
              placeholder="DNI (opcional)"
              className={`${FIELD} mt-2`}
            />
          )}
        </div>

        <div className="rounded-[var(--radius-app)] border border-border bg-surface p-4">
          <p className="mb-1.5 text-xs font-semibold text-ink-soft">Tipo de comprobante</p>
          <select value={docType} onChange={(e) => changeDocType(e.target.value as DocType)} className={FIELD}>
            {Object.entries(DOC_LABELS)
              .filter(([k]) => docPermitido(k as DocType, condicionPago))
              .map(([k, v]) => (
                <option key={k} value={k}>
                  {v.nombre}
                </option>
              ))}
          </select>
          <p className="mt-1.5 text-[11px] text-ink-faint">
            {info.hint}
            {!isNC && !["efectivo", "cta_cte"].includes(condicionPago) && ". Con esta forma de pago siempre va factura."}
          </p>

          {isNC && (
            <div className="mt-2.5">
              <label className="text-xs font-semibold text-ink-soft">Factura que se corrige</label>
              <select value={ncRef} onChange={(e) => setNcRef(e.target.value)} className={`${FIELD} mt-1`}>
                <option value="">Elegí una factura…</option>
                {ncOptions.map((o) => (
                  <option key={o.numero} value={o.numero}>
                    {o.numero} — {money(o.total)}
                  </option>
                ))}
              </select>
              {ncOptions.length === 0 && (
                <p className="mt-1 text-[11px] text-ink-faint">No hay facturas registradas hoy para este cliente.</p>
              )}
            </div>
          )}

          <div className="mt-2.5">
            <label className="text-xs font-semibold text-ink-soft">Empresa / CUIT que factura</label>
            <select value={empresaIdx} onChange={(e) => setEmpresaIdx(Number(e.target.value))} className={`${FIELD} mt-1`}>
              {EMPRESAS.map((e, i) => (
                <option key={e.cuit} value={i}>
                  {e.razonSocial} — Pto. {e.puntoVenta}
                </option>
              ))}
            </select>
          </div>
        </div>

        {!isNC && (
          <div className="rounded-[var(--radius-app)] border border-border bg-surface p-4">
            <p className="mb-2 text-xs font-semibold text-ink-soft">Condición de pago</p>
            <div className="grid grid-cols-2 gap-2">
              {FORMAS_PAGO.filter((f) => !(f.id === "cta_cte" && isConsumidorFinal)).map((f) => (
                <button
                  key={f.id}
                  onClick={() => changeCondicionPago(f.id)}
                  className={`rounded-lg border px-3 py-2 text-sm font-medium ${
                    condicionPago === f.id
                      ? "border-copper bg-copper-soft text-copper-dark"
                      : "border-border text-ink-soft hover:bg-bg"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-[var(--radius-app)] border border-border bg-surface p-4">
          <div className="mb-3 flex flex-col gap-1.5">
            <Interruptor
              activo={discIva}
              onChange={setDiscIva}
              texto="Sin IVA"
              detalle="Descuenta el IVA que incluye el precio"
            />
            <Interruptor activo={desc10} onChange={setDesc10} texto="Aplicar 10% off" />
          </div>

          {error && <p className="mb-3 rounded-lg bg-danger-soft px-3 py-2 text-xs font-medium text-danger">{error}</p>}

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
          <div className="flex justify-between border-b border-border py-1.5 text-sm">
            <span className="text-ink-soft">{discIva ? "Subtotal sin IVA" : "Subtotal"}</span>
            <span className="font-mono">{money(subtotal)}</span>
          </div>
          {desc10 && (
            <div className="flex justify-between border-b border-border py-1.5 text-sm text-danger">
              <span>Descuento 10%</span>
              <span className="font-mono">-{money(descuento)}</span>
            </div>
          )}
          <div className="flex justify-between py-2 text-base font-bold">
            <span>{discIva ? "Total sin IVA" : "Total"}</span>
            <span className="font-mono">{money(total)}</span>
          </div>

          <RedondearTotal total={total} onRedondear={redondearCuenta} />

          <button
            onClick={confirmarVenta}
            disabled={cart.length === 0 || confirming}
            className="mt-2 w-full rounded-lg bg-copper px-4 py-3 text-sm font-semibold text-white hover:bg-copper-dark disabled:opacity-40"
          >
            {confirming
              ? "Confirmando…"
              : condicionPago === "cta_cte" && !isNC
                ? "Confirmar venta (a cta. cte.)"
                : "Confirmar venta"}
          </button>
        </div>
      </div>

      {chequeModal && (
        <ChequeModal
          tipo={chequeModal.tipo}
          importe={total}
          titularDefault={isConsumidorFinal ? "" : (selectedCliente?.razonSocial ?? "")}
          onCancel={() => setChequeModal(null)}
          onConfirm={(data) => finalizarVenta(data)}
        />
      )}

      {printDoc && <ComprobantePrint doc={printDoc} onClose={() => setPrintDoc(null)} />}
      {previa && !printDoc && (
        <ComprobantePrint
          doc={armarDoc("(se asigna al confirmar)", total)}
          onClose={() => setPrevia(false)}
          vistaPrevia={{
            onConfirmar: aceptarVistaPrevia,
            confirmando: confirming,
            error,
          }}
        />
      )}
      {showManualCliente && (
        <DatosClienteManual
          inicial={datosManuales}
          onAplicar={aplicarDatosManuales}
          onCancelar={() => setShowManualCliente(false)}
        />
      )}
    </div>
  );
}
