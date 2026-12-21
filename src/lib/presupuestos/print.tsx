"use client";

import { Logo } from "@/components/ui/Logo";
import { useRef, useState } from "react";
import { money } from "@/lib/format";
import { descargarComoPDF } from "@/lib/print-pdf";
import type { CartItem } from "@/lib/ventas/types";
import type { PresupuestoConfig } from "./types";
import PrintPortal from "@/components/ui/PrintPortal";

export interface PresupuestoPrintData {
  numero: string;
  clienteNombre: string;
  items: CartItem[];
  total: number;
  sinIva?: boolean; // precios cotizados sin IVA
  fecha: string;
  config: PresupuestoConfig;
}

function Contenido({ doc }: { doc: PresupuestoPrintData }) {
  const sumaItems = Math.round(doc.items.reduce((a, it) => a + it.precio * it.cantidad, 0) * 100) / 100;
  // Si el total guardado es menor a la suma de los artículos, es el 10% off
  const bonificacion = Math.round((sumaItems - doc.total) * 100) / 100 > 0.01 ? Math.round((sumaItems - doc.total) * 100) / 100 : 0;
  return (
    <div className="bg-white p-8 text-black">
      <div className="flex items-start justify-between border-b line-40 pb-3">
        <div className="flex items-center gap-3">
          <Logo className="h-[72px]" />
          <div>
            <p className="font-bold">Electrotécnica Peñalber</p>
            <p className="text-xs ink-70">Tavella 1487, Concordia, Entre Ríos</p>
          </div>
        </div>
        <div className="shrink-0 whitespace-nowrap pl-3 text-right">
          <p className="font-bold">PRESUPUESTO N° {doc.numero}</p>
          <p className="text-xs">Fecha: {doc.fecha}</p>
        </div>
      </div>

      <p className="mt-4 text-sm">
        <b>Cliente:</b> {doc.clienteNombre}
      </p>
      <p className="mt-3 text-sm">{doc.config.textoIntro}</p>

      <table className="mt-3 w-full border-collapse text-sm">
        <thead>
          <tr className="border-b line-40 text-left">
            <th className="py-1.5">Cant.</th>
            <th className="py-1.5">Código</th>
            <th className="py-1.5">Descripción</th>
            <th className="py-1.5 text-right">P. Unit.</th>
            <th className="py-1.5 text-right">Total</th>
          </tr>
        </thead>
        <tbody>
          {doc.items.map((it, i) => (
            <tr key={i} className="border-b line-10">
              <td className="py-1.5">{it.cantidad}</td>
              <td className="py-1.5">{it.codigo ?? "S/C"}</td>
              <td className="py-1.5">{it.descripcion}</td>
              <td className="py-1.5 text-right">{money(it.precio)}</td>
              <td className="py-1.5 text-right">{money(it.precio * it.cantidad)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-3 flex justify-end">
        <div className="w-64 border-t line-40 pt-1.5 text-right text-sm">
          {bonificacion > 0 && (
            <>
              <p className="flex justify-between">
                <span>Subtotal</span>
                <span>{money(sumaItems)}</span>
              </p>
              <p className="flex justify-between">
                <span>Bonificación 10%</span>
                <span>-{money(bonificacion)}</span>
              </p>
            </>
          )}
          <p className="flex justify-between text-base font-bold">
            <span>{doc.sinIva ? "Total (sin IVA)" : "Total"}</span>
            <span>{money(doc.total)}</span>
          </p>
          {doc.sinIva && <p className="mt-0.5 text-[11px] ink-70">Precios expresados sin IVA.</p>}
        </div>
      </div>

      <p className="mt-6 whitespace-pre-line text-xs ink-70">{doc.config.observaciones}</p>
      <p className="mt-2 text-xs ink-70">
        Este presupuesto caduca en {doc.config.diasValidez} días a partir de la fecha.
      </p>

      <div className="mt-16 flex justify-end">
        <div className="w-56 border-t line-40 pt-1.5 text-center text-xs">
          <p>{doc.config.firma}</p>
          {doc.config.mostrarEmpresa && <p className="ink-60">Electrotécnica Peñalber</p>}
        </div>
      </div>
    </div>
  );
}

export default function PresupuestoPrint({
  doc,
  onClose,
}: {
  doc: PresupuestoPrintData;
  onClose: () => void;
}) {
  const previewRef = useRef<HTMLDivElement>(null);
  const [guardando, setGuardando] = useState(false);

  async function guardar() {
    if (!previewRef.current) return;
    setGuardando(true);
    try {
      await descargarComoPDF(previewRef.current, `${doc.numero.replace(/\s+/g, "_")}.pdf`);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <>
      <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-black/50 px-4 py-8 print:hidden">
        <div className="relative flex max-h-full w-full max-w-xl flex-col rounded-[var(--radius-app)] border border-border bg-surface shadow-lg">
          <button
            onClick={onClose}
            aria-label="Cerrar"
            className="absolute -left-3 -top-3 flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface text-ink-soft shadow-sm hover:text-danger"
          >
            ✕
          </button>
          <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
            <h2 className="font-[family-name:var(--font-display)] text-base font-bold text-ink">
              Presupuesto {doc.numero}
            </h2>
            <span className="text-xs text-ink-faint">Ya se guardó en el sistema</span>
          </div>

          <div className="overflow-y-auto bg-bg p-4">
            <div ref={previewRef} className="shadow-sm">
              <Contenido doc={doc} />
            </div>
          </div>

          <div className="flex gap-2 border-t border-border px-5 py-3.5">
            <button
              onClick={guardar}
              disabled={guardando}
              className="flex-1 rounded-lg border border-border px-4 py-2.5 text-sm font-medium text-ink-soft hover:bg-bg disabled:opacity-60"
            >
              {guardando ? "Generando…" : "Guardar"}
            </button>
            <button
              onClick={() => window.print()}
              className="flex-1 rounded-lg bg-copper px-4 py-2.5 text-sm font-semibold text-white hover:bg-copper-dark"
            >
              🖨 Imprimir
            </button>
          </div>
        </div>
      </div>

      <PrintPortal>
        <Contenido doc={doc} />
      </PrintPortal>
    </>
  );
}
