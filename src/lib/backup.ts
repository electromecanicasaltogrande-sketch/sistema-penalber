import type { SupabaseClient } from "@supabase/supabase-js";
import { traerTodo } from "@/lib/supabase/traerTodo";

// Copia de seguridad completa de los datos del sistema, armada en el navegador de un
// administrador (con sus permisos) y guardada como archivo comprimido en la PC.
export const TABLAS_BACKUP = [
  "articulos",
  "clientes",
  "ventas",
  "venta_items",
  "cta_cte_comprobantes",
  "cta_cte_pagos",
  "cta_cte_pago_aplicaciones",
  "presupuestos_venta",
  "presupuesto_venta_items",
  "presupuesto_config",
  "reparaciones",
  "reparacion_items",
  "presupuestos_taller",
  "presupuesto_taller_items",
  "devoluciones",
  "proveedores",
  "facturas_compra",
  "factura_compra_items",
  "cheques",
  "cajas",
  "caja_movimientos",
  "caja_arqueos",
  "caja_ajustes",
  "perfiles",
] as const;

export const CLAVE_ESTA_PC = "backup:esta-pc";
export const CLAVE_ULTIMO = "backup:ultimo";

export const hoyISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export async function generarBackup(
  supabase: SupabaseClient,
  onProgreso?: (tabla: string, i: number, total: number) => void,
): Promise<{ archivo: Blob; nombre: string; filas: number; errores: string[] }> {
  const datos: Record<string, unknown[]> = {};
  const errores: string[] = [];
  let filas = 0;
  for (let i = 0; i < TABLAS_BACKUP.length; i++) {
    const t = TABLAS_BACKUP[i];
    onProgreso?.(t, i, TABLAS_BACKUP.length);
    let fallo = "";
    const rows = await traerTodo<Record<string, unknown>>(async (a, b) => {
      const r = await supabase.from(t).select("*").range(a, b);
      if (r.error) fallo = r.error.message;
      return r;
    });
    if (fallo) errores.push(`${t}: ${fallo}`);
    datos[t] = rows;
    filas += rows.length;
  }
  const contenido = JSON.stringify({ sistema: "Peñalber", generado: new Date().toISOString(), tablas: datos });
  let archivo: Blob = new Blob([contenido], { type: "application/json" });
  let nombre = `penalber-copia-${hoyISO()}.json`;
  if (typeof CompressionStream !== "undefined") {
    const comprimido = archivo.stream().pipeThrough(new CompressionStream("gzip"));
    archivo = await new Response(comprimido).blob();
    nombre += ".gz";
  }
  return { archivo, nombre, filas, errores };
}

export function descargarArchivo(archivo: Blob, nombre: string) {
  const url = URL.createObjectURL(archivo);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
