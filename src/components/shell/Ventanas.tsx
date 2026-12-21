"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Rol } from "@/lib/auth/types";
import { pasarBorradorAVentana } from "@/lib/borrador";
import { NAV, sectionTitle } from "@/lib/nav";
import {
  NOMBRE_VENTANA,
  borrarDatosVentana,
  clienteDeVentana,
  escucharVentanas,
  pantallasDe,
  ventanaConDatos,
  type MensajeVentana,
  type PaginaArrastrada,
} from "@/lib/ventanas";

interface Ventana {
  id: string;
  href: string;
  n: number; // para distinguir "Ventas" de "Ventas 2"
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  modo: "flotante" | "grande" | "min";
  antes: "flotante" | "grande"; // cómo estaba antes de minimizarla
}

const CLAVE = "ventanas-abiertas";
const MENU = 236; // ancho del menú
const BARRA = 60; // alto de la barra de ventanas
const MAXIMO = 8;

const titulo = (v: Ventana) => sectionTitle(v.href) + (v.n > 1 ? ` ${v.n}` : "");
const soloAdmin = (href: string) => NAV.some((g) => g.items.some((i) => i.adminOnly && i.href === href));
const topeZ = (vs: Ventana[]) => vs.reduce((m, v) => Math.max(m, v.z), 0) + 1;

// Primer número libre entre las ventanas de la misma sección
function numeroLibre(vs: Ventana[], href: string): number {
  const usados = vs.filter((v) => sectionTitle(v.href) === sectionTitle(href)).map((v) => v.n);
  let n = 1;
  while (usados.includes(n)) n++;
  return n;
}

// Que la barra de título nunca quede fuera de la pantalla
function acomodar(v: Ventana): Ventana {
  const w = Math.max(380, Math.min(v.w, window.innerWidth - MENU));
  const h = Math.max(280, Math.min(v.h, window.innerHeight - BARRA));
  return {
    ...v,
    w,
    h,
    x: Math.max(MENU, Math.min(v.x, window.innerWidth - 200)),
    y: Math.max(4, Math.min(v.y, window.innerHeight - BARRA - 48)),
  };
}

export default function Ventanas({ rol }: { rol: Rol }) {
  const [ventanas, setVentanas] = useState<Ventana[]>([]);
  const [cargado, setCargado] = useState(false);
  const [arrastrada, setArrastrada] = useState<PaginaArrastrada | null>(null);
  const [encima, setEncima] = useState(false);
  const [moviendo, setMoviendo] = useState(false);
  const [cerrando, setCerrando] = useState<Ventana | null>(null);
  const [aviso, setAviso] = useState("");
  const [clientes, setClientes] = useState<Record<string, string>>({});
  const marcos = useRef(new Map<string, HTMLIFrameElement>());

  // Las ventanas abiertas se recuerdan al recargar o actualizar el sistema
  useEffect(() => {
    const leer = () => {
      try {
        const g = JSON.parse(localStorage.getItem(CLAVE) || "[]") as Ventana[];
        if (Array.isArray(g)) setVentanas(g.map(acomodar));
      } catch {}
    };
    leer();
    setCargado(true);
    const otraPestania = (e: StorageEvent) => {
      if (e.key === CLAVE) leer();
    };
    const alCambiarTamanio = () => {
      if (window.innerWidth >= 1024) setVentanas((vs) => vs.map(acomodar));
    };
    window.addEventListener("storage", otraPestania);
    window.addEventListener("resize", alCambiarTamanio);
    return () => {
      window.removeEventListener("storage", otraPestania);
      window.removeEventListener("resize", alCambiarTamanio);
    };
  }, []);
  useEffect(() => {
    if (!cargado || moviendo) return;
    try {
      localStorage.setItem(CLAVE, JSON.stringify(ventanas));
    } catch {}
  }, [ventanas, cargado, moviendo]);

  // A quién se está atendiendo en cada ventana: se actualiza cuando la ventana guarda su borrador
  useEffect(() => {
    const leer = () => {
      const n = Object.fromEntries(ventanas.map((v) => [v.id, clienteDeVentana(v.id, v.href)]));
      setClientes((a) => (JSON.stringify(a) === JSON.stringify(n) ? a : n));
    };
    leer();
    const alGuardar = (e: StorageEvent) => {
      if (!e.key || e.key.startsWith("borrador:@")) leer();
    };
    window.addEventListener("storage", alGuardar);
    return () => window.removeEventListener("storage", alGuardar);
  }, [ventanas]);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(""), 5000);
    return () => clearTimeout(t);
  }, [aviso]);

  const cambiar = useCallback((id: string, f: (v: Ventana, vs: Ventana[]) => Partial<Ventana>) => {
    setVentanas((vs) => vs.map((v) => (v.id === id ? { ...v, ...f(v, vs) } : v)));
  }, []);
  const alFrente = useCallback((id: string) => {
    setVentanas((vs) => {
      const v = vs.find((x) => x.id === id);
      if (!v || v.z === topeZ(vs) - 1) return vs;
      return vs.map((x) => (x.id === id ? { ...x, z: topeZ(vs) } : x));
    });
  }, []);

  const cantidad = ventanas.length;
  const abrir = useCallback(
    (href: string, px?: number, py?: number) => {
      if (cantidad >= MAXIMO) {
        setAviso(`Ya hay ${MAXIMO} ventanas abiertas. Cerrá alguna para abrir otra.`);
        return;
      }
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      // Lo que se estaba haciendo de esa sección sigue en la ventana; la pantalla principal queda libre
      pasarBorradorAVentana(pantallasDe(href), id);
      setVentanas((vs) => {
        const w = Math.min(1100, Math.round((window.innerWidth - MENU) * 0.8));
        const h = Math.min(780, Math.round((window.innerHeight - BARRA) * 0.85));
        const corr = (vs.length % 5) * 28;
        const x = px !== undefined ? px - w / 2 : MENU + 40 + corr;
        const y = py !== undefined ? py - 20 : 40 + corr;
        return [
          ...vs,
          {
            id,
            href,
            n: numeroLibre(vs, href),
            w,
            h,
            // Que entre completa en la pantalla
            x: Math.max(MENU + 8, Math.min(x, window.innerWidth - w - 12)),
            y: Math.max(8, Math.min(y, window.innerHeight - BARRA - h - 8)),
            z: topeZ(vs),
            modo: "flotante",
            antes: "flotante",
          },
        ];
      });
    },
    [cantidad],
  );

  const minimizar = (id: string) =>
    cambiar(id, (v) => (v.modo === "min" ? {} : { modo: "min", antes: v.modo === "grande" ? "grande" : "flotante" }));
  const agrandar = (id: string) => cambiar(id, (v, vs) => ({ modo: v.modo === "grande" ? "flotante" : "grande", z: topeZ(vs) }));
  const verPrincipal = useCallback((soloGrandes: boolean) => {
    setVentanas((vs) =>
      vs.map((v) => {
        if (v.modo === "min" || (soloGrandes && v.modo !== "grande")) return v;
        return { ...v, antes: v.modo, modo: "min" };
      }),
    );
  }, []);

  useEffect(
    () =>
      escucharVentanas((a) => {
        if (a.t === "arrastrar") {
          setArrastrada(a.pagina);
          setEncima(false);
        } else if (a.t === "abrir") abrir(a.href);
        else verPrincipal(true);
      }),
    [abrir, verPrincipal],
  );

  // Cada ventana avisa cuando la tocan (pasa al frente) y cuando cambia de sección (cambia el título)
  useEffect(() => {
    const oir = (e: MessageEvent<MensajeVentana>) => {
      if (e.origin !== window.location.origin || !e.data?.penalber) return;
      const id = [...marcos.current].find(([, m]) => m.contentWindow === e.source)?.[0];
      if (!id) return;
      if (e.data.penalber === "foco") return alFrente(id);
      const path = e.data.path;
      if (path.startsWith("/login")) return;
      setVentanas((vs) => {
        const yo = vs.find((v) => v.id === id);
        if (!yo || sectionTitle(yo.href) === sectionTitle(path)) return vs;
        const otras = vs.filter((v) => v.id !== id);
        return vs.map((v) => (v.id === id ? { ...v, href: path, n: numeroLibre(otras, path) } : v));
      });
    };
    window.addEventListener("message", oir);
    return () => window.removeEventListener("message", oir);
  }, [alFrente]);

  function cerrar(v: Ventana) {
    setCerrando(null);
    setVentanas((vs) => vs.filter((x) => x.id !== v.id));
    marcos.current.delete(v.id);
    setTimeout(() => borrarDatosVentana(v.id), 300);
  }
  const pedirCierre = (v: Ventana) => (ventanaConDatos(v.id) ? setCerrando(v) : cerrar(v));

  // Mover (desde la barra de título) o cambiar el tamaño (desde la esquina)
  function agarrar(e: React.PointerEvent<HTMLElement>, v: Ventana, que: "mover" | "tamanio") {
    if (e.button !== 0 || v.modo !== "flotante" || (e.target as HTMLElement).closest("button")) return;
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const ox = e.clientX;
    const oy = e.clientY;
    setMoviendo(true);
    const mover = (ev: PointerEvent) => {
      const dx = ev.clientX - ox;
      const dy = ev.clientY - oy;
      cambiar(v.id, (a) => acomodar(que === "mover" ? { ...a, x: v.x + dx, y: v.y + dy } : { ...a, w: v.w + dx, h: v.h + dy }));
    };
    const soltar = () => {
      el.removeEventListener("pointermove", mover);
      el.removeEventListener("pointerup", soltar);
      el.removeEventListener("pointercancel", soltar);
      setMoviendo(false);
    };
    el.addEventListener("pointermove", mover);
    el.addEventListener("pointerup", soltar);
    el.addEventListener("pointercancel", soltar);
  }

  const visibles = ventanas.filter((v) => rol === "admin" || !soloAdmin(v.href));
  const abiertas = visibles.filter((v) => v.modo !== "min");
  const zActiva = abiertas.reduce((m, v) => Math.max(m, v.z), 0);
  const esActiva = (v: Ventana) => v.modo !== "min" && v.z === zActiva;

  return (
    <div className="hidden lg:block print:hidden">
      <div className="pointer-events-none fixed inset-0 z-[32]">
        {visibles.map((v) => (
          <section
            key={v.id}
            aria-label={`Ventana ${titulo(v)}`}
            onPointerDownCapture={() => alFrente(v.id)}
            style={
              v.modo === "grande"
                ? { left: MENU, top: 0, right: 0, bottom: BARRA, zIndex: v.z }
                : { left: v.x, top: v.y, width: v.w, height: v.h, zIndex: v.z }
            }
            className={`absolute flex flex-col overflow-hidden bg-bg ${v.modo === "min" ? "invisible" : "pointer-events-auto"} ${
              v.modo === "grande"
                ? ""
                : `rounded-[16px] border shadow-[0_18px_50px_rgba(22,22,15,0.3)] ${esActiva(v) ? "border-ink/50" : "border-border"}`
            }`}
          >
            <header
              onPointerDown={(e) => agarrar(e, v, "mover")}
              onDoubleClick={(e) => {
                if (!(e.target as HTMLElement).closest("button")) agrandar(v.id);
              }}
              className={`flex h-11 flex-shrink-0 touch-none select-none items-center gap-1 pl-4 pr-1.5 ${
                esActiva(v) ? "bg-ink text-white" : "bg-[#55544a] text-white/80"
              } ${v.modo === "flotante" ? "cursor-move" : ""}`}
            >
              <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">
                {titulo(v)}
                {clientes[v.id] && <span className="font-normal opacity-80"> · {clientes[v.id]}</span>}
              </span>
              <BotonVentana texto="Minimizar (queda abajo, no se pierde nada)" onClick={() => minimizar(v.id)}>
                <path d="M6 18h12" />
              </BotonVentana>
              <BotonVentana
                texto={v.modo === "grande" ? "Achicar" : "Poner como principal (pantalla completa)"}
                onClick={() => agrandar(v.id)}
              >
                <path d={v.modo === "grande" ? "M9 8V4h11v11h-4M4 9h11v11H4z" : "M5 5h14v14H5z"} />
              </BotonVentana>
              <BotonVentana texto="Cerrar" onClick={() => pedirCierre(v)} peligro>
                <path d="M6 6l12 12M18 6L6 18" />
              </BotonVentana>
            </header>
            <Marco
              ventana={v}
              quieto={moviendo || !!arrastrada}
              refMarco={(el) => {
                if (el) marcos.current.set(v.id, el);
              }}
            />
            {v.modo === "flotante" && (
              <span
                onPointerDown={(e) => agarrar(e, v, "tamanio")}
                title="Cambiar el tamaño"
                className="absolute bottom-0 right-0 flex h-6 w-6 cursor-nwse-resize touch-none items-end justify-end p-1 text-ink-soft"
              >
                <svg viewBox="0 0 10 10" className="h-3 w-3" stroke="currentColor" strokeWidth="1.4" aria-hidden>
                  <path d="M9 2L2 9M9 6L6 9" />
                </svg>
              </span>
            )}
          </section>
        ))}
      </div>

      {/* Zona donde se suelta una sección arrastrada desde el menú */}
      {arrastrada && (
        <div
          onDragEnter={(e) => {
            e.preventDefault();
            setEncima(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = "copy";
          }}
          onDragLeave={(e) => {
            if (e.currentTarget === e.target) setEncima(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            abrir(arrastrada.href, e.clientX, e.clientY);
            setArrastrada(null);
          }}
          style={{ left: MENU }}
          className="fixed inset-y-0 right-0 z-[60] p-4"
        >
          <div
            className={`pointer-events-none flex h-full items-center justify-center rounded-[22px] border-2 border-dashed transition-colors duration-150 ${
              encima ? "border-ink bg-accent/40" : "border-ink/40 bg-bg/60"
            }`}
          >
            <p className="rounded-full bg-ink px-5 py-3 text-sm font-semibold text-white shadow-lg">
              Soltá acá para abrir “{arrastrada.label}” en una ventana aparte
            </p>
          </div>
        </div>
      )}

      {/* Barra de ventanas abiertas */}
      {visibles.length > 0 && (
        <nav
          aria-label="Ventanas abiertas"
          style={{ left: MENU, height: BARRA }}
          className="fixed bottom-0 right-0 z-[33] flex items-center gap-2 overflow-x-auto border-t border-border bg-surface pl-4 pr-24"
        >
          <button
            type="button"
            onClick={() => verPrincipal(false)}
            title="Minimiza las ventanas y muestra la pantalla principal"
            className={`h-10 flex-shrink-0 rounded-full px-4 text-[13px] font-semibold ${
              abiertas.length === 0 ? "bg-accent text-ink" : "border border-border text-ink-soft hover:bg-bg"
            }`}
          >
            Pantalla principal
          </button>
          {visibles.map((v) => (
            <span
              key={v.id}
              className={`flex h-10 flex-shrink-0 items-center rounded-full border ${
                esActiva(v) ? "border-ink bg-ink text-white" : "border-border text-ink hover:bg-bg"
              }`}
            >
              <button
                type="button"
                onClick={() =>
                  esActiva(v)
                    ? minimizar(v.id)
                    : cambiar(v.id, (a, vs) => ({ modo: a.modo === "min" ? a.antes : a.modo, z: topeZ(vs) }))
                }
                title={clientes[v.id] ? `${titulo(v)} · ${clientes[v.id]}` : titulo(v)}
                className="h-full max-w-[230px] pl-4 pr-1.5 text-left text-[13px] font-semibold leading-tight"
              >
                <span className="block truncate">{titulo(v)}</span>
                {clientes[v.id] && <span className="block truncate text-[11px] font-medium opacity-75">{clientes[v.id]}</span>}
              </button>
              <button
                type="button"
                onClick={() => pedirCierre(v)}
                aria-label={`Cerrar ${titulo(v)}`}
                title="Cerrar"
                className="mr-1 flex h-8 w-8 items-center justify-center rounded-full hover:bg-danger hover:text-white"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-3.5 w-3.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  aria-hidden
                >
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </span>
          ))}
        </nav>
      )}

      {aviso && (
        <p
          role="status"
          className="fixed bottom-20 left-1/2 z-[70] -translate-x-1/2 rounded-full bg-ink px-5 py-3 text-sm font-medium text-white shadow-lg"
        >
          {aviso}
        </p>
      )}

      {cerrando && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar cierre"
          onClick={() => setCerrando(null)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setCerrando(null);
          }}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-3"
        >
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-[22px] bg-surface p-5 shadow-lg">
            <p className="text-base font-semibold text-ink">¿Cerrar “{titulo(cerrando)}”?</p>
            <p className="mt-1 text-sm text-ink-soft">
              Tiene cosas cargadas sin terminar y se van a borrar. Si la querés seguir después, minimizala.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button
                type="button"
                autoFocus
                onClick={() => {
                  minimizar(cerrando.id);
                  setCerrando(null);
                }}
                className="min-h-[48px] rounded-full border border-border text-sm font-semibold text-ink hover:bg-bg"
              >
                Minimizar
              </button>
              <button
                type="button"
                onClick={() => cerrar(cerrando)}
                className="min-h-[48px] rounded-full bg-danger text-sm font-semibold text-white hover:brightness-95"
              >
                Sí, cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// La dirección inicial queda fija: si cambiara, el navegador recargaría la ventana.
function Marco({
  ventana,
  quieto,
  refMarco,
}: {
  ventana: Ventana;
  quieto: boolean;
  refMarco: (el: HTMLIFrameElement | null) => void;
}) {
  const [src] = useState(ventana.href);
  return (
    <iframe
      ref={refMarco}
      name={NOMBRE_VENTANA + ventana.id}
      src={src}
      title={titulo(ventana)}
      allow="camera; clipboard-write"
      className={`min-h-0 w-full flex-1 bg-bg ${quieto ? "pointer-events-none" : ""}`}
    />
  );
}

function BotonVentana({
  texto,
  onClick,
  peligro,
  children,
}: {
  texto: string;
  onClick: () => void;
  peligro?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={texto}
      aria-label={texto}
      className={`flex h-9 w-9 items-center justify-center rounded-full ${peligro ? "hover:bg-danger" : "hover:bg-white/15"}`}
    >
      <svg
        viewBox="0 0 24 24"
        className="h-4 w-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        {children}
      </svg>
    </button>
  );
}
