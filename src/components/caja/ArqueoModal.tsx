"use client";

import { useState } from "react";
import Cantidad from "@/components/ui/Cantidad";
import { useGuardado, descartarBorrador } from "@/lib/borrador";
import { money } from "@/lib/format";
import { DENOMINACIONES, totalBilletes, type Billetes } from "@/lib/caja";

export interface ResultadoArqueo {
  billetes: Billetes;
  contado: number;
  observaciones: string;
  fondoSiguiente?: number;
}

// Conteo de la plata del cajón billete por billete. Sirve para un arqueo parcial
// o para el cierre de la caja. El mostrador cuenta "a ciegas" (no ve lo esperado).
export default function ArqueoModal({
  cajaId,
  tipo,
  esperado,
  fondoInicial,
  verEsperado,
  guardando,
  error,
  onCancelar,
  onGuardar,
}: {
  cajaId: string;
  tipo: "parcial" | "cierre";
  esperado: number;
  fondoInicial: number;
  verEsperado: boolean;
  guardando: boolean;
  error: string;
  onCancelar: () => void;
  onGuardar: (r: ResultadoArqueo) => void;
}) {
  const pref = `caja-arqueo:${cajaId}`;
  const [billetes, setBilletes] = useGuardado<Billetes>(`${pref}:billetes`, {});
  const [obs, setObs] = useGuardado(`${pref}:obs`, "");
  const [fondoSig, setFondoSig] = useGuardado(`${pref}:fondo`, String(fondoInicial || ""));
  const [confirmando, setConfirmando] = useState(false);

  const contado = totalBilletes(billetes);
  const dif = Math.round((contado - esperado) * 100) / 100;
  const fondo = Math.max(0, Number(String(fondoSig).replace(",", ".")) || 0);
  const retiro = Math.max(0, Math.round((contado - fondo) * 100) / 100);
  const esCierre = tipo === "cierre";

  const setCant = (d: string, n: number) => setBilletes((b) => ({ ...b, [d]: n }));

  function guardar() {
    if (esCierre && !confirmando) return setConfirmando(true);
    onGuardar({ billetes, contado, observaciones: obs.trim(), fondoSiguiente: esCierre ? fondo : undefined });
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center overflow-y-auto bg-black/45 p-2 sm:items-start sm:px-4 sm:py-8"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg rounded-[22px] bg-surface shadow-[0_18px_50px_rgba(22,22,15,0.35)]">
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
          <h2 className="titulo-display text-lg font-semibold text-ink">{esCierre ? "Cierre de caja" : "Arqueo parcial"}</h2>
          <button
            type="button"
            onClick={onCancelar}
            aria-label="Cerrar"
            className="flex h-9 w-9 items-center justify-center rounded-full text-ink-soft hover:bg-bg"
          >
            ✕
          </button>
        </div>

        <div className="max-h-[62dvh] overflow-y-auto px-5 py-3">
          <p className="mb-2 text-xs text-ink-faint">Contá la plata del cajón e indicá cuántos billetes hay de cada uno.</p>
          <div className="divide-y divide-border">
            {DENOMINACIONES.map((d) => {
              const k = String(d);
              const n = Number(billetes[k]) || 0;
              return (
                <div key={d} className="flex items-center justify-between gap-2 py-1.5">
                  <span className="w-20 font-mono text-sm font-semibold text-ink">${d.toLocaleString("es-AR")}</span>
                  <Cantidad value={n} min={0} size="sm" onChange={(v) => setCant(k, v)} ariaLabel={`Billetes de ${d}`} />
                  <span className={`w-28 text-right font-mono text-sm ${n ? "text-ink" : "text-ink-faint"}`}>{money(n * d)}</span>
                </div>
              );
            })}
            <div className="flex items-center justify-between gap-2 py-2">
              <span className="text-sm font-semibold text-ink">Monedas / sueltos</span>
              <input
                type="number"
                inputMode="decimal"
                value={billetes.monedas ? String(billetes.monedas) : ""}
                onChange={(e) => setBilletes((b) => ({ ...b, monedas: Number(e.target.value) || 0 }))}
                placeholder="$ 0"
                className="h-9 w-32 rounded-lg border border-border bg-surface px-2 text-right font-mono text-sm"
              />
            </div>
          </div>

          <div className="mt-2 rounded-xl bg-bg p-3">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-semibold text-ink">Total contado</span>
              <span className="font-mono text-2xl font-bold text-ink">{money(contado)}</span>
            </div>
            {verEsperado && (
              <>
                <div className="mt-1 flex justify-between text-sm text-ink-soft">
                  <span>Debería haber</span>
                  <span className="font-mono">{money(esperado)}</span>
                </div>
                <div
                  className={`mt-1 flex justify-between text-sm font-semibold ${
                    Math.abs(dif) < 0.01 ? "text-success" : dif > 0 ? "text-warning" : "text-danger"
                  }`}
                >
                  <span>{Math.abs(dif) < 0.01 ? "Caja justa" : dif > 0 ? "Sobrante" : "Faltante"}</span>
                  <span className="font-mono">{Math.abs(dif) < 0.01 ? money(0) : money(Math.abs(dif))}</span>
                </div>
              </>
            )}
          </div>

          {esCierre && (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-ink-soft">Queda en caja para mañana</span>
                <input
                  type="number"
                  inputMode="decimal"
                  value={fondoSig}
                  onChange={(e) => setFondoSig(e.target.value)}
                  className="h-11 rounded-lg border border-border bg-surface px-3 font-mono text-sm"
                />
              </label>
              <div className="flex flex-col justify-end rounded-lg border border-border px-3 py-2">
                <span className="text-xs font-semibold text-ink-soft">Se retira</span>
                <span className="font-mono text-lg font-bold text-ink">{money(retiro)}</span>
              </div>
            </div>
          )}

          <label className="mt-3 flex flex-col gap-1">
            <span className="text-xs font-semibold text-ink-soft">Observaciones</span>
            <textarea
              value={obs}
              onChange={(e) => setObs(e.target.value)}
              rows={2}
              placeholder="Opcional"
              className="rounded-lg border border-border bg-surface px-3 py-2 text-sm"
            />
          </label>
        </div>

        <div className="border-t border-border px-5 py-3.5">
          <div className="mb-2.5 flex items-baseline justify-between gap-2">
            <span className="text-sm font-semibold text-ink">Contado</span>
            <span className="flex items-baseline gap-3">
              {verEsperado && (
                <span
                  className={`text-xs font-semibold ${Math.abs(dif) < 0.01 ? "text-success" : dif > 0 ? "text-warning" : "text-danger"}`}
                >
                  {Math.abs(dif) < 0.01 ? "justa" : `${dif > 0 ? "sobran" : "faltan"} ${money(Math.abs(dif))}`}
                </span>
              )}
              <span className="font-mono text-xl font-bold text-ink">{money(contado)}</span>
            </span>
          </div>
          {error && <p className="mb-2 rounded-lg bg-danger-soft px-3 py-2 text-xs font-medium text-danger">{error}</p>}
          {confirmando && (
            <p className="mb-2 rounded-lg bg-warning-soft px-3 py-2 text-xs font-medium text-warning">
              Una vez cerrada, la caja no se puede modificar. ¿Confirmás el cierre con {money(contado)} contados?
            </p>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                if (confirmando) return setConfirmando(false);
                descartarBorrador(pref);
                onCancelar();
              }}
              disabled={guardando}
              className="min-h-[48px] flex-1 rounded-full border border-border text-sm font-medium text-ink-soft hover:bg-bg disabled:opacity-60"
            >
              {confirmando ? "Volver" : "Cancelar"}
            </button>
            <button
              type="button"
              onClick={guardar}
              disabled={guardando}
              className={`min-h-[48px] flex-[1.4] rounded-full text-sm font-semibold text-white disabled:opacity-60 ${
                esCierre ? "bg-danger hover:brightness-95" : "bg-ink hover:opacity-90"
              }`}
            >
              {guardando ? "Guardando…" : esCierre ? (confirmando ? "Sí, cerrar la caja" : "Cerrar caja") : "Guardar arqueo"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
