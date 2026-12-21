"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

// ---------- Instalación como app ----------

interface PromptInstalar extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let promptGuardado: PromptInstalar | null = null;
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((f) => f());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    promptGuardado = e as PromptInstalar;
    avisar();
  });
  window.addEventListener("appinstalled", () => {
    promptGuardado = null;
    avisar();
  });
}

function suscribir(f: () => void) {
  oyentes.add(f);
  return () => oyentes.delete(f);
}

function esInstalada() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function esIOS() {
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
}

// Botón "Instalar" para la barra de arriba. No aparece si ya está instalada
// o si el navegador no permite instalar.
export function BotonInstalar() {
  const hayPrompt = useSyncExternalStore(
    suscribir,
    () => !!promptGuardado,
    () => false,
  );
  const [modo, setModo] = useState<"nada" | "android" | "ios">("nada");
  const [ayudaIOS, setAyudaIOS] = useState(false);

  useEffect(() => {
    if (esInstalada()) return setModo("nada");
    setModo(esIOS() ? "ios" : "android");
  }, [hayPrompt]);

  if (modo === "nada" || (modo === "android" && !hayPrompt)) return null;

  async function instalar() {
    if (modo === "ios") return setAyudaIOS(true);
    if (!promptGuardado) return;
    await promptGuardado.prompt();
    await promptGuardado.userChoice.catch(() => null);
    promptGuardado = null;
    avisar();
  }

  return (
    <>
      <button
        onClick={instalar}
        className="flex items-center gap-1.5 rounded-full bg-ink px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" />
        </svg>
        <span className="hidden sm:inline">Instalar app</span>
        <span className="sm:hidden">Instalar</span>
      </button>
      {ayudaIOS &&
        createPortal(
          <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/45 p-3 sm:items-center" onClick={() => setAyudaIOS(false)}>
            <div className="w-full max-w-sm rounded-[22px] bg-surface p-5 shadow-lg" onClick={(e) => e.stopPropagation()}>
              <h2 className="titulo-display text-lg font-semibold text-ink">Instalar en iPhone / iPad</h2>
              <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-ink-soft">
                <li>
                  Abrí el sistema con <b>Safari</b>.
                </li>
                <li>
                  Tocá el botón <b>Compartir</b> (el cuadradito con la flecha para arriba).
                </li>
                <li>
                  Elegí <b>“Agregar a inicio”</b> y después <b>Agregar</b>.
                </li>
              </ol>
              <p className="mt-3 text-xs text-ink-faint">Queda el ícono de Peñalber en la pantalla de inicio, como cualquier app.</p>
              <button onClick={() => setAyudaIOS(false)} className="mt-4 min-h-[46px] w-full rounded-full bg-ink text-sm font-semibold text-white">
                Entendido
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

// ---------- Service worker + aviso de actualización ----------

const MI_VERSION = process.env.NEXT_PUBLIC_VERSION ?? "dev";
const CADA = 2 * 60 * 1000;

// Registra el service worker (para poder instalar) y revisa cada tanto si se publicó
// una versión nueva: en ese caso tapa la pantalla con un aviso obligatorio.
export default function AppInstalable() {
  const [hayNueva, setHayNueva] = useState(false);
  const [actualizando, setActualizando] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);

  useEffect(() => {
    // Dentro de una ventana del sistema el aviso lo muestra la pantalla principal
    if (MI_VERSION === "dev" || window.self !== window.top) return;
    let cancelado = false;
    async function revisar() {
      if (cancelado || !navigator.onLine) return;
      try {
        const r = await fetch("/api/version", { cache: "no-store" });
        if (!r.ok) return;
        const { version } = (await r.json()) as { version?: string };
        if (version && version !== "dev" && version !== MI_VERSION) setHayNueva(true);
      } catch {}
    }
    revisar();
    const id = setInterval(revisar, CADA);
    const alVolver = () => document.visibilityState === "visible" && revisar();
    document.addEventListener("visibilitychange", alVolver);
    window.addEventListener("focus", alVolver);
    window.addEventListener("online", alVolver);
    return () => {
      cancelado = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", alVolver);
      window.removeEventListener("focus", alVolver);
      window.removeEventListener("online", alVolver);
    };
  }, []);

  if (!hayNueva) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" role="alertdialog" aria-modal="true">
      <div className="w-full max-w-sm rounded-[24px] bg-surface p-6 text-center shadow-[0_18px_50px_rgba(22,22,15,0.45)]">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-accent text-2xl">⟳</div>
        <h2 className="titulo-display mt-3 text-xl font-semibold text-ink">Hay una actualización del sistema</h2>
        <p className="mt-2 text-sm text-ink-soft">
          Se publicó una versión nueva. Para seguir usando el sistema hay que actualizar. Lo que estabas cargando no se pierde.
        </p>
        <button
          autoFocus
          onClick={() => {
            setActualizando(true);
            window.location.reload();
          }}
          disabled={actualizando}
          className="mt-5 min-h-[52px] w-full rounded-full bg-ink text-base font-semibold text-white hover:opacity-90 disabled:opacity-70"
        >
          {actualizando ? "Actualizando…" : "Actualizar ahora"}
        </button>
      </div>
    </div>
  );
}
