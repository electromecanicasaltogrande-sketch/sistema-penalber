"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { traerTodo } from "@/lib/supabase/traerTodo";
import { money } from "@/lib/format";

interface ItemRow {
  codigo: string | null;
  descripcion: string;
  marca: string | null;
  cantidad: number;
  precio: number;
  ventas: { doc_type: string } | null;
}

interface Ranking {
  clave: string;
  codigo: string;
  descripcion: string;
  marca: string;
  unidades: number;
  importe: number;
  veces: number;
}

interface RankingRpc {
  clave: string;
  codigo: string;
  marca: string;
  descripcion: string;
  unidades: number | string;
  importe: number | string;
  veces: number | string;
}

const LIMITE = 100;

// Inicio del día argentino (UTC-3) en ISO, para filtrar creado_en.
const inicioDia = (iso: string) => `${iso}T00:00:00-03:00`;
const finDia = (iso: string) => `${iso}T23:59:59.999-03:00`;

export default function MasVendidos({ desde, hasta }: { desde: string; hasta: string }) {
  const [ranking, setRanking] = useState<Ranking[]>([]);
  const [cargando, setCargando] = useState(false);
  const [orden, setOrden] = useState<"unidades" | "ventas" | "importe">("unidades");
  const [verTodos, setVerTodos] = useState(false);

  useEffect(() => {
    if (!desde || !hasta) return;
    let cancelado = false;
    (async () => {
      setCargando(true);
      const supabase = createClient();
      // Rápido: la base devuelve el ranking ya armado (migración 0018).
      const rpc = supabase.rpc.bind(supabase) as unknown as (
        fn: string,
        args: Record<string, unknown>,
      ) => PromiseLike<{ data: RankingRpc[] | null; error: unknown }>;
      const { data: armado, error } = await rpc("mas_vendidos", {
        p_desde: inicioDia(desde),
        p_hasta: finDia(hasta),
        p_orden: orden,
        p_limite: LIMITE,
      });
      if (cancelado) return;
      if (!error && armado) {
        setRanking(
          armado.map((r) => ({
            clave: r.clave,
            codigo: r.codigo,
            marca: r.marca,
            descripcion: r.descripcion,
            unidades: Number(r.unidades),
            importe: Number(r.importe),
            veces: Number(r.veces),
          })),
        );
        setCargando(false);
        return;
      }
      // Si la función todavía no existe en la base: se agrupa acá (más lento).
      const filas = await traerTodo<ItemRow>((d, h) =>
        supabase
          .from("venta_items")
          .select("codigo, descripcion, marca, cantidad, precio, ventas!inner(doc_type, creado_en)")
          .gte("ventas.creado_en", inicioDia(desde))
          .lte("ventas.creado_en", finDia(hasta))
          .order("id")
          .range(d, h) as unknown as PromiseLike<{ data: ItemRow[] | null }>,
      );
      if (cancelado) return;
      const mapa = new Map<string, Ranking>();
      for (const f of filas) {
        const esNC = f.ventas?.doc_type?.startsWith("nc_");
        const signo = esNC ? -1 : 1;
        const codigo = (f.codigo ?? "").trim();
        const marca = (f.marca ?? "").trim();
        // Sin código: se agrupa por descripción (reparaciones, servicios, etc.).
        const clave = codigo ? `${codigo.toLowerCase()}|${marca.toLowerCase()}` : `#${f.descripcion.trim().toLowerCase()}`;
        const r = mapa.get(clave) ?? { clave, codigo, descripcion: f.descripcion, marca, unidades: 0, importe: 0, veces: 0 };
        r.unidades += signo * Number(f.cantidad);
        r.importe += signo * Number(f.cantidad) * Number(f.precio);
        if (!esNC) r.veces += 1;
        mapa.set(clave, r);
      }
      setRanking([...mapa.values()].filter((r) => r.unidades > 0));
      setCargando(false);
    })();
    return () => {
      cancelado = true;
    };
  }, [desde, hasta, orden]);

  const valorDe = (r: Ranking) => (orden === "unidades" ? r.unidades : orden === "ventas" ? r.veces : r.importe);
  const ordenados = [...ranking].sort((a, b) => valorDe(b) - valorDe(a) || b.importe - a.importe);
  const visibles = verTodos ? ordenados.slice(0, LIMITE) : ordenados.slice(0, 20);
  const maximo = Math.max(1, ...visibles.map(valorDe));

  return (
    <div className="rounded-[28px] border border-border bg-surface/70 p-5 sm:p-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="titulo-display text-[24px] font-semibold text-ink">Artículos más vendidos</p>
          <p className="text-xs text-ink-faint">Según el período elegido arriba · descuenta las notas de crédito</p>
        </div>
        <div className="flex gap-1">
          {(
            [
              ["unidades", "Por unidades"],
              ["ventas", "Por ventas"],
              ["importe", "Por importe"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setOrden(id)}
              className={`rounded-full border px-3 py-1 text-xs font-medium ${
                orden === id ? "border-copper bg-copper text-white" : "border-border text-ink-soft hover:bg-bg"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {cargando ? (
        <p className="py-8 text-center text-sm text-ink-faint">Calculando…</p>
      ) : visibles.length === 0 ? (
        <p className="py-8 text-center text-sm text-ink-faint">No hay ventas en este período.</p>
      ) : (
        <>
          <div className="flex flex-col gap-1">
            {visibles.map((r, i) => {
              const valor = valorDe(r);
              return (
                <div key={r.clave} className="relative overflow-hidden rounded-2xl border border-border bg-surface px-4 py-2.5">
                  <div
                    className="absolute inset-y-0 left-0 bg-accent-soft"
                    style={{ width: `${(valor / maximo) * 100}%` }}
                    aria-hidden
                  />
                  <div className="relative flex items-center justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-ink">
                        <span className="mr-2 font-mono text-xs text-ink-faint">{i + 1}.</span>
                        {r.descripcion}
                      </p>
                      <p className="truncate text-xs text-ink-faint">
                        {r.codigo || "Sin código"}
                        {r.marca ? ` · ${r.marca}` : ""} · {r.veces} {r.veces === 1 ? "venta" : "ventas"}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-mono font-semibold text-ink">
                        {orden === "ventas"
                          ? `${r.veces} ${r.veces === 1 ? "venta" : "ventas"}`
                          : orden === "importe"
                            ? money(r.importe)
                            : `${r.unidades.toLocaleString("es-AR", { maximumFractionDigits: 2 })} u.`}
                      </p>
                      <p className="font-mono text-xs text-ink-soft">
                        {orden === "importe"
                          ? `${r.unidades.toLocaleString("es-AR", { maximumFractionDigits: 2 })} u.`
                          : money(r.importe)}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          {ordenados.length > 20 && (
            <button
              type="button"
              onClick={() => setVerTodos((v) => !v)}
              className="mt-3 w-full rounded-lg border border-border py-2 text-xs font-medium text-ink-soft hover:bg-bg"
            >
              {verTodos ? "Ver solo los 20 primeros" : `Ver más (${Math.min(ordenados.length, LIMITE)} artículos)`}
            </button>
          )}
        </>
      )}
    </div>
  );
}
