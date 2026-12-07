"use client";

import { useEffect, useRef, useState } from "react";

function isoATexto(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1].slice(2)}` : "";
}

function formatear(digitos: string): string {
  if (digitos.length > 4) return `${digitos.slice(0, 2)}/${digitos.slice(2, 4)}/${digitos.slice(4)}`;
  if (digitos.length > 2) return `${digitos.slice(0, 2)}/${digitos.slice(2)}`;
  return digitos;
}

function textoAIso(texto: string): string | null {
  const d = texto.replace(/\D/g, "");
  if (d.length !== 6 && d.length !== 8) return null;
  const dia = Number(d.slice(0, 2));
  const mes = Number(d.slice(2, 4));
  const anio = d.length === 6 ? 2000 + Number(d.slice(4)) : Number(d.slice(4));
  const f = new Date(anio, mes - 1, dia);
  if (f.getFullYear() !== anio || f.getMonth() !== mes - 1 || f.getDate() !== dia) return null;
  return `${anio}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

// Fecha corta: se escribe "221026" y se muestra "22/10/26" (las barras se ponen solas).
// `value` y `onChange` usan formato ISO (AAAA-MM-DD), igual que un input de tipo date.
export default function FechaInput({
  value,
  onChange,
  className = "",
  placeholder = "dd/mm/aa",
}: {
  value: string;
  onChange: (iso: string) => void;
  className?: string;
  placeholder?: string;
}) {
  const [texto, setTexto] = useState(isoATexto(value));

  useEffect(() => {
    if (value !== (textoAIso(texto) ?? "")) setTexto(isoATexto(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const incompleto = texto !== "" && textoAIso(texto) === null;
  const calendario = useRef<HTMLInputElement>(null);

  const abrirCalendario = () => {
    const el = calendario.current;
    if (!el) return;
    try {
      el.showPicker();
    } catch {
      el.focus();
      el.click();
    }
  };

  return (
    <span className="relative inline-flex w-fit shrink-0 items-center" data-fecha-grupo="">
    <input
      value={texto}
      inputMode="numeric"
      placeholder={placeholder}
      maxLength={10}
      aria-invalid={incompleto}
      data-fecha=""
      onFocus={(e) => e.currentTarget.select()}
      onKeyDown={(e) => {
        if (e.key !== "Enter") return;
        // Enter confirma la fecha y pasa a la siguiente del mismo grupo (de "desde" a "hasta");
        // si era la última, termina: el filtro ya se aplicó con las fechas cargadas.
        e.preventDefault();
        const grupo = e.currentTarget.closest("[data-fecha-grupo]")?.parentElement;
        const campos = Array.from(grupo?.querySelectorAll<HTMLInputElement>("input[data-fecha]") ?? []);
        const siguiente = campos[campos.indexOf(e.currentTarget) + 1];
        if (siguiente) siguiente.focus();
        else e.currentTarget.blur();
      }}
      onChange={(e) => {
        const digitos = e.target.value.replace(/\D/g, "").slice(0, 8);
        const t = formatear(digitos);
        setTexto(t);
        onChange(textoAIso(t) ?? "");
      }}
      className={`${className} !w-[140px] !pr-10 ${incompleto ? "!border-warning" : ""}`}
    />
      {/* Botón de calendario para elegir la fecha con el mouse o el dedo */}
      <button
        type="button"
        tabIndex={-1}
        onClick={abrirCalendario}
        aria-label="Elegir la fecha en el calendario"
        title="Elegir en el calendario"
        className="absolute right-1 flex h-8 w-8 items-center justify-center rounded-md text-ink-soft transition-colors hover:bg-accent/40 hover:text-ink"
      >
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <rect x="3.5" y="5" width="17" height="15" rx="2" />
          <path d="M3.5 10h17M8 3v4M16 3v4" />
        </svg>
      </button>
      <input
        ref={calendario}
        type="date"
        tabIndex={-1}
        aria-hidden
        value={value}
        onChange={(e) => {
          setTexto(isoATexto(e.target.value));
          onChange(e.target.value);
        }}
        className="pointer-events-none absolute bottom-0 right-0 h-px w-px opacity-0"
      />
    </span>
  );
}
