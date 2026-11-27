"use client";

import { useRef, useState } from "react";
import type { FacturaLeidaIA } from "@/app/api/ia/leer-factura/route";

// Achica la foto antes de mandarla (las fotos del celular pesan 5-10 MB y el
// servidor acepta hasta 4 MB). 2000 px de lado alcanzan para leer una factura.
async function prepararArchivo(archivo: File): Promise<Blob> {
  if (archivo.type === "application/pdf") return archivo;
  const bitmap = await createImageBitmap(archivo);
  const escala = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * escala);
  canvas.height = Math.round(bitmap.height * escala);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("No se pudo procesar la foto"))), "image/jpeg", 0.85),
  );
}

export default function LeerFacturaFoto({ onLeida }: { onLeida: (f: FacturaLeidaIA) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [leyendo, setLeyendo] = useState(false);
  const [error, setError] = useState("");

  async function procesar(archivo: File) {
    setError("");
    setLeyendo(true);
    try {
      const blob = await prepararArchivo(archivo);
      const form = new FormData();
      form.append("archivo", blob, archivo.type === "application/pdf" ? archivo.name : "factura.jpg");
      const res = await fetch("/api/ia/leer-factura", { method: "POST", body: form });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) return setError(json.error ?? "No se pudo leer el comprobante.");
      onLeida(json.factura as FacturaLeidaIA);
    } catch {
      setError("No se pudo leer el comprobante. Revisá la conexión y probá de nuevo.");
    } finally {
      setLeyendo(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div>
      <input
        ref={input}
        type="file"
        accept="image/*,application/pdf"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) procesar(f);
        }}
      />
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={leyendo}
        className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-copper bg-copper-soft px-4 py-2.5 text-sm font-semibold text-copper-dark transition-transform active:scale-[0.98] disabled:opacity-60"
      >
        {leyendo ? "Leyendo el comprobante…" : "📷 Cargar desde foto o PDF"}
      </button>
      {leyendo && <p className="mt-1 text-center text-[11px] text-ink-faint">Puede tardar unos segundos.</p>}
      {error && <p className="mt-1.5 rounded-lg bg-danger-soft px-3 py-2 text-xs font-medium text-danger">{error}</p>}
    </div>
  );
}
