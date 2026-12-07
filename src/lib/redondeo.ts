// Redondeo de precios para arriba (87.591,52 → 87.600), por artículo o del total de la cuenta.
// Los precios cargados incluyen IVA. Con "Sin IVA" lo que se cobra es precio / (1 + IVA).
// Con "10% off" el total es subtotal − 10%.

export type ItemPrecio = { precio: number; cantidad: number; iva: number };
export type OpcionesCuenta = { sinIva: boolean; desc10: boolean };

export const PASOS_REDONDEO = [10, 100, 1000] as const;

export const r2 = (n: number) => Math.round(n * 100) / 100;
const aCent = (n: number) => Math.round(n * 100);

export function haciaArriba(n: number, paso: number): number {
  const v = r2(n);
  return Math.ceil(v / paso - 1e-9) * paso;
}

// Precio unitario que se cobra
export function precioCobrado(p: number, iva: number, sinIva: boolean): number {
  return sinIva ? r2(p / (1 + (iva ?? 21) / 100)) : r2(p);
}
// Precio de lista (con IVA) que da ese precio cobrado
function precioListaPara(u: number, iva: number, sinIva: boolean): number {
  return sinIva ? r2(u * (1 + (iva ?? 21) / 100)) : r2(u);
}

export function descuento10(subtotal: number): number {
  return r2(subtotal * 0.1);
}

export function totalCuenta(items: ItemPrecio[], o: OpcionesCuenta): number {
  const s = r2(items.reduce((a, c) => a + precioCobrado(c.precio, c.iva, o.sinIva) * c.cantidad, 0));
  return o.desc10 ? r2(s - descuento10(s)) : s;
}

// Redondea un artículo: su precio cobrado sube al múltiplo de `paso` siguiente.
export function redondearItem<T extends ItemPrecio>(item: T, o: OpcionesCuenta, paso: number): T {
  const u = precioCobrado(item.precio, item.iva, o.sinIva);
  const nuevo = haciaArriba(u, paso);
  if (nuevo === u) return item;
  return { ...item, precio: precioListaPara(nuevo, item.iva, o.sinIva) };
}

// Redondea el total para arriba ajustando los precios de los artículos en proporción,
// de modo que la cuenta dé exactamente el total redondeado.
export function redondearTotal<T extends ItemPrecio>(items: T[], o: OpcionesCuenta, paso: number): T[] {
  if (items.length === 0) return items;
  const total = totalCuenta(items, o);
  const objetivo = haciaArriba(total, paso);
  if (objetivo === r2(total) || total <= 0) return items;

  // Subtotal necesario (antes del 10% off) para llegar justo al objetivo
  let subObj = objetivo;
  if (o.desc10) {
    const base = aCent(objetivo / 0.9);
    let elegido: number | null = null;
    for (let c = base - 5; c <= base + 20; c++) {
      const s = c / 100;
      if (aCent(s - descuento10(s)) >= aCent(objetivo)) {
        elegido = s;
        if (aCent(s - descuento10(s)) === aCent(objetivo)) break;
        // seguir buscando uno exacto un poco más arriba
        for (let k = c + 1; k <= c + 3; k++) {
          const s2 = k / 100;
          if (aCent(s2 - descuento10(s2)) === aCent(objetivo)) {
            elegido = s2;
            break;
          }
        }
        break;
      }
    }
    subObj = elegido ?? r2(objetivo / 0.9);
  }

  const cobrados = items.map((c) => precioCobrado(c.precio, c.iva, o.sinIva));
  const subActual = cobrados.reduce((a, u, i) => a + u * items[i].cantidad, 0);
  if (subActual <= 0) return items;
  const factor = subObj / subActual;
  const nuevos = cobrados.map((u) => r2(u * factor));

  // Ajuste fino: se prueban pequeños cambios de centavos en uno o dos artículos hasta que la
  // cuenta (calculada igual que en pantalla) dé exactamente el objetivo. Si por las cantidades
  // no se puede exacto (p. ej. un solo artículo × 3), queda lo más cerca posible por arriba.
  const armar = (us: number[]) => items.map((c, i) => ({ ...c, precio: precioListaPara(us[i], c.iva, o.sinIva) }));
  const obj = aCent(objetivo);
  const evaluar = (us: number[]) => aCent(totalCuenta(armar(us), o));
  let mejor = nuevos.slice();
  let mejorT = evaluar(mejor);
  if (mejorT === obj) return armar(mejor);
  if (mejorT < obj) mejorT = Infinity;

  const orden = items
    .map((_, i) => i)
    .sort((a, b) => Math.abs(items[a].cantidad - 1) - Math.abs(items[b].cantidad - 1) || items[a].cantidad - items[b].cantidad);
  const probar = (us: number[]) => {
    const t = evaluar(us);
    if (t === obj) return true;
    if (t > obj && t < mejorT) {
      mejorT = t;
      mejor = us.slice();
    }
    return false;
  };

  // un artículo
  for (const j of orden) {
    const paso1 = Math.max(1, Math.round(Math.abs(obj - evaluar(nuevos)) / Math.max(items[j].cantidad, 0.01)));
    for (let d = -paso1 - 30; d <= paso1 + 30; d++) {
      const us = nuevos.slice();
      us[j] = r2(us[j] + d / 100);
      if (us[j] <= 0) continue;
      if (probar(us)) return armar(us);
    }
  }
  // dos artículos
  for (let a = 0; a < orden.length; a++) {
    for (let b = a + 1; b < orden.length; b++) {
      const j = orden[a];
      const k = orden[b];
      for (let dj = -60; dj <= 60; dj++) {
        for (let dk = -60; dk <= 60; dk++) {
          const us = nuevos.slice();
          us[j] = r2(us[j] + dj / 100);
          us[k] = r2(us[k] + dk / 100);
          if (us[j] <= 0 || us[k] <= 0) continue;
          if (probar(us)) return armar(us);
        }
      }
    }
  }
  if (mejorT === Infinity) {
    // asegurar no quedar por debajo: subir el renglón más chico de a centavo
    const us = nuevos.slice();
    const j = orden[0];
    for (let d = 1; d < 100000 && evaluar(us) < obj; d++) us[j] = r2(nuevos[j] + d / 100);
    return armar(us);
  }
  return armar(mejor);
}
