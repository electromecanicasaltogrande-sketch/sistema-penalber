// Motor de la calculadora, igual a la calculadora "Estándar" de Windows:
// - cuenta inmediata (2 + 3 × 4 = 20, como Windows estándar)
// - "=" repetido repite la última operación (5 + 3 = = → 11)
// - % como Windows: en + y − es porcentaje del primer número (200 + 10 % → 200 + 20); en × y ÷ es /100
// - ¹/x, x², √x sobre el número en pantalla, mostrando la función en la línea de arriba

export type Op = "+" | "-" | "×" | "÷";

export type CalcState = {
  entrada: string; // número en pantalla (con "." como decimal)
  acum: number | null; // primer operando
  op: Op | null;
  nueva: boolean; // el próximo dígito empieza un número nuevo
  expr: string; // línea de arriba
  exprEntrada: string | null; // texto de la función aplicada a la entrada (ej. "sqr(5)")
  ultimaOp: Op | null; // para "=" repetido
  ultimoB: number | null;
  error: string | null;
  historial: { expr: string; resultado: string }[];
  memoria: number[];
};

export type Accion =
  | { t: "dig"; d: string }
  | { t: "coma" }
  | { t: "op"; op: Op }
  | { t: "igual" }
  | { t: "pct" }
  | { t: "inv" }
  | { t: "cuad" }
  | { t: "raiz" }
  | { t: "neg" }
  | { t: "ce" }
  | { t: "c" }
  | { t: "borrar" }
  | { t: "set"; valor: number }
  | { t: "mc" }
  | { t: "mr" }
  | { t: "mmas" }
  | { t: "mmenos" }
  | { t: "ms" }
  | { t: "limpiarHistorial" }
  | { t: "cargar"; historial: CalcState["historial"]; memoria: number[] };

export const inicial = (h: CalcState["historial"] = [], m: number[] = []): CalcState => ({
  entrada: "0",
  acum: null,
  op: null,
  nueva: true,
  expr: "",
  exprEntrada: null,
  ultimaOp: null,
  ultimoB: null,
  error: null,
  historial: h,
  memoria: m,
});

const MAX_DIGITOS = 16;

// Quita el ruido de coma flotante (0,1 + 0,2 = 0,3).
export function limpiar(n: number): number {
  if (!Number.isFinite(n)) return n;
  return Number(n.toPrecision(15));
}

export function aTexto(n: number): string {
  const l = limpiar(n);
  if (Object.is(l, -0)) return "0";
  const abs = Math.abs(l);
  if (abs !== 0 && (abs >= 1e16 || abs < 1e-12)) return l.toExponential(10).replace(/\.?0+e/, "e");
  return String(l);
}

// Formato argentino: 1.234.567,89
export function formatear(s: string): string {
  if (s.includes("e")) return s.replace(".", ",");
  const neg = s.startsWith("-");
  const t = neg ? s.slice(1) : s;
  const [ent, dec] = t.split(".");
  const conPuntos = ent.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return (neg ? "-" : "") + conPuntos + (dec !== undefined ? "," + dec : "");
}

const fmtN = (n: number) => formatear(aTexto(n));

function calcular(a: number, op: Op, b: number): number | null {
  switch (op) {
    case "+":
      return a + b;
    case "-":
      return a - b;
    case "×":
      return a * b;
    case "÷":
      return b === 0 ? null : a / b;
  }
}

const SIMBOLO: Record<Op, string> = { "+": "+", "-": "−", "×": "×", "÷": "÷" };

function conError(s: CalcState, msg: string): CalcState {
  return { ...inicial(s.historial, s.memoria), error: msg, entrada: "0", expr: s.expr };
}

export function reducir(s: CalcState, a: Accion): CalcState {
  // Con error sólo responden C, CE, dígitos y memoria/historial
  if (a.t === "cargar") return { ...s, historial: a.historial ?? [], memoria: a.memoria ?? [] };
  if (s.error && !["c", "ce", "dig", "coma", "set", "mc", "limpiarHistorial"].includes(a.t)) return s;
  if (s.error && (a.t === "dig" || a.t === "coma" || a.t === "ce" || a.t === "set")) s = inicial(s.historial, s.memoria);

  const valor = Number(s.entrada);

  switch (a.t) {
    case "dig": {
      if (s.nueva || s.exprEntrada) {
        // Después de "=" sin operación pendiente, empieza todo de nuevo
        const base = s.op === null && s.expr.endsWith("=") ? { ...s, expr: "", acum: null } : s;
        return { ...base, entrada: a.d, nueva: false, exprEntrada: null };
      }
      const sinSigno = s.entrada.replace("-", "").replace(".", "");
      if (sinSigno.length >= MAX_DIGITOS) return s;
      return { ...s, entrada: s.entrada === "0" ? a.d : s.entrada === "-0" ? "-" + a.d : s.entrada + a.d };
    }
    case "coma": {
      if (s.nueva || s.exprEntrada) {
        const base = s.op === null && s.expr.endsWith("=") ? { ...s, expr: "", acum: null } : s;
        return { ...base, entrada: "0.", nueva: false, exprEntrada: null };
      }
      if (s.entrada.includes(".")) return s;
      return { ...s, entrada: s.entrada + "." };
    }
    case "op": {
      const texto = s.exprEntrada ?? fmtN(valor);
      // Cambiar de operación sin cargar otro número
      if (s.nueva && s.op && !s.exprEntrada) {
        return { ...s, op: a.op, expr: `${fmtN(s.acum ?? 0)} ${SIMBOLO[a.op]}` };
      }
      let acum = valor;
      if (s.op && s.acum !== null) {
        const r = calcular(s.acum, s.op, valor);
        if (r === null) return conError({ ...s, expr: `${fmtN(s.acum)} ${SIMBOLO[s.op]} ${texto}` }, "No se puede dividir entre cero");
        acum = limpiar(r);
      }
      return {
        ...s,
        acum,
        op: a.op,
        entrada: aTexto(acum),
        nueva: true,
        exprEntrada: null,
        expr: `${fmtN(acum)} ${SIMBOLO[a.op]}`,
      };
    }
    case "igual": {
      let a1: number, op: Op | null, b: number, textoB: string;
      if (s.op && s.acum !== null) {
        a1 = s.acum;
        op = s.op;
        b = valor;
        textoB = s.exprEntrada ?? fmtN(b);
      } else if (s.ultimaOp && s.ultimoB !== null) {
        a1 = valor;
        op = s.ultimaOp;
        b = s.ultimoB;
        textoB = fmtN(b);
      } else {
        const e = `${s.exprEntrada ?? fmtN(valor)} =`;
        return { ...s, expr: e, nueva: true, exprEntrada: null };
      }
      const r = calcular(a1, op, b);
      const expr = `${fmtN(a1)} ${SIMBOLO[op]} ${textoB} =`;
      if (r === null) return conError({ ...s, expr }, "No se puede dividir entre cero");
      const res = limpiar(r);
      return {
        ...s,
        acum: null,
        op: null,
        entrada: aTexto(res),
        nueva: true,
        exprEntrada: null,
        expr,
        ultimaOp: op,
        ultimoB: b,
        historial: [{ expr, resultado: fmtN(res) }, ...s.historial].slice(0, 30),
      };
    }
    case "pct": {
      let n: number;
      if (s.op === "+" || s.op === "-") n = ((s.acum ?? 0) * valor) / 100;
      else if (s.op === "×" || s.op === "÷") n = valor / 100;
      else n = 0;
      n = limpiar(n);
      return { ...s, entrada: aTexto(n), nueva: true, exprEntrada: s.op ? fmtN(n) : null, expr: s.op ? `${fmtN(s.acum ?? 0)} ${SIMBOLO[s.op]} ${fmtN(n)}` : fmtN(n) };
    }
    case "inv":
    case "cuad":
    case "raiz": {
      const previo = s.exprEntrada ?? fmtN(valor);
      let n: number;
      let txt: string;
      if (a.t === "inv") {
        if (valor === 0) return conError(s, "No se puede dividir entre cero");
        n = 1 / valor;
        txt = `1/(${previo})`;
      } else if (a.t === "cuad") {
        n = valor * valor;
        txt = `sqr(${previo})`;
      } else {
        if (valor < 0) return conError(s, "Entrada no válida");
        n = Math.sqrt(valor);
        txt = `√(${previo})`;
      }
      n = limpiar(n);
      const base = s.op === null && s.expr.endsWith("=") ? { ...s, acum: null } : s;
      return {
        ...base,
        entrada: aTexto(n),
        nueva: true,
        exprEntrada: txt,
        expr: base.op && base.acum !== null ? `${fmtN(base.acum)} ${SIMBOLO[base.op]} ${txt}` : txt,
      };
    }
    case "neg": {
      if (s.entrada === "0") return s;
      const e = s.entrada.startsWith("-") ? s.entrada.slice(1) : "-" + s.entrada;
      if (s.nueva || s.exprEntrada) {
        const txt = `negate(${s.exprEntrada ?? fmtN(valor)})`;
        return { ...s, entrada: e, exprEntrada: txt, expr: s.op && s.acum !== null ? `${fmtN(s.acum)} ${SIMBOLO[s.op]} ${txt}` : txt };
      }
      return { ...s, entrada: e };
    }
    case "ce":
      return { ...s, entrada: "0", nueva: false, exprEntrada: null, expr: s.op === null && s.expr.endsWith("=") ? "" : s.expr };
    case "c":
      return inicial(s.historial, s.memoria);
    case "borrar": {
      if (s.nueva || s.exprEntrada) {
        // Después de un resultado, ⌫ sólo limpia la línea de arriba (como Windows)
        return s.op === null ? { ...s, expr: "" } : s;
      }
      let e = s.entrada.slice(0, -1);
      if (e === "" || e === "-") e = "0";
      return { ...s, entrada: e };
    }
    case "set": {
      const base = s.op === null ? { ...s, expr: "", acum: null } : s;
      return { ...base, entrada: aTexto(a.valor), nueva: true, exprEntrada: null };
    }
    case "mc":
      return { ...s, memoria: [] };
    case "mr":
      return s.memoria.length ? reducir(s, { t: "set", valor: s.memoria[0] }) : s;
    case "ms":
      return { ...s, memoria: [valor, ...s.memoria].slice(0, 10), nueva: true };
    case "mmas":
    case "mmenos": {
      const signo = a.t === "mmas" ? 1 : -1;
      if (s.memoria.length === 0) return { ...s, memoria: [limpiar(signo * valor)], nueva: true };
      const [m0, ...resto] = s.memoria;
      return { ...s, memoria: [limpiar(m0 + signo * valor), ...resto], nueva: true };
    }
    case "limpiarHistorial":
      return { ...s, historial: [] };
  }
}

// Texto que se muestra en el número grande
export function pantalla(s: CalcState): string {
  if (s.error) return s.error;
  if (!s.nueva && !s.exprEntrada) {
    // Mientras se escribe se respeta lo tipeado ("12,", "0,50")
    return formatear(s.entrada);
  }
  return formatear(aTexto(Number(s.entrada)));
}
