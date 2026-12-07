"use client";

import { useEffect, useRef, useState } from "react";

// Campo de cantidad con botones − y + para usar con el mouse o el dedo.
// Mantener apretado un botón sigue sumando/restando (cada vez más rápido).
// También se puede escribir el número y usar las flechas ↑ ↓ del teclado o la ruedita del mouse.
export default function Cantidad({
  value,
  onChange,
  min = 1,
  max,
  step = 1,
  size = "md",
  className = "",
  ariaLabel = "Cantidad",
}: {
  value: number | string;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  step?: number;
  size?: "sm" | "md";
  className?: string;
  ariaLabel?: string;
}) {
  const num = Number(String(value).replace(",", ".")) || 0;
  const [texto, setTexto] = useState(String(value));
  const editando = useRef(false);
  const valorRef = useRef(num);
  valorRef.current = num;
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!editando.current) setTexto(String(value));
  }, [value]);

  const limitar = (n: number) => {
    let r = Math.round(n * 1000) / 1000;
    if (r < min) r = min;
    if (max !== undefined && r > max) r = max;
    return r;
  };
  const sumar = (d: number) => {
    const n = limitar(valorRef.current + d);
    valorRef.current = n;
    onChange(n);
  };

  const parar = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
  };
  const empezar = (d: number) => {
    sumar(d);
    let espera = 380;
    const repetir = () => {
      sumar(d);
      espera = Math.max(50, espera * 0.8);
      timer.current = window.setTimeout(repetir, espera);
    };
    timer.current = window.setTimeout(repetir, espera);
  };
  useEffect(() => {
    // Por si se suelta el botón fuera de la pantalla.
    window.addEventListener("pointerup", parar);
    window.addEventListener("blur", parar);
    return () => {
      parar();
      window.removeEventListener("pointerup", parar);
      window.removeEventListener("blur", parar);
    };
  }, []);

  const alto = size === "sm" ? "h-9" : "h-11";
  const boton = `flex ${alto} w-9 shrink-0 select-none items-center justify-center text-lg font-semibold text-ink transition-colors hover:bg-accent/40 active:bg-accent disabled:opacity-30 disabled:hover:bg-transparent touch-manipulation`;

  // Función (no componente) para que el botón no se vuelva a crear mientras se mantiene apretado.
  const btn = (d: number, label: string, children: React.ReactNode) => (
    <button
      type="button"
      tabIndex={-1}
      aria-label={label}
      disabled={d < 0 ? num <= min : max !== undefined && num >= max}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        empezar(d);
      }}
      onPointerUp={parar}
      onPointerLeave={parar}
      onPointerCancel={parar}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && sumar(d)}
      className={boton}
    >
      {children}
    </button>
  );

  return (
    <div
      className={`inline-flex w-fit shrink-0 items-stretch overflow-hidden rounded-full border border-border bg-surface ${className}`}
      onWheel={(e) => {
        if (document.activeElement !== e.currentTarget.querySelector("input")) return;
        sumar(e.deltaY < 0 ? step : -step);
      }}
    >
      {btn(-step, "Restar uno", "−")}
      <input
        inputMode="decimal"
        aria-label={ariaLabel}
        value={texto}
        onFocus={(e) => {
          editando.current = true;
          e.currentTarget.select();
        }}
        onChange={(e) => {
          setTexto(e.target.value);
          const n = Number(e.target.value.replace(",", "."));
          if (e.target.value.trim() !== "" && !Number.isNaN(n)) onChange(limitar(n));
        }}
        onBlur={() => {
          editando.current = false;
          setTexto(String(limitar(valorRef.current)));
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp") {
            e.preventDefault();
            sumar(step);
            setTexto(String(valorRef.current));
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            sumar(-step);
            setTexto(String(valorRef.current));
          }
        }}
        className={`${alto} w-12 min-w-0 border-x border-border bg-transparent text-center font-mono text-sm font-semibold text-ink outline-none focus:bg-accent/15`}
      />
      {btn(step, "Sumar uno", "+")}
    </div>
  );
}
