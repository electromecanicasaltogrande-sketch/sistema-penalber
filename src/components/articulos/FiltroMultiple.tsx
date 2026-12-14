"use client";

import { useEffect, useMemo, useRef, useState } from "react";

const normalizar = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();

// Distancia de edición (para sugerir aunque esté mal escrito: "estarda" → "ESTRADA")
function distancia(a: string, b: string): number {
  const fila = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let previo = fila[0];
    fila[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = fila[j];
      fila[j] = Math.min(fila[j] + 1, fila[j - 1] + 1, previo + (a[i - 1] === b[j - 1] ? 0 : 1));
      previo = tmp;
    }
  }
  return fila[b.length];
}

export default function FiltroMultiple({
  label,
  opciones,
  seleccion,
  onToggle,
}: {
  label: string;
  opciones: string[];
  seleccion: string[];
  onToggle: (valor: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [texto, setTexto] = useState("");
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("click", onClickOutside);
    return () => document.removeEventListener("click", onClickOutside);
  }, []);

  useEffect(() => {
    if (open) {
      setTexto("");
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  // Lo que coincide (empieza con lo escrito primero); si no hay nada, los más parecidos
  const { lista, sonParecidos } = useMemo(() => {
    const t = normalizar(texto);
    if (!t) return { lista: opciones, sonParecidos: false };
    const empiezan: string[] = [];
    const contienen: string[] = [];
    for (const o of opciones) {
      const n = normalizar(o);
      if (n.startsWith(t)) empiezan.push(o);
      else if (n.includes(t)) contienen.push(o);
    }
    if (empiezan.length + contienen.length > 0) return { lista: [...empiezan, ...contienen], sonParecidos: false };
    const maxDist = t.length <= 4 ? 1 : t.length <= 7 ? 2 : 3;
    const parecidos = opciones
      .map((o) => {
        const n = normalizar(o);
        // compara contra el comienzo del nombre y contra cada palabra
        const candidatos = [n.slice(0, t.length), ...n.split(/\s+/)];
        return { o, d: Math.min(...candidatos.map((c) => distancia(t, c))) };
      })
      .filter((x) => x.d <= maxDist)
      .sort((a, b) => a.d - b.d)
      .slice(0, 8)
      .map((x) => x.o);
    return { lista: parecidos, sonParecidos: parecidos.length > 0 };
  }, [texto, opciones]);

  const elegidosArriba = useMemo(
    () => (texto ? lista : [...lista.filter((o) => seleccion.includes(o)), ...lista.filter((o) => !seleccion.includes(o))]),
    [lista, seleccion, texto],
  );

  return (
    <div className="relative" ref={boxRef}>
      <button
        onClick={() => setOpen((v) => !v)}
        className="rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink-soft hover:bg-bg"
      >
        {seleccion.length === 0
          ? `${label}: Todos`
          : seleccion.length === 1
            ? `${label}: ${seleccion[0]}`
            : `${label}: ${seleccion.length} seleccionados`}{" "}
        ▾
      </button>
      {open && (
        <div className="absolute left-0 top-full z-20 mt-1.5 w-64 rounded-lg border border-border bg-surface shadow-md">
          <div className="border-b border-border p-1.5">
            <input
              ref={inputRef}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setOpen(false);
                if (e.key === "Enter" && texto && elegidosArriba[0]) {
                  e.preventDefault();
                  if (!seleccion.includes(elegidosArriba[0])) onToggle(elegidosArriba[0]);
                  setTexto("");
                }
              }}
              placeholder={`Escribí para buscar ${label.toLowerCase()}…`}
              className="h-9 w-full rounded-md border border-border bg-bg px-2.5 text-sm outline-none focus:border-ink/40"
            />
          </div>
          <div className="max-h-64 overflow-y-auto p-1.5">
            {seleccion.length > 0 && !texto && (
              <button
                onClick={() => seleccion.forEach((v) => onToggle(v))}
                className="mb-1 w-full rounded-md px-2 py-1 text-left text-xs font-semibold text-copper hover:bg-bg"
              >
                Limpiar selección
              </button>
            )}
            {sonParecidos && <p className="px-2 py-1 text-xs font-medium text-warning">¿Quisiste decir…?</p>}
            {elegidosArriba.map((o) => (
              <label key={o} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-bg">
                <input type="checkbox" checked={seleccion.includes(o)} onChange={() => onToggle(o)} />
                {o}
              </label>
            ))}
            {opciones.length === 0 && <p className="px-2 py-1.5 text-xs text-ink-faint">Sin {label.toLowerCase()} todavía</p>}
            {opciones.length > 0 && elegidosArriba.length === 0 && (
              <p className="px-2 py-1.5 text-xs text-ink-faint">No hay {label.toLowerCase()} con “{texto}”</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
