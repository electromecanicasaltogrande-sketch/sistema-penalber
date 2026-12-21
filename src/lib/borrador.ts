"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { prefijoBorrador } from "./ventanas";

// "Borradores": lo que se está cargando en una pantalla (carrito, cliente, formulario de pago…)
// queda guardado en este equipo, así al ir a otra sección y volver sigue todo como estaba.
// Se borra con el botón "Descartar" (descartarBorrador) o cuando la operación se termina.

// Cada ventana del sistema tiene sus propios borradores
const PREFIJO = prefijoBorrador();
const EVENTO = "borrador-descartar";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

export function useGuardado<T>(clave: string, inicial: T): [T, Dispatch<SetStateAction<T>>] {
  const [valor, setValor] = useState<T>(inicial);
  const inicialRef = useRef(inicial);
  const cargado = useRef(false);
  const claveRef = useRef(clave);
  const saltar = useRef(false);

  // Leer lo guardado antes de pintar la pantalla (sin parpadeo)
  useIsoLayoutEffect(() => {
    claveRef.current = clave;
    cargado.current = false;
    try {
      const g = localStorage.getItem(PREFIJO + clave);
      setValor(g !== null ? (JSON.parse(g) as T) : inicialRef.current);
    } catch {
      setValor(inicialRef.current);
    }
    cargado.current = true;
    saltar.current = true; // el primer guardado vería el valor viejo: se saltea
  }, [clave]);

  useEffect(() => {
    if (!cargado.current || claveRef.current !== clave) return;
    if (saltar.current) {
      saltar.current = false;
      return;
    }
    try {
      const esInicial = JSON.stringify(valor) === JSON.stringify(inicialRef.current);
      if (esInicial) localStorage.removeItem(PREFIJO + clave);
      else localStorage.setItem(PREFIJO + clave, JSON.stringify(valor));
    } catch {}
  }, [clave, valor]);

  // Descartar desde el botón: vuelve al valor inicial
  useEffect(() => {
    const alDescartar = (e: Event) => {
      const pref = (e as CustomEvent<string>).detail;
      if (clave === pref || clave.startsWith(pref + ":")) setValor(inicialRef.current);
    };
    window.addEventListener(EVENTO, alDescartar);
    return () => window.removeEventListener(EVENTO, alDescartar);
  }, [clave]);

  return [valor, setValor];
}

// Borra todo lo guardado de una pantalla (p. ej. "ventas") y la deja en blanco.
export function descartarBorrador(pantalla: string) {
  try {
    const borrar: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k === PREFIJO + pantalla || k.startsWith(PREFIJO + pantalla + ":"))) borrar.push(k);
    }
    borrar.forEach((k) => localStorage.removeItem(k));
  } catch {}
  window.dispatchEvent(new CustomEvent(EVENTO, { detail: pantalla }));
}

// Pasa lo que se estaba cargando acá a una ventana recién creada, y deja esta pantalla en blanco.
export function pasarBorradorAVentana(pantallas: string[], idVentana: string) {
  const destino = prefijoBorrador(idVentana);
  for (const p of pantallas) {
    try {
      const claves = Object.keys(localStorage).filter((k) => k.startsWith(`${PREFIJO}${p}:`));
      for (const k of claves) localStorage.setItem(destino + k.slice(PREFIJO.length), localStorage.getItem(k)!);
    } catch {
      continue; // si no se pudo copiar, no se borra nada
    }
    descartarBorrador(p);
  }
}

export function useDescartar(pantalla: string) {
  return useCallback(() => descartarBorrador(pantalla), [pantalla]);
}
