"use client";

import { useEffect, useRef, useState } from "react";
import type { IScannerControls } from "@zxing/browser";

// Abre la cámara trasera del celular/tablet y lee códigos de barra (EAN, Code 128, etc.) o QR.
// Al leer uno llama a onCodigo y se cierra.
export default function EscanerCamara({ onCodigo, onClose }: { onCodigo: (texto: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState("");
  const listo = useRef(false);
  // La cámara se abre una sola vez aunque la pantalla de atrás se vuelva a dibujar.
  const alLeer = useRef(onCodigo);
  alLeer.current = onCodigo;

  useEffect(() => {
    let controles: IScannerControls | null = null;
    let cancelado = false;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError("Este navegador no permite usar la cámara. Probá con Chrome o Safari actualizados.");
        return;
      }
      try {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const lector = new BrowserMultiFormatReader();
        const c = await lector.decodeFromConstraints(
          { video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } } },
          video.current ?? undefined,
          (resultado) => {
            if (!resultado || listo.current) return;
            listo.current = true;
            navigator.vibrate?.(60);
            alLeer.current(resultado.getText().trim());
          },
        );
        if (cancelado) c.stop();
        else controles = c;
      } catch (e) {
        const nombre = (e as { name?: string })?.name;
        setError(
          nombre === "NotAllowedError"
            ? "No hay permiso para usar la cámara. Habilitalo en el navegador (ícono del candado junto a la dirección) y volvé a intentar."
            : nombre === "NotFoundError"
              ? "No se encontró ninguna cámara en este dispositivo."
              : "No se pudo abrir la cámara.",
        );
      }
    })();
    return () => {
      cancelado = true;
      controles?.stop();
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/85 p-4" role="dialog" aria-label="Escanear código">
      <div className="relative w-full max-w-md overflow-hidden rounded-[22px] bg-black">
        <video ref={video} className="block aspect-[4/3] w-full object-cover" muted playsInline />
        {!error && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="h-[45%] w-[80%] rounded-2xl border-2 border-accent shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
          </div>
        )}
      </div>
      <p className="mt-3 max-w-md text-center text-sm text-white/85">
        {error || "Apuntá al código de barras o QR del producto. Se agrega solo al leerlo."}
      </p>
      <button
        type="button"
        onClick={onClose}
        className="mt-4 min-h-[48px] rounded-full bg-white px-8 text-sm font-semibold text-ink"
      >
        Cancelar
      </button>
    </div>
  );
}
