"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { CLAVE_ESTA_PC, CLAVE_ULTIMO, descargarArchivo, generarBackup, hoyISO } from "@/lib/backup";

// En la PC elegida para las copias, la primera vez que se abre el sistema cada día
// se arma la copia de seguridad y se guarda sola en la carpeta de descargas.
export default function BackupAutomatico() {
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    if (localStorage.getItem(CLAVE_ESTA_PC) !== "1") return;
    if (localStorage.getItem(CLAVE_ULTIMO) === hoyISO()) return;
    let cancelado = false;
    const t = setTimeout(async () => {
      // Evita que dos pestañas abiertas hagan la copia a la vez
      const lock = "backup:en-curso";
      const enCurso = Number(localStorage.getItem(lock) || 0);
      if (Date.now() - enCurso < 5 * 60_000) return;
      localStorage.setItem(lock, String(Date.now()));
      try {
        setAviso("Haciendo la copia de seguridad del día…");
        const r = await generarBackup(createClient());
        if (cancelado) return;
        descargarArchivo(r.archivo, r.nombre);
        localStorage.setItem(CLAVE_ULTIMO, hoyISO());
        setAviso(
          r.errores.length
            ? "Copia guardada, con algunos errores (ver Copias de seguridad)."
            : "Copia de seguridad del día guardada ✓",
        );
      } catch {
        setAviso("No se pudo hacer la copia de seguridad del día. Probá desde Copias de seguridad.");
      } finally {
        localStorage.removeItem(lock);
        setTimeout(() => setAviso(""), 6000);
      }
    }, 8000);
    return () => {
      cancelado = true;
      clearTimeout(t);
    };
  }, []);

  if (!aviso) return null;
  return (
    <div className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink px-4 py-2.5 text-sm font-medium text-white shadow-lg">
      {aviso}
    </div>
  );
}
