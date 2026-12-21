// Ventanas dentro del sistema: cada una es la misma app cargada en un <iframe> con nombre propio,
// así una venta o un presupuesto abierto en una ventana no comparte nada con el de otra.

export const NOMBRE_VENTANA = "penalber-";

// Id de la ventana en la que está corriendo este código ("" en la pantalla principal)
export function idVentanaActual(): string {
  if (typeof window === "undefined" || window.self === window.top) return "";
  return window.name.startsWith(NOMBRE_VENTANA) ? window.name.slice(NOMBRE_VENTANA.length) : "";
}

// Prefijo de los borradores guardados: cada ventana tiene los suyos
export function prefijoBorrador(id = idVentanaActual()): string {
  return id ? `borrador:@${id}:` : "borrador:";
}

// ---------- Avisos entre el menú y las ventanas ----------

export interface PaginaArrastrada {
  href: string;
  label: string;
}

type Aviso = { t: "arrastrar"; pagina: PaginaArrastrada | null } | { t: "abrir"; href: string } | { t: "ver-principal" };

const EVENTO = "ventanas";
export const avisarVentanas = (a: Aviso) => window.dispatchEvent(new CustomEvent<Aviso>(EVENTO, { detail: a }));
export function escucharVentanas(f: (a: Aviso) => void) {
  const g = (e: Event) => f((e as CustomEvent<Aviso>).detail);
  window.addEventListener(EVENTO, g);
  return () => window.removeEventListener(EVENTO, g);
}

// Mensajes que manda cada ventana a la pantalla principal
export type MensajeVentana = { penalber: "foco" } | { penalber: "ruta"; path: string };

// ---------- ¿Hay algo cargado en la ventana? ----------

const CAMPOS_CON_DATOS =
  /:(cart|cliente|selectedCliente|datosManuales|clienteNombre|clienteTelefono|manDesc|manPrice|montoPago|seleccionadas|devArt|nuevoArt|billetes|itemsLeidos|proveedorId|numero|neto|codigo|descripcion)$/;

function clavesDe(id: string): string[] {
  const pref = prefijoBorrador(id);
  return Object.keys(localStorage).filter((k) => k.startsWith(pref));
}

export function ventanaConDatos(id: string): boolean {
  try {
    return clavesDe(id).some((k) => {
      const v = localStorage.getItem(k);
      return CAMPOS_CON_DATOS.test(k) && !!v && !["null", '""', "[]", "{}"].includes(v);
    });
  } catch {
    return true;
  }
}

// Borradores que pertenecen a cada sección: se van con la ventana al arrastrarla
const PANTALLAS: Record<string, string[]> = {
  "/ventas": ["ventas"],
  "/presupuestos": ["presupuestos"],
  "/devoluciones": ["devoluciones"],
  "/reparaciones": ["reparaciones"],
  "/presupuestos-taller": ["presupuestos-taller"],
  "/clientes": ["clientes", "ctacte"],
  "/articulos": ["articulos", "agregar-producto"],
  "/proveedores": ["proveedores", "factura-compra"],
  "/caja": ["caja", "caja-arqueo"],
};
export const pantallasDe = (href: string) => PANTALLAS[href] ?? [];

// Nombre del cliente que se está atendiendo en la ventana ("" si todavía no se eligió)
export function clienteDeVentana(id: string, href: string): string {
  const leer = (clave: string) => {
    try {
      return JSON.parse(localStorage.getItem(prefijoBorrador(id) + clave) || "null");
    } catch {
      return null;
    }
  };
  for (const p of pantallasDe(href)) {
    const elegido = leer(`${p}:cliente`) ?? leer(`${p}:selectedCliente`);
    const nombre =
      (elegido && !elegido.esConsumidorFinal && elegido.razonSocial) ||
      leer(`${p}:datosManuales`)?.razonSocial ||
      leer(`${p}:clienteNombre`);
    if (typeof nombre === "string" && nombre.trim()) return nombre.trim();
  }
  return "";
}

export function borrarDatosVentana(id: string) {
  try {
    clavesDe(id).forEach((k) => localStorage.removeItem(k));
  } catch {}
}
