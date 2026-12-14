"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { CLAVE_ESTA_PC, CLAVE_ULTIMO, descargarArchivo, generarBackup, hoyISO } from "@/lib/backup";
import { Interruptor } from "@/components/ui/Controles";

export default function CopiasView() {
  const [estaPC, setEstaPC] = useState(false);
  const [ultimo, setUltimo] = useState<string | null>(null);
  const [progreso, setProgreso] = useState("");
  const [resultado, setResultado] = useState("");
  const [errores, setErrores] = useState<string[]>([]);

  useEffect(() => {
    setEstaPC(localStorage.getItem(CLAVE_ESTA_PC) === "1");
    setUltimo(localStorage.getItem(CLAVE_ULTIMO));
  }, []);

  function cambiarEstaPC(v: boolean) {
    setEstaPC(v);
    if (v) localStorage.setItem(CLAVE_ESTA_PC, "1");
    else localStorage.removeItem(CLAVE_ESTA_PC);
  }

  async function copiarAhora() {
    setResultado("");
    setErrores([]);
    try {
      const r = await generarBackup(createClient(), (t, i, n) => setProgreso(`Copiando ${t} (${i + 1} de ${n})…`));
      descargarArchivo(r.archivo, r.nombre);
      localStorage.setItem(CLAVE_ULTIMO, hoyISO());
      setUltimo(hoyISO());
      setErrores(r.errores);
      setResultado(
        `Listo: se guardó “${r.nombre}” con ${r.filas.toLocaleString("es-AR")} registros (${(r.archivo.size / 1048576).toFixed(1)} MB).`,
      );
    } catch (e) {
      setResultado("No se pudo hacer la copia: " + ((e as Error).message ?? e));
    } finally {
      setProgreso("");
    }
  }

  const fechaUltimo = ultimo ? new Date(ultimo + "T12:00:00").toLocaleDateString("es-AR") : null;

  return (
    <div className="max-w-2xl space-y-4">
      <div className="rounded-[var(--radius-app)] border border-border bg-surface p-5">
        <h2 className="titulo-display text-lg font-semibold text-ink">Copia de seguridad</h2>
        <p className="mt-1 text-sm text-ink-soft">
          Guarda en esta PC un archivo con todos los datos del sistema: artículos, clientes, cuentas corrientes, ventas,
          presupuestos, taller, proveedores, cheques y caja. Los datos igual quedan en la nube; esto es una copia extra propia.
        </p>
        <p className="mt-2 text-sm text-ink">
          Última copia en esta PC: <b>{fechaUltimo ?? "nunca"}</b>
        </p>
        <button
          onClick={copiarAhora}
          disabled={!!progreso}
          className="mt-4 min-h-[48px] rounded-full bg-ink px-6 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
        >
          {progreso || "Hacer copia ahora"}
        </button>
        {resultado && <p className="mt-3 rounded-lg bg-success-soft px-3 py-2 text-sm text-success">{resultado}</p>}
        {errores.length > 0 && (
          <p className="mt-2 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">
            Algunas partes no se copiaron: {errores.join(" · ")}
          </p>
        )}
      </div>

      <div className="rounded-[var(--radius-app)] border border-border bg-surface p-5">
        <h2 className="titulo-display text-lg font-semibold text-ink">Copia automática todos los días</h2>
        <div className="mt-3">
          <Interruptor
            activo={estaPC}
            onChange={cambiarEstaPC}
            texto="Esta PC hace la copia automática"
            detalle="Activalo en una sola PC (la que más se usa). La primera vez que se abre el sistema cada día, la copia se guarda sola."
          />
        </div>
        <div className="mt-4 rounded-lg bg-bg p-3 text-sm text-ink-soft">
          <p className="font-semibold text-ink">Para que las copias vayan a una carpeta propia:</p>
          <ol className="mt-1 list-decimal space-y-1 pl-5">
            <li>
              Creá una carpeta, por ejemplo <b>C:\Copias Peñalber</b>.
            </li>
            <li>
              En Chrome o Edge: <b>Configuración → Descargas → Ubicación</b>, elegí esa carpeta y desactivá “Preguntar dónde
              guardar cada archivo”.
            </li>
            <li>Listo: cada día aparece un archivo nuevo “penalber-copia-AAAA-MM-DD”.</li>
          </ol>
          <p className="mt-2 text-xs">Solo funciona con un usuario administrador y si el sistema se abre ese día en esta PC.</p>
        </div>
      </div>
    </div>
  );
}
