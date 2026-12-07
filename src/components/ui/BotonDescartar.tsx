"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

// Botón chico para descartar lo que se está cargando. Siempre pide confirmación
// (para que un toque sin querer en el celular no borre nada).
export default function BotonDescartar({
  visible,
  onDescartar,
  que = "lo que estabas cargando",
  className = "",
}: {
  visible: boolean;
  onDescartar: () => void;
  que?: string;
  className?: string;
}) {
  const [preguntando, setPreguntando] = useState(false);

  useEffect(() => {
    if (!preguntando) return;
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && setPreguntando(false);
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [preguntando]);

  if (!visible) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setPreguntando(true)}
        title={`Descartar ${que}`}
        className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-xs font-medium text-ink-soft transition-[color,border-color,transform] duration-150 hover:border-danger hover:text-danger active:scale-[0.96] ${className}`}
      >
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
        Descartar
      </button>

      {preguntando &&
        createPortal(
          <div
            className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40 p-3 sm:items-center"
            onClick={() => setPreguntando(false)}
            role="dialog"
            aria-modal="true"
            aria-label="Confirmar descarte"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="descartar-caja w-full max-w-sm rounded-[22px] bg-surface p-5 shadow-[0_18px_50px_rgba(22,22,15,0.35)]"
            >
              <p className="text-base font-semibold text-ink">¿Descartar {que}?</p>
              <p className="mt-1 text-sm text-ink-soft">Se borra todo lo cargado y no se puede recuperar.</p>
              <div className="mt-5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  autoFocus
                  onClick={() => setPreguntando(false)}
                  className="min-h-[48px] rounded-full border border-border text-sm font-semibold text-ink hover:bg-bg"
                >
                  No, seguir
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPreguntando(false);
                    onDescartar();
                  }}
                  className="min-h-[48px] rounded-full bg-danger text-sm font-semibold text-white hover:brightness-95"
                >
                  Sí, descartar
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
