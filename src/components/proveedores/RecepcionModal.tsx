"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { buscarArticulosPorCodigos } from "@/lib/articulos/search";
import BuscadorArticulos from "@/components/articulos/BuscadorArticulos";
import type { Articulo } from "@/lib/articulos/types";

export interface ItemRecepcion {
  codigo: string;
  cantidad: number;
  descripcion?: string;
  marca?: string;
}

// Con marca se busca código+marca (el mismo código puede existir en varias marcas).
function buscar(arts: Articulo[], it: ItemRecepcion): Articulo | undefined {
  const mismos = arts.filter((a) => a.codigo.toLowerCase() === it.codigo.toLowerCase());
  if (it.marca) {
    const conMarca = mismos.find((a) => (a.marca ?? "").toLowerCase() === it.marca!.toLowerCase());
    if (conMarca) return conMarca;
  }
  return mismos[0];
}

export default function RecepcionModal({
  facturaId,
  iniciales,
  onClose,
}: {
  facturaId: string;
  iniciales?: ItemRecepcion[];
  onClose: () => void;
}) {
  const [items, setItems] = useState<ItemRecepcion[]>(() => (iniciales ?? []).filter((i) => i.codigo.trim()));
  const [catalogo, setCatalogo] = useState<Articulo[] | null>(null);
  const [saving, setSaving] = useState(false);
  const sinCodigo = (iniciales ?? []).filter((i) => !i.codigo.trim()).length;

  const codigosClave = items.map((i) => i.codigo).join("|");
  useEffect(() => {
    if (items.length === 0) return setCatalogo([]);
    buscarArticulosPorCodigos(createClient(), items.map((i) => i.codigo)).then(setCatalogo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [codigosClave]);

  function addItem(a: Articulo) {
    setItems((prev) => {
      const existing = prev.find((i) => i.codigo === a.codigo && (i.marca ?? "") === (a.marca ?? ""));
      if (existing) return prev.map((i) => (i === existing ? { ...i, cantidad: i.cantidad + 1 } : i));
      return [...prev, { codigo: a.codigo, cantidad: 1, descripcion: a.descripcion, marca: a.marca ?? "" }];
    });
  }

  async function finalizar() {
    setSaving(true);
    const supabase = createClient();
    await supabase.from("factura_compra_items").insert(
      items.map((i) => ({ factura_id: facturaId, codigo: i.codigo, cantidad: i.cantidad })),
    );
    const arts = catalogo ?? (await buscarArticulosPorCodigos(supabase, items.map((i) => i.codigo)));
    for (const it of items) {
      const art = buscar(arts, it);
      if (art) await supabase.rpc("devolver_stock", { p_articulo_id: art.id, p_cantidad: it.cantidad });
    }
    setSaving(false);
    onClose();
  }

  const noEncontrados = catalogo ? items.filter((i) => !buscar(catalogo, i)).length : 0;

  return (
    <div className="fixed inset-0 z-30 flex items-start justify-center overflow-y-auto bg-black/40 px-4 py-10">
      <div className="w-full max-w-2xl rounded-[var(--radius-app)] border border-border bg-surface p-6 shadow-lg">
        <h2 className="font-[family-name:var(--font-display)] text-lg font-bold text-ink">
          Cargar artículos recibidos
        </h2>
        <p className="mt-1 text-xs text-ink-faint">
          {iniciales?.length
            ? "Estos renglones se leyeron de la foto: revisá códigos y cantidades antes de confirmar."
            : "Es opcional — podés omitirlo y cargarlo después."}
        </p>

        <div className="mt-3">
          <BuscadorArticulos onSelect={addItem} mostrarPrecio="ninguno" mostrarStock={false} />
        </div>

        {(noEncontrados > 0 || sinCodigo > 0) && (
          <p className="mt-3 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">
            {noEncontrados > 0 &&
              `${noEncontrados} ${noEncontrados === 1 ? "código no está" : "códigos no están"} en el catálogo: se guardan en la factura pero no suman stock. `}
            {sinCodigo > 0 && `${sinCodigo} renglón(es) de la foto no tenían código y se omitieron.`}
          </p>
        )}

        <div className="mt-3 flex flex-col gap-1.5">
          {items.map((it, i) => {
            const art = catalogo ? buscar(catalogo, it) : undefined;
            return (
              <div key={`${it.codigo}-${i}`} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                <input
                  value={it.codigo}
                  onChange={(e) =>
                    setItems((prev) => prev.map((p, idx) => (idx === i ? { ...p, codigo: e.target.value } : p)))
                  }
                  className="w-28 shrink-0 rounded border border-border px-2 py-1 font-mono text-xs"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs text-ink">{art?.descripcion ?? it.descripcion ?? ""}</p>
                  <p className={`text-[11px] ${catalogo === null ? "text-ink-faint" : art ? "text-success" : "text-warning"}`}>
                    {catalogo === null ? "Buscando…" : art ? `✓ En catálogo${art.marca ? ` · ${art.marca}` : ""}` : "No está en el catálogo"}
                  </p>
                </div>
                <input
                  type="number"
                  value={it.cantidad}
                  onChange={(e) =>
                    setItems((prev) => prev.map((p, idx) => (idx === i ? { ...p, cantidad: Number(e.target.value) || 1 } : p)))
                  }
                  className="w-20 rounded border border-border px-2 py-1 text-right font-mono text-xs"
                />
                <button
                  type="button"
                  onClick={() => setItems((prev) => prev.filter((_, idx) => idx !== i))}
                  aria-label="Quitar renglón"
                  className="text-ink-faint hover:text-danger"
                >
                  ✕
                </button>
              </div>
            );
          })}
        </div>

        <div className="mt-5 flex gap-2">
          <button
            onClick={finalizar}
            disabled={saving || items.length === 0}
            className="flex-1 rounded-lg bg-copper px-4 py-2.5 text-sm font-semibold text-white hover:bg-copper-dark disabled:opacity-40"
          >
            {saving ? "Guardando…" : "Finalizar y actualizar stock"}
          </button>
          <button onClick={onClose} className="flex-1 rounded-lg border border-border px-4 py-2.5 text-sm font-medium text-ink-soft hover:bg-bg">
            Omitir por ahora
          </button>
        </div>
      </div>
    </div>
  );
}
