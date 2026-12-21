export type DocType = "factura_a" | "factura_b" | "factura_c" | "contado_x" | "remito_r" | "nc_a" | "nc_b";
export type CondicionPago = "efectivo" | "transferencia" | "tarjeta" | "cheque" | "echeq" | "cta_cte";

export interface DocInfo {
  nombre: string;
  hasCae: boolean;
  hint: string;
  prefijo: string;
  letra: string;
}

export const DOC_LABELS: Record<DocType, DocInfo> = {
  factura_a: {
    nombre: "Factura A",
    hasCae: true,
    hint: "Se emite con CAE en ARCA — para responsables inscriptos",
    prefijo: "FC A",
    letra: "A",
  },
  factura_b: {
    nombre: "Factura B",
    hasCae: true,
    hint: "Se emite con CAE en ARCA",
    prefijo: "FC B",
    letra: "B",
  },
  factura_c: {
    nombre: "Factura C",
    hasCae: true,
    hint: "Se emite con CAE en ARCA — monotributo",
    prefijo: "FC C",
    letra: "C",
  },
  contado_x: {
    nombre: "Comprobante de contado",
    hasCae: false,
    hint: "Venta pagada en efectivo, sin factura. Si el cliente pide factura, cambialo acá.",
    prefijo: "CONT X",
    letra: "X",
  },
  remito_r: {
    nombre: "Remito R",
    hasCae: false,
    hint: "Para ventas a cuenta corriente — no se emite a ARCA",
    prefijo: "REM R",
    letra: "R",
  },
  nc_a: {
    nombre: "Nota de Crédito A",
    hasCae: true,
    hint: "Se asocia a una factura A existente y se emite con CAE",
    prefijo: "NC A",
    letra: "A",
  },
  nc_b: {
    nombre: "Nota de Crédito B",
    hasCae: true,
    hint: "Se asocia a una factura B existente y se emite con CAE",
    prefijo: "NC B",
    letra: "B",
  },
};

export interface CartItem {
  codigo: string | null;
  descripcion: string;
  marca: string;
  cantidad: number;
  precio: number;
  iva: number;
  stockDisponible?: number;
}

export const FORMAS_PAGO: { id: CondicionPago; label: string }[] = [
  { id: "efectivo", label: "Efectivo" },
  { id: "transferencia", label: "Transferencia" },
  { id: "tarjeta", label: "Tarjeta" },
  { id: "cheque", label: "Cheque" },
  { id: "echeq", label: "eCheq" },
  { id: "cta_cte", label: "Cuenta Corriente" },
];

// ---------- Qué comprobante corresponde a cada forma de pago ----------
// Efectivo: comprobante de contado o factura. Cuenta corriente: remito o factura.
// Transferencia, tarjeta, cheque y eCheq: siempre factura.

const esFactura = (t: string | null | undefined) => !!t && t.startsWith("factura_");
const esNotaCredito = (t: string) => t.startsWith("nc_");

export function docPermitido(doc: DocType, pago: CondicionPago): boolean {
  if (esFactura(doc) || esNotaCredito(doc)) return true;
  return doc === "contado_x" ? pago === "efectivo" : pago === "cta_cte";
}

// Comprobante que se elige solo. Si el cliente habitualmente lleva factura, se respeta.
export function docSugerido(pago: CondicionPago, habitual?: string | null, llevaFacturaA = false): DocType {
  if (esFactura(habitual)) return habitual as DocType;
  if (pago === "efectivo") return "contado_x";
  if (pago === "cta_cte") return "remito_r";
  return llevaFacturaA ? "factura_a" : "factura_b";
}
