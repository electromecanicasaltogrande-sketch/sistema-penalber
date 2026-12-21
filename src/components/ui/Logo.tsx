/* eslint-disable @next/next/no-img-element -- <img> común: se imprime y se exporta a PDF sin pasar por el optimizador */

// Logo completo: símbolo + "Electrotécnica Peñalber". El tamaño se da con className (alto).
export function Logo({ className = "h-16" }: { className?: string }) {
  return (
    <img
      src="/marca/logo.png"
      alt="Electrotécnica Peñalber"
      width={900}
      height={602}
      className={`w-auto max-w-none ${className}`}
    />
  );
}

// Solo el símbolo EP (para espacios chicos)
export function Simbolo({ className = "h-8" }: { className?: string }) {
  return <img src="/marca/simbolo.png" alt="" width={600} height={333} className={`w-auto max-w-none ${className}`} />;
}
