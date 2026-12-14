"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  buscarArticuloExacto,
  buscarArticulosAvanzado,
  buscarArticulosParecidos,
  listarMarcasDistintas,
  listarRubrosDistintos,
} from "@/lib/articulos/search";
import { money } from "@/lib/format";
import type { Articulo } from "@/lib/articulos/types";
import FiltroMultiple from "./FiltroMultiple";
import EscanerCamara from "./EscanerCamara";

const FIELD_BASE =
  "rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-copper focus:ring-1 focus:ring-copper";

// Buscador de artículos compartido por Ventas, Presupuestos, Reparaciones,
// Presupuestos Taller, Devoluciones y la recepción de Facturas de compra:
// código y descripción son campos separados (para no mezclar resultados
// cuando el código buscado también aparece como substring en otra
// descripción) más filtros de marca y rubro, igual que en Artículos y
// Stock.
export default function BuscadorArticulos({
  onSelect,
  autoFocus,
  mostrarStock = true,
  mostrarPrecio = "minorista",
  conCamara = false,
}: {
  onSelect: (a: Articulo) => void;
  autoFocus?: boolean;
  mostrarStock?: boolean;
  mostrarPrecio?: "minorista" | "mayorista" | "ninguno";
  conCamara?: boolean;
}) {
  const [codigo, setCodigo] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [rubros, setRubros] = useState<string[]>([]);
  const [marcas, setMarcas] = useState<string[]>([]);
  const [rubrosDisponibles, setRubrosDisponibles] = useState<string[]>([]);
  const [marcasDisponibles, setMarcasDisponibles] = useState<string[]>([]);
  const [resultados, setResultados] = useState<Articulo[]>([]);
  const [sonParecidos, setSonParecidos] = useState(false);
  const codigoRef = useRef<HTMLInputElement>(null);
  const [escaneando, setEscaneando] = useState(false);
  const [avisoEscaneo, setAvisoEscaneo] = useState("");

  useEffect(() => {
    const supabase = createClient();
    Promise.all([listarRubrosDistintos(supabase), listarMarcasDistintas(supabase)]).then(([r, m]) => {
      setRubrosDisponibles(r);
      setMarcasDisponibles(m);
    });
  }, []);

  useEffect(() => {
    const t = setTimeout(async () => {
      const supabase = createClient();
      const encontrados = await buscarArticulosAvanzado(supabase, { codigo, descripcion, rubros, marcas });
      // Nada exacto: se prueba con una búsqueda que tolera errores de tipeo
      if (encontrados.length === 0 && !codigo.trim() && descripcion.trim().length >= 3) {
        const parecidos = await buscarArticulosParecidos(supabase, descripcion);
        setResultados(parecidos);
        setSonParecidos(parecidos.length > 0);
        return;
      }
      setResultados(encontrados);
      setSonParecidos(false);
    }, 250);
    return () => clearTimeout(t);
  }, [codigo, descripcion, rubros, marcas]);

  function toggleRubro(r: string) {
    setRubros((prev) => (prev.includes(r) ? prev.filter((x) => x !== r) : [...prev, r]));
  }
  function toggleMarca(m: string) {
    setMarcas((prev) => (prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]));
  }

  function seleccionar(a: Articulo) {
    onSelect(a);
    setCodigo("");
    setDescripcion("");
    setResultados([]);
    codigoRef.current?.focus();
  }

  // Pensado para el lector de código de barras: escanea, aprieta Enter (o
  // el lector lo simula) y agrega directo sin tener que tocar el mouse.
  async function agregarPorEnter() {
    if (codigo.trim()) {
      const supabase = createClient();
      const exacto = await buscarArticuloExacto(supabase, codigo.trim());
      if (exacto) return seleccionar(exacto);
    }
    if (resultados.length === 1) return seleccionar(resultados[0]);
  }

  // Lo leído con la cámara se busca como código de barras o código; si no hay uno exacto,
  // queda escrito en el buscador para elegir de la lista (p. ej. mismo código en dos marcas).
  const alEscanear = useCallback(
    async (texto: string) => {
      setEscaneando(false);
      const supabase = createClient();
      const exacto = await buscarArticuloExacto(supabase, texto);
      if (exacto) {
        setAvisoEscaneo("");
        onSelect(exacto);
        return;
      }
      setCodigo(texto);
      setAvisoEscaneo(`Se leyó "${texto}". No hay un artículo exacto con ese código: elegilo de la lista si aparece.`);
    },
    [onSelect],
  );

  return (
    <div>
      {escaneando && <EscanerCamara onCodigo={alEscanear} onClose={() => setEscaneando(false)} />}
      <div className={`grid grid-cols-1 gap-2 ${conCamara ? "sm:grid-cols-[1fr_1fr_auto]" : "sm:grid-cols-2"}`}>
        <input
          ref={codigoRef}
          autoFocus={autoFocus}
          value={codigo}
          onChange={(e) => setCodigo(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && agregarPorEnter()}
          placeholder="Buscar por código…"
          className={FIELD_BASE}
        />
        <input
          value={descripcion}
          onChange={(e) => setDescripcion(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && agregarPorEnter()}
          placeholder="Descripción, marca o rubro…"
          className={FIELD_BASE}
        />
        {conCamara && (
          <button
            type="button"
            onClick={() => {
              setAvisoEscaneo("");
              setEscaneando(true);
            }}
            aria-label="Escanear código con la cámara"
            title="Escanear código con la cámara"
            className="flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-border bg-surface px-3.5 text-sm font-medium text-ink hover:bg-bg"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M7 12h10" />
            </svg>
            <span className="sm:hidden">Escanear con la cámara</span>
          </button>
        )}
      </div>
      {avisoEscaneo && <p className="mt-2 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">{avisoEscaneo}</p>}

      <div className="mt-2 flex flex-wrap gap-2">
        <FiltroMultiple label="Marcas" opciones={marcasDisponibles} seleccion={marcas} onToggle={toggleMarca} />
        <FiltroMultiple label="Rubros" opciones={rubrosDisponibles} seleccion={rubros} onToggle={toggleRubro} />
      </div>

      {resultados.length > 0 && (
        <div className="mt-2 max-h-72 overflow-y-auto rounded-lg border border-border bg-surface shadow-sm">
          {sonParecidos && (
            <p className="border-b border-border bg-warning-soft px-3 py-1.5 text-xs font-medium text-warning">
              No encontré “{descripcion.trim()}” tal cual. ¿Quisiste decir alguno de estos?
            </p>
          )}
          {resultados.map((a) => (
            <button
              key={a.id}
              onClick={() => seleccionar(a)}
              className="flex w-full items-center justify-between border-b border-border px-3 py-2 text-left text-sm last:border-none hover:bg-bg"
            >
              <div>
                <p>{a.descripcion}</p>
                <p className="font-mono text-xs text-ink-faint">
                  {a.codigo} · {a.marca || "—"} {a.rubro ? `· ${a.rubro}` : ""}
                </p>
              </div>
              <div className="shrink-0 text-right">
                {mostrarPrecio !== "ninguno" && (
                  <p className="font-mono font-semibold">
                    {money(mostrarPrecio === "mayorista" ? a.precioMayorista : a.precioMinorista)}
                  </p>
                )}
                {mostrarStock && <p className="text-xs text-ink-faint">{a.stock} u.</p>}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
