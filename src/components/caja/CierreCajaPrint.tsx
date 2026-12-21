"use client";

import { Logo } from "@/components/ui/Logo";
import { useRef, useState } from "react";
import { money } from "@/lib/format";
import { descargarComoPDF } from "@/lib/print-pdf";
import PrintPortal from "@/components/ui/PrintPortal";
import { DENOMINACIONES, ETIQUETA_FORMA, resumir, type Arqueo, type Caja, type LineaCaja } from "@/lib/caja";

const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
const fecha = (iso: string) => new Date(iso).toLocaleDateString("es-AR");

function Fila({ a, b, fuerte }: { a: string; b: string; fuerte?: boolean }) {
  return (
    <div className={`flex justify-between border-b line-10 py-0.5 ${fuerte ? "font-bold" : ""}`}>
      <span>{a}</span>
      <span className="tabular-nums">{b}</span>
    </div>
  );
}

function Reporte({ caja, lineas, arqueos }: { caja: Caja; lineas: LineaCaja[]; arqueos: Arqueo[] }) {
  const r = caja.resumen?.ventasFacturado !== undefined ? caja.resumen : resumir(caja.fondo_inicial, lineas);
  const dif = caja.diferencia ?? 0;
  const billetes = caja.billetes ?? {};
  const manuales = lineas.filter((l) => l.origen === "ingreso" || l.origen === "egreso");

  return (
    <div className="w-[194mm] min-h-[250mm] bg-white p-8 text-[11px] text-black">
      <div className="mb-3 flex items-start justify-between border-b line-70 pb-2">
        <div className="flex items-center gap-3">
          <Logo className="h-16" />
          <div>
            <h1 className="text-lg font-bold">CIERRE DE CAJA</h1>
            <p>Electrotécnica Peñalber</p>
          </div>
        </div>
        <div className="text-right">
          <p className="font-bold">{fecha(caja.abierta_en)}</p>
          <p>
            Apertura {hora(caja.abierta_en)}
            {caja.abierta_por_nombre ? ` (${caja.abierta_por_nombre})` : ""}
          </p>
          {caja.cerrada_en && (
            <p>
              Cierre {hora(caja.cerrada_en)}
              {caja.cerrada_por_nombre ? ` (${caja.cerrada_por_nombre})` : ""}
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-6">
        <div>
          <p className="mb-1 font-bold">EFECTIVO</p>
          <Fila a="Fondo inicial" b={money(r.fondoInicial)} />
          <Fila a="Ventas en efectivo" b={money(r.ventasEfectivo)} />
          <Fila a="Cobros cta. cte. en efectivo" b={money(r.cobrosEfectivo)} />
          {!!r.tallerEfectivo && <Fila a="Taller en efectivo" b={money(r.tallerEfectivo)} />}
          {!!r.devolucionesEfectivo && <Fila a="Devoluciones" b={money(r.devolucionesEfectivo)} />}
          <Fila a="Ingresos" b={money(r.ingresos)} />
          <Fila a="Egresos / retiros" b={`− ${money(r.egresos)}`} />
          <Fila a="DEBÍA HABER" b={money(caja.efectivo_esperado ?? r.esperado)} fuerte />
          <Fila a="CONTADO" b={money(caja.efectivo_contado ?? 0)} fuerte />
          <Fila
            a={Math.abs(dif) < 0.01 ? "DIFERENCIA (caja justa)" : dif > 0 ? "SOBRANTE" : "FALTANTE"}
            b={money(Math.abs(dif))}
            fuerte
          />
          <div className="mt-2" />
          <Fila a="Queda en caja (fondo de mañana)" b={money(caja.fondo_siguiente ?? 0)} />
          <Fila a="Se retira" b={money(caja.retiro ?? 0)} fuerte />
        </div>

        <div>
          <p className="mb-1 font-bold">VENTAS DEL DÍA</p>
          <Fila a={`Facturado (efectivo ${money(r.efectivoFacturado ?? 0)})`} b={money(r.ventasFacturado ?? 0)} />
          <Fila a={`Contado y remitos s/factura (efectivo ${money(r.efectivoSinFactura ?? 0)})`} b={money(r.ventasSinFactura ?? 0)} />
          <Fila a="TOTAL VENDIDO" b={money((r.ventasFacturado ?? 0) + (r.ventasSinFactura ?? 0))} fuerte />

          <p className="mb-1 mt-4 font-bold">VENDIDO Y COBRADO POR FORMA DE PAGO</p>
          {Object.entries(r.porForma).map(([f, v]) => (
            <Fila key={f} a={ETIQUETA_FORMA[f] ?? f} b={money(v)} />
          ))}
          <Fila a="TOTAL" b={money(Object.values(r.porForma).reduce((s, v) => s + v, 0))} fuerte />
          <p className="mt-1">Comprobantes emitidos: {r.cantidadVentas}</p>

          <p className="mb-1 mt-4 font-bold">CONTEO DE BILLETES</p>
          {DENOMINACIONES.filter((d) => Number(billetes[String(d)])).map((d) => (
            <Fila
              key={d}
              a={`${billetes[String(d)]} × $${d.toLocaleString("es-AR")}`}
              b={money(Number(billetes[String(d)]) * d)}
            />
          ))}
          {!!Number(billetes.monedas) && <Fila a="Monedas / sueltos" b={money(Number(billetes.monedas))} />}
        </div>
      </div>

      {manuales.length > 0 && (
        <>
          <p className="mb-1 mt-4 font-bold">INGRESOS Y EGRESOS</p>
          {manuales.map((l) => (
            <Fila
              key={l.id}
              a={`${hora(l.hora)} · ${l.origen === "ingreso" ? "Ingreso" : "Egreso"} · ${l.detalle}`}
              b={`${l.importe < 0 ? "− " : ""}${money(Math.abs(l.importe))}`}
            />
          ))}
        </>
      )}

      {arqueos.filter((a) => a.tipo === "parcial").length > 0 && (
        <>
          <p className="mb-1 mt-4 font-bold">ARQUEOS PARCIALES</p>
          {arqueos
            .filter((a) => a.tipo === "parcial")
            .map((a) => (
              <Fila
                key={a.id}
                a={`${hora(a.creado_en)} · ${a.hecho_por_nombre} · contado ${money(a.contado)} / esperado ${money(a.esperado)}`}
                b={Math.abs(a.diferencia) < 0.01 ? "justa" : `${a.diferencia > 0 ? "+" : "−"} ${money(Math.abs(a.diferencia))}`}
              />
            ))}
        </>
      )}

      {caja.observaciones && (
        <p className="mt-4">
          <b>Observaciones:</b> {caja.observaciones}
        </p>
      )}

      <div className="mt-12 flex justify-around text-center text-[10px]">
        <div className="w-44 border-t line-50 pt-1">Firma de quien cierra</div>
        <div className="w-44 border-t line-50 pt-1">Firma de quien recibe</div>
      </div>
    </div>
  );
}

export default function CierreCajaPrint({
  caja,
  lineas,
  arqueos,
  onClose,
}: {
  caja: Caja;
  lineas: LineaCaja[];
  arqueos: Arqueo[];
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [guardando, setGuardando] = useState(false);
  const dif = caja.diferencia ?? 0;

  return (
    <>
      <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-black/50 px-2 py-3 sm:px-4 sm:py-8 print:hidden">
        <div className="relative flex w-full max-w-[860px] flex-col rounded-[var(--radius-app)] border border-border bg-surface shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3.5">
            <h2 className="font-[family-name:var(--font-display)] text-base font-bold text-ink">
              Cierre de caja del {fecha(caja.abierta_en)}
            </h2>
            <span
              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${Math.abs(dif) < 0.01 ? "bg-success-soft text-success" : dif > 0 ? "bg-warning-soft text-warning" : "bg-danger-soft text-danger"}`}
            >
              {Math.abs(dif) < 0.01 ? "Caja justa" : `${dif > 0 ? "Sobrante" : "Faltante"} ${money(Math.abs(dif))}`}
            </span>
          </div>
          <div className="overflow-x-auto bg-bg p-4">
            <div ref={ref} className="mx-auto w-fit shadow-sm">
              <Reporte caja={caja} lineas={lineas} arqueos={arqueos} />
            </div>
          </div>
          <div className="flex gap-2 border-t border-border px-5 py-3.5">
            <button
              onClick={onClose}
              className="min-h-[46px] flex-1 rounded-lg border border-border px-4 text-sm font-medium text-ink-soft hover:bg-bg"
            >
              Cerrar
            </button>
            <button
              onClick={async () => {
                if (!ref.current) return;
                setGuardando(true);
                try {
                  await descargarComoPDF(ref.current, `cierre-caja-${fecha(caja.abierta_en).replace(/\//g, "-")}.pdf`);
                } finally {
                  setGuardando(false);
                }
              }}
              disabled={guardando}
              className="min-h-[46px] flex-1 rounded-lg border border-border px-4 text-sm font-medium text-ink-soft hover:bg-bg disabled:opacity-60"
            >
              {guardando ? "Generando…" : "Guardar PDF"}
            </button>
            <button
              onClick={() => window.print()}
              className="min-h-[46px] flex-1 rounded-lg bg-copper px-4 text-sm font-semibold text-white hover:bg-copper-dark"
            >
              🖨 Imprimir
            </button>
          </div>
        </div>
      </div>
      <PrintPortal>
        <Reporte caja={caja} lineas={lineas} arqueos={arqueos} />
      </PrintPortal>
    </>
  );
}
