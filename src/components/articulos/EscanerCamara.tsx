"use client";

import { useEffect, useRef, useState } from "react";

// Escáner de códigos de barra y QR con la cámara trasera.
// - Si el navegador trae lector nativo (Chrome en Android) se usa ese: lee en cada cuadro, casi instantáneo.
// - Si no (Safari de iPhone/iPad), se usa zxing con los formatos de comercio y modo "esforzado".
// - Sólo se lee lo que está dentro del recuadro (se recorta esa zona del video): más rápido y no toma
//   códigos de al lado por error.
// - Cámara en alta resolución con enfoque continuo y botón de linterna si el equipo la tiene.

type Detector = { detect: (img: CanvasImageSource) => Promise<{ rawValue: string; format: string }[]> };
type Leer = (canvas: HTMLCanvasElement) => Promise<{ texto: string; qr: boolean } | null>;

const FORMATOS_NATIVOS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "code_93", "itf", "codabar", "qr_code", "data_matrix"];

// Recuadro de lectura, en proporción de la pantalla del video.
const CAJA_ANCHO = 0.88;
const CAJA_ALTO_MAX = 0.62;
const LADO_MAX_RECORTE = 1100; // px: más grande es más lento sin leer mejor

async function crearLectorNativo(): Promise<Leer | null> {
  const BD = (globalThis as unknown as { BarcodeDetector?: { new (o: { formats: string[] }): Detector; getSupportedFormats?: () => Promise<string[]> } }).BarcodeDetector;
  if (!BD) return null;
  try {
    const soportados = (await BD.getSupportedFormats?.()) ?? FORMATOS_NATIVOS;
    const formatos = FORMATOS_NATIVOS.filter((f) => soportados.includes(f));
    if (formatos.length === 0) return null;
    const det = new BD({ formats: formatos });
    return async (canvas) => {
      const r = await det.detect(canvas);
      const v = r.find((x) => x.rawValue?.trim());
      return v ? { texto: v.rawValue.trim(), qr: v.format === "qr_code" || v.format === "data_matrix" } : null;
    };
  } catch {
    return null;
  }
}

async function crearLectorZxing(): Promise<Leer> {
  const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
    import("@zxing/browser"),
    import("@zxing/library"),
  ]);
  const hints = new Map<number, unknown>();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [
    BarcodeFormat.EAN_13,
    BarcodeFormat.EAN_8,
    BarcodeFormat.UPC_A,
    BarcodeFormat.UPC_E,
    BarcodeFormat.CODE_128,
    BarcodeFormat.CODE_39,
    BarcodeFormat.ITF,
    BarcodeFormat.QR_CODE,
    BarcodeFormat.DATA_MATRIX,
  ]);
  hints.set(DecodeHintType.TRY_HARDER, true);
  const lector = new BrowserMultiFormatReader(hints as never);
  return async (canvas) => {
    try {
      const r = lector.decodeFromCanvas(canvas);
      const f = r.getBarcodeFormat();
      return { texto: r.getText().trim(), qr: f === BarcodeFormat.QR_CODE || f === BarcodeFormat.DATA_MATRIX };
    } catch {
      return null; // no encontró código en este cuadro
    }
  };
}

export default function EscanerCamara({ onCodigo, onClose }: { onCodigo: (texto: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const caja = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  const [iniciando, setIniciando] = useState(true);
  const [leido, setLeido] = useState(false);
  const [linterna, setLinterna] = useState<null | boolean>(null); // null = el equipo no tiene
  const pista = useRef<MediaStreamTrack | null>(null);
  // La cámara se abre una sola vez aunque la pantalla de atrás se vuelva a dibujar.
  const alLeer = useRef(onCodigo);
  alLeer.current = onCodigo;

  useEffect(() => {
    let cancelado = false;
    let stream: MediaStream | null = null;
    let timer = 0;
    let terminado = false;

    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError("Este navegador no permite usar la cámara. Probá con Chrome o Safari actualizados.");
        return;
      }
      try {
        const [s, nativo] = await Promise.all([
          navigator.mediaDevices.getUserMedia({
            audio: false,
            video: {
              facingMode: { ideal: "environment" },
              width: { ideal: 1920 },
              height: { ideal: 1080 },
              frameRate: { ideal: 30 },
            },
          }),
          crearLectorNativo(),
        ]);
        stream = s;
        if (cancelado) return s.getTracks().forEach((t) => t.stop());
        const track = s.getVideoTracks()[0];
        pista.current = track;

        // Enfoque continuo y linterna, si el equipo lo permite.
        const cap = (track.getCapabilities?.() ?? {}) as MediaTrackCapabilities & { focusMode?: string[]; torch?: boolean };
        if (cap.focusMode?.includes("continuous")) {
          track.applyConstraints({ advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet] }).catch(() => {});
        }
        if (cap.torch) setLinterna(false);

        const v = video.current!;
        v.srcObject = s;
        await v.play().catch(() => {});
        const leer = nativo ?? (await crearLectorZxing());
        if (cancelado) return;
        setIniciando(false);

        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
        let anterior = "";

        const ciclo = async () => {
          if (cancelado || terminado) return;
          const vw = v.videoWidth;
          const vh = v.videoHeight;
          const box = caja.current;
          if (vw && vh && box) {
            // Pasar el recuadro de la pantalla a píxeles del video (el video está en object-cover).
            const ew = v.clientWidth;
            const eh = v.clientHeight;
            const esc = Math.max(ew / vw, eh / vh);
            const offX = (vw * esc - ew) / 2;
            const offY = (vh * esc - eh) / 2;
            const rb = box.getBoundingClientRect();
            const rv = v.getBoundingClientRect();
            // Margen extra de 8% para que no haga falta centrar justo.
            const mx = rb.width * 0.08;
            const my = rb.height * 0.08;
            const sx = Math.max(0, (rb.left - rv.left - mx + offX) / esc);
            const sy = Math.max(0, (rb.top - rv.top - my + offY) / esc);
            const sw = Math.min(vw - sx, (rb.width + 2 * mx) / esc);
            const sh = Math.min(vh - sy, (rb.height + 2 * my) / esc);
            const red = Math.min(1, LADO_MAX_RECORTE / Math.max(sw, sh));
            canvas.width = Math.round(sw * red);
            canvas.height = Math.round(sh * red);
            ctx.drawImage(v, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

            const r = await leer(canvas).catch(() => null);
            if (r && r.texto && !cancelado && !terminado) {
              // Con zxing, un código de barras se confirma con dos lecturas iguales seguidas (evita lecturas falsas).
              if (nativo || r.qr || r.texto === anterior) {
                terminado = true;
                setLeido(true);
                navigator.vibrate?.(60);
                setTimeout(() => alLeer.current(r.texto), 120);
                return;
              }
              anterior = r.texto;
            } else {
              anterior = "";
            }
          }
          // Nativo: cada cuadro. zxing: lo más seguido posible sin trabar la pantalla.
          timer = window.setTimeout(ciclo, nativo ? 0 : 30);
        };
        ciclo();
      } catch (e) {
        const nombre = (e as { name?: string })?.name;
        setError(
          nombre === "NotAllowedError"
            ? "No hay permiso para usar la cámara. Habilitalo en el navegador (ícono del candado junto a la dirección) y volvé a intentar."
            : nombre === "NotFoundError"
              ? "No se encontró ninguna cámara en este dispositivo."
              : nombre === "NotReadableError"
                ? "La cámara está siendo usada por otra aplicación. Cerrala y volvé a intentar."
                : "No se pudo abrir la cámara.",
        );
      }
    })();

    return () => {
      cancelado = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useEffect(() => {
    const cerrarConEsc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", cerrarConEsc);
    return () => window.removeEventListener("keydown", cerrarConEsc);
  }, [onClose]);

  const cambiarLinterna = () => {
    const t = pista.current;
    if (!t || linterna === null) return;
    const nuevo = !linterna;
    t.applyConstraints({ advanced: [{ torch: nuevo } as MediaTrackConstraintSet] })
      .then(() => setLinterna(nuevo))
      .catch(() => setLinterna(null));
  };

  return (
    <div className="fixed inset-0 z-50 bg-black" role="dialog" aria-label="Escanear código">
      <video ref={video} className="absolute inset-0 h-full w-full object-cover" muted playsInline autoPlay />

      {!error && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div
            ref={caja}
            className={`escaner-caja relative rounded-[26px] transition-[box-shadow,transform] duration-200 ${leido ? "escaner-ok" : ""}`}
            style={{
              width: `${CAJA_ANCHO * 100}%`,
              maxWidth: 620,
              height: `min(${CAJA_ALTO_MAX * 100}%, 78vw, 460px)`,
            }}
          >
            {/* esquinas */}
            <span className="absolute left-0 top-0 h-10 w-10 rounded-tl-[26px] border-l-4 border-t-4 border-accent" />
            <span className="absolute right-0 top-0 h-10 w-10 rounded-tr-[26px] border-r-4 border-t-4 border-accent" />
            <span className="absolute bottom-0 left-0 h-10 w-10 rounded-bl-[26px] border-b-4 border-l-4 border-accent" />
            <span className="absolute bottom-0 right-0 h-10 w-10 rounded-br-[26px] border-b-4 border-r-4 border-accent" />
            {!iniciando && !leido && <span className="escaner-linea absolute inset-x-6 h-0.5 rounded-full bg-accent" />}
          </div>
        </div>
      )}

      <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-3 p-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <p className="rounded-full bg-black/55 px-4 py-2 text-sm font-medium text-white">
          {error ? "Cámara" : iniciando ? "Abriendo cámara…" : leido ? "¡Leído!" : "Apuntá al código"}
        </p>
        {linterna !== null && (
          <button
            type="button"
            onClick={cambiarLinterna}
            aria-pressed={linterna}
            className={`flex min-h-[48px] items-center gap-2 rounded-full px-4 text-sm font-semibold transition-transform active:scale-[0.97] ${
              linterna ? "bg-accent text-ink" : "bg-black/55 text-white"
            }`}
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M7 2h10v4l-2 4v11a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1V10L7 6Z" />
              <path d="M12 14v2" />
            </svg>
            Linterna
          </button>
        )}
      </div>

      <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <p className="max-w-md rounded-2xl bg-black/55 px-4 py-2 text-center text-sm text-white/90">
          {error || "Poné el código de barras o QR dentro del recuadro. Se agrega solo al leerlo."}
        </p>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[52px] rounded-full bg-white px-10 text-sm font-semibold text-ink transition-transform active:scale-[0.97]"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}
