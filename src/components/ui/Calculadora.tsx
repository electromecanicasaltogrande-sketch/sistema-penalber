"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { inicial, pantalla, reducir, formatear, aTexto, type Accion, type CalcState } from "@/lib/calculadora";

// Calculadora flotante, siempre a mano: botón abajo a la derecha o tecla Shift (sola)
// (cuando no se está escribiendo en un campo). Funciona como la calculadora "Estándar" de Windows.

const CLAVE = "calculadora-v1";

type Tecla = { label: React.ReactNode; accion: Accion; tipo?: "num" | "op" | "igual" | "fn"; aria?: string };

const TECLAS: Tecla[] = [
  { label: "%", accion: { t: "pct" }, aria: "Porcentaje" },
  { label: "CE", accion: { t: "ce" }, aria: "Borrar entrada" },
  { label: "C", accion: { t: "c" }, aria: "Borrar todo" },
  { label: "⌫", accion: { t: "borrar" }, aria: "Borrar último dígito" },
  { label: <span>¹/<i>x</i></span>, accion: { t: "inv" }, aria: "Uno dividido x" },
  { label: <span><i>x</i>²</span>, accion: { t: "cuad" }, aria: "Al cuadrado" },
  { label: <span>²√<i>x</i></span>, accion: { t: "raiz" }, aria: "Raíz cuadrada" },
  { label: "÷", accion: { t: "op", op: "÷" }, tipo: "op", aria: "Dividir" },
  { label: "7", accion: { t: "dig", d: "7" }, tipo: "num" },
  { label: "8", accion: { t: "dig", d: "8" }, tipo: "num" },
  { label: "9", accion: { t: "dig", d: "9" }, tipo: "num" },
  { label: "×", accion: { t: "op", op: "×" }, tipo: "op", aria: "Multiplicar" },
  { label: "4", accion: { t: "dig", d: "4" }, tipo: "num" },
  { label: "5", accion: { t: "dig", d: "5" }, tipo: "num" },
  { label: "6", accion: { t: "dig", d: "6" }, tipo: "num" },
  { label: "−", accion: { t: "op", op: "-" }, tipo: "op", aria: "Restar" },
  { label: "1", accion: { t: "dig", d: "1" }, tipo: "num" },
  { label: "2", accion: { t: "dig", d: "2" }, tipo: "num" },
  { label: "3", accion: { t: "dig", d: "3" }, tipo: "num" },
  { label: "+", accion: { t: "op", op: "+" }, tipo: "op", aria: "Sumar" },
  { label: "+/−", accion: { t: "neg" }, tipo: "num", aria: "Cambiar signo" },
  { label: "0", accion: { t: "dig", d: "0" }, tipo: "num" },
  { label: ",", accion: { t: "coma" }, tipo: "num", aria: "Coma decimal" },
  { label: "=", accion: { t: "igual" }, tipo: "igual", aria: "Igual" },
];

function teclaAAccion(e: KeyboardEvent): Accion | null {
  const k = e.key;
  if (/^[0-9]$/.test(k)) return { t: "dig", d: k };
  if (k === "," || k === "." || k === "Decimal") return { t: "coma" };
  if (k === "+") return { t: "op", op: "+" };
  if (k === "-") return { t: "op", op: "-" };
  if (k === "*" || k === "x" || k === "X") return { t: "op", op: "×" };
  if (k === "/") return { t: "op", op: "÷" };
  if (k === "Enter" || k === "=") return { t: "igual" };
  if (k === "Backspace") return { t: "borrar" };
  if (k === "Delete") return { t: "ce" };
  if (k === "%") return { t: "pct" };
  if (k === "@") return { t: "raiz" };
  if (k === "q" || k === "Q") return { t: "cuad" };
  if (k === "r" || k === "R") return { t: "inv" };
  if (k === "F9") return { t: "neg" };
  return null;
}

const esCampoDeTexto = (el: Element | null) =>
  !!el &&
  (el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement ||
    (el instanceof HTMLInputElement && !["button", "submit", "checkbox", "radio", "reset", "file", "range", "color"].includes(el.type)) ||
    (el as HTMLElement).isContentEditable);

// Escribe un valor en un input controlado por React como si lo hubiera tipeado el usuario.
function ponerEnCampo(el: HTMLInputElement, valor: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setter?.call(el, valor);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.focus();
}

// sinBoton: dentro de una ventana se abre solo con Shift
export default function Calculadora({ sinBoton = false }: { sinBoton?: boolean }) {
  const [s, dispatch] = useReducer(reducir, undefined, () => inicial());
  const [abierta, setAbierta] = useState(false);
  const [vista, setVista] = useState<"calc" | "historial" | "memoria">("calc");
  const [copiado, setCopiado] = useState(false);
  const [apretada, setApretada] = useState<string | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const campoPrevio = useRef<HTMLInputElement | null>(null);
  const cargado = useRef(false);

  // Historial y memoria quedan guardados en este equipo
  useEffect(() => {
    try {
      const g = JSON.parse(localStorage.getItem(CLAVE) || "null") as Pick<CalcState, "historial" | "memoria"> | null;
      if (g) dispatch({ t: "cargar", historial: g.historial ?? [], memoria: g.memoria ?? [] });
    } catch {}
    cargado.current = true;
  }, []);
  const historial = s.historial;

  useEffect(() => {
    if (!cargado.current) return;
    try {
      localStorage.setItem(CLAVE, JSON.stringify({ historial: s.historial.slice(0, 30), memoria: s.memoria }));
    } catch {}
  }, [s.historial, s.memoria]);

  const abrir = useCallback(() => {
    const act = document.activeElement;
    campoPrevio.current =
      act instanceof HTMLInputElement && !panel.current?.contains(act) && esCampoDeTexto(act) ? act : campoPrevio.current;
    setAbierta(true);
  }, []);
  const cerrar = useCallback(() => setAbierta(false), []);

  useEffect(() => {
    if (abierta) requestAnimationFrame(() => panel.current?.focus());
  }, [abierta]);

  // Recordar el último campo numérico donde estuvo el usuario, para "Llevar al campo".
  useEffect(() => {
    const alEnfocar = (e: FocusEvent) => {
      const el = e.target;
      if (el instanceof HTMLInputElement && esCampoDeTexto(el) && !panel.current?.contains(el)) campoPrevio.current = el;
    };
    document.addEventListener("focusin", alEnfocar);
    return () => document.removeEventListener("focusin", alEnfocar);
  }, []);

  const pulsar = useCallback((a: Accion, id?: string) => {
    dispatch(a);
    setCopiado(false);
    if (id) {
      setApretada(id);
      window.setTimeout(() => setApretada((x) => (x === id ? null : x)), 110);
    }
  }, []);

  // Shift solo (apretar y soltar sin otra tecla) abre/cierra la calculadora.
  // Si se usa Shift para una mayúscula o un símbolo, no hace nada.
  const shiftSolo = useRef<number | null>(null);
  useEffect(() => {
    const abajo = (e: KeyboardEvent) => {
      if (e.key === "Shift") {
        shiftSolo.current = !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey ? Date.now() : null;
      } else {
        shiftSolo.current = null;
      }
    };
    const arriba = (e: KeyboardEvent) => {
      if (e.key !== "Shift") return;
      const t = shiftSolo.current;
      shiftSolo.current = null;
      if (t === null || Date.now() - t > 600) return;
      if (abierta) {
        const dentro = !!panel.current && panel.current.contains(document.activeElement);
        cerrar();
        if (dentro) campoPrevio.current?.focus();
      } else {
        abrir();
      }
    };
    const cancelar = () => (shiftSolo.current = null);
    window.addEventListener("keydown", abajo, true);
    window.addEventListener("keyup", arriba, true);
    window.addEventListener("pointerdown", cancelar, true);
    window.addEventListener("blur", cancelar);
    return () => {
      window.removeEventListener("keydown", abajo, true);
      window.removeEventListener("keyup", arriba, true);
      window.removeEventListener("pointerdown", cancelar, true);
      window.removeEventListener("blur", cancelar);
    };
  });

  // Con la calculadora abierta, las teclas van a la calculadora
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const dentro = !!panel.current && panel.current.contains(document.activeElement);
      if (!abierta) return;
      // Si el usuario está escribiendo en otro campo, no le robamos las teclas
      if (!dentro && esCampoDeTexto(document.activeElement)) return;
      if (e.key === "Escape") {
        e.preventDefault();
        cerrar();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === "c" || e.key === "C")) {
        e.preventDefault();
        copiar();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const a = teclaAAccion(e);
      if (a) {
        e.preventDefault();
        const id =
          a.t === "dig" ? a.d : a.t === "op" ? a.op : a.t === "igual" ? "=" : a.t === "coma" ? "," : a.t === "borrar" ? "⌫" : a.t;
        pulsar(a, id);
      }
    };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  });

  const valorPlano = () => (s.error ? "" : aTexto(Number(s.entrada)));
  function copiar() {
    const v = formatear(valorPlano());
    if (!v) return;
    navigator.clipboard?.writeText(v).then(() => setCopiado(true)).catch(() => {});
  }
  function llevarAlCampo() {
    const el = campoPrevio.current;
    if (!el || !document.body.contains(el) || s.error) return;
    const v = valorPlano();
    ponerEnCampo(el, v);
    setAbierta(false);
  }

  const texto = pantalla(s);
  const largo = texto.length;
  const tamFuente = s.error ? "text-[22px]" : largo > 18 ? "text-[24px]" : largo > 14 ? "text-[30px]" : largo > 11 ? "text-[36px]" : "text-[44px]";
  const hayCampo = !!campoPrevio.current && typeof document !== "undefined" && document.body.contains(campoPrevio.current);

  return (
    <>
      <button
        type="button"
        onClick={() => (abierta ? cerrar() : abrir())}
        aria-label={abierta ? "Cerrar calculadora" : "Abrir calculadora (Shift)"}
        aria-expanded={abierta}
        title="Calculadora (Shift)"
        className={`${sinBoton && !abierta ? "hidden" : "flex"} print:hidden fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-[45] h-14 w-14 items-center justify-center rounded-full shadow-[0_8px_24px_rgba(22,22,15,0.28)] transition-[transform,background-color] duration-150 active:scale-[0.94] sm:h-[52px] sm:w-[52px] ${
          abierta ? "bg-accent text-ink" : "bg-ink text-white hover:scale-[1.04]"
        }`}
      >
        {abierta ? (
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <rect x="5" y="2.5" width="14" height="19" rx="2.5" />
            <path d="M8 6.5h8M8.5 11h.01M12 11h.01M15.5 11h.01M8.5 14.5h.01M12 14.5h.01M15.5 14.5h.01M8.5 18h.01M12 18h.01M15.5 18h.01" />
          </svg>
        )}
      </button>

      {abierta && (
        <div
          className="print:hidden fixed inset-0 z-[44] bg-black/30 sm:hidden"
          onClick={cerrar}
          aria-hidden
        />
      )}

      <div
        ref={panel}
        tabIndex={-1}
        role="region"
        aria-label="Calculadora"
        className={`calc-panel print:hidden fixed z-[46] flex flex-col bg-[#f3f1ec] text-ink shadow-[0_18px_50px_rgba(22,22,15,0.35)] outline-none
          inset-x-0 bottom-0 max-h-[92dvh] rounded-t-[22px] pb-[max(0.75rem,env(safe-area-inset-bottom))]
          sm:inset-x-auto sm:bottom-[84px] sm:right-4 sm:max-h-[calc(100dvh-100px)] sm:w-[340px] sm:overflow-y-auto sm:rounded-[18px] sm:pb-2
          ${abierta ? "calc-abierta" : "calc-cerrada"}`}
        aria-hidden={!abierta}
      >
        <div className="flex items-center justify-between px-3 pt-2.5">
          <div className="flex gap-1">
            {(["calc", "historial", "memoria"] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setVista(v)}
                className={`min-h-[34px] rounded-full px-3 text-xs font-semibold transition-colors ${
                  vista === v ? "bg-ink text-white" : "text-ink-soft hover:bg-black/[0.06]"
                }`}
              >
                {v === "calc" ? "Estándar" : v === "historial" ? "Historial" : "Memoria"}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={cerrar}
            aria-label="Cerrar calculadora"
            className="flex h-9 w-9 items-center justify-center rounded-full text-ink-soft hover:bg-black/[0.06]"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        {/* Pantalla */}
        <div className="px-4 pb-1 pt-2 text-right">
          <p className="min-h-[20px] truncate text-[13px] text-ink-faint" aria-live="polite">{s.expr || " "}</p>
          <p className={`select-all truncate font-semibold tabular-nums leading-tight tracking-tight ${tamFuente}`} aria-live="polite">
            {texto}
          </p>
        </div>

        <div className="flex items-center justify-end gap-1.5 px-3 pb-1.5">
          <button type="button" onClick={copiar} className="min-h-[32px] rounded-full px-3 text-xs font-medium text-ink-soft hover:bg-black/[0.06]">
            {copiado ? "¡Copiado!" : "Copiar"}
          </button>
          {hayCampo && (
            <button
              type="button"
              onClick={llevarAlCampo}
              title="Escribe el resultado en el último campo donde estabas"
              className="min-h-[32px] rounded-full bg-accent px-3 text-xs font-semibold text-ink hover:brightness-95"
            >
              Llevar al campo
            </button>
          )}
        </div>

        {vista === "calc" && (
          <>
            {/* Memoria */}
            <div className="grid grid-cols-5 gap-1 px-2 pb-1">
              {(
                [
                  ["MC", { t: "mc" }, "Borrar memoria"],
                  ["MR", { t: "mr" }, "Recuperar memoria"],
                  ["M+", { t: "mmas" }, "Sumar a memoria"],
                  ["M−", { t: "mmenos" }, "Restar de memoria"],
                  ["MS", { t: "ms" }, "Guardar en memoria"],
                ] as [string, Accion, string][]
              ).map(([l, a, aria]) => {
                const sinMem = (l === "MC" || l === "MR") && s.memoria.length === 0;
                return (
                  <button
                    key={l}
                    type="button"
                    disabled={sinMem}
                    aria-label={aria}
                    onClick={() => pulsar(a)}
                    className="min-h-[32px] rounded-md text-xs font-semibold text-ink-soft hover:bg-black/[0.06] disabled:opacity-30"
                  >
                    {l}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-4 gap-[3px] px-2 pb-1">
              {TECLAS.map((t, i) => {
                const id =
                  t.accion.t === "dig"
                    ? t.accion.d
                    : t.accion.t === "op"
                      ? t.accion.op
                      : t.accion.t === "igual"
                        ? "="
                        : t.accion.t === "coma"
                          ? ","
                          : t.accion.t === "borrar"
                            ? "⌫"
                            : t.accion.t;
                const estilo =
                  t.tipo === "igual"
                    ? "bg-ink text-white hover:bg-ink/90 text-xl"
                    : t.tipo === "num"
                      ? "bg-white hover:bg-white/60 text-lg font-semibold"
                      : t.tipo === "op"
                        ? "bg-white/55 hover:bg-white text-xl"
                        : "bg-white/55 hover:bg-white text-[15px]";
                return (
                  <button
                    key={i}
                    type="button"
                    aria-label={t.aria ?? String(t.label)}
                    onClick={() => pulsar(t.accion, id)}
                    className={`calc-tecla flex h-[52px] select-none items-center justify-center rounded-md touch-manipulation sm:h-[46px] ${estilo} ${
                      apretada === id ? "calc-apretada" : ""
                    } ${t.tipo === "op" && s.op === (t.accion as { op?: string }).op && s.nueva ? "ring-2 ring-inset ring-accent" : ""}`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </>
        )}

        {vista === "historial" && (
          <div className="flex min-h-[340px] flex-col px-2 pb-1">
            <div className="flex-1 overflow-y-auto">
              {historial.length === 0 ? (
                <p className="px-2 py-6 text-sm text-ink-faint">Todavía no hay historial.</p>
              ) : (
                historial.map((h, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      pulsar({ t: "set", valor: Number(h.resultado.replace(/\./g, "").replace(",", ".")) });
                      setVista("calc");
                    }}
                    className="block w-full rounded-lg px-3 py-2 text-right hover:bg-black/[0.06]"
                  >
                    <span className="block text-xs text-ink-faint">{h.expr}</span>
                    <span className="block text-xl font-semibold tabular-nums">{h.resultado}</span>
                  </button>
                ))
              )}
            </div>
            {historial.length > 0 && (
              <button
                type="button"
                onClick={() => pulsar({ t: "limpiarHistorial" })}
                className="mt-1 self-end rounded-full px-3 py-2 text-xs font-medium text-danger hover:bg-danger/10"
              >
                Borrar historial
              </button>
            )}
          </div>
        )}

        {vista === "memoria" && (
          <div className="flex min-h-[340px] flex-col px-2 pb-1">
            <div className="flex-1 overflow-y-auto">
              {s.memoria.length === 0 ? (
                <p className="px-2 py-6 text-sm text-ink-faint">No hay nada guardado en la memoria. Usá MS para guardar el número.</p>
              ) : (
                s.memoria.map((m, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      pulsar({ t: "set", valor: m });
                      setVista("calc");
                    }}
                    className="block w-full rounded-lg px-3 py-2 text-right text-xl font-semibold tabular-nums hover:bg-black/[0.06]"
                  >
                    {formatear(aTexto(m))}
                  </button>
                ))
              )}
            </div>
            {s.memoria.length > 0 && (
              <button
                type="button"
                onClick={() => pulsar({ t: "mc" })}
                className="mt-1 self-end rounded-full px-3 py-2 text-xs font-medium text-danger hover:bg-danger/10"
              >
                Borrar memoria
              </button>
            )}
          </div>
        )}

        <p className="hidden px-4 pt-1 text-[11px] text-ink-faint sm:block">
          Shift abre y cierra · Esc cierra · Supr = CE · Ctrl+C copia
        </p>
      </div>
    </>
  );
}
