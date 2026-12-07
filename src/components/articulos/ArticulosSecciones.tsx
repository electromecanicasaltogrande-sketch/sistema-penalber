"use client";

import { useState } from "react";
import { useGuardado } from "@/lib/borrador";
import type { Articulo } from "@/lib/articulos/types";
import ArticulosView from "./ArticulosView";
import AgregarProductoTab from "./AgregarProductoTab";
import ImportarExcelTab from "./ImportarExcelTab";

type Tab = "articulos" | "agregar" | "importar";

// Inventario: el listado de artículos, el alta de un producto y la importación de listas de precios.
export default function ArticulosSecciones({
  initialArticulos,
  initialTotal,
  esAdmin,
}: {
  initialArticulos: Articulo[];
  initialTotal: number;
  esAdmin: boolean;
}) {
  const [tab, setTab] = useGuardado<Tab>("articulos:pestaña", "articulos");

  // El mostrador solo consulta: no ve las pestañas para cargar o importar artículos.
  if (!esAdmin) return <ArticulosView initialArticulos={initialArticulos} initialTotal={initialTotal} puedeEditar={false} />;

  return (
    <div>
      <div className="mb-4 flex gap-1 border-b border-border">
        {(
          [
            ["articulos", "Artículos y stock"],
            ["agregar", "Agregar producto"],
            ["importar", "Importar lista Excel"],
          ] as [Tab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`-mb-px border-b-2 px-4 py-2.5 text-sm font-medium ${
              tab === id ? "border-copper text-ink" : "border-transparent text-ink-faint hover:text-ink-soft"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* El listado queda montado para no perder búsqueda y filtros al cambiar de pestaña. */}
      <div className={tab === "articulos" ? "" : "hidden"}>
        <ArticulosView initialArticulos={initialArticulos} initialTotal={initialTotal} puedeEditar />
      </div>
      {tab === "agregar" && <AgregarProductoTab onCreado={() => {}} />}
      {tab === "importar" && <ImportarExcelTab />}
    </div>
  );
}
