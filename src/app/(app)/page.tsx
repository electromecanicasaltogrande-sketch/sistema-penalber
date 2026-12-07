import { createClient } from "@/lib/supabase/server";
import { chequeFromRow, type ChequeRow } from "@/lib/cheques/types";
import { traerTodo } from "@/lib/supabase/traerTodo";
import { redirect } from "next/navigation";
import { getUsuarioActual } from "@/lib/auth/getUsuarioActual";
import DashboardView, { type VentaDash, type DeudaProveedor } from "@/components/dashboard/DashboardView";

interface FacturaPendienteRow {
  neto: number;
  iva: number;
  otros_impuestos: number;
  fecha_factura: string;
  proveedores: { razon_social: string } | null;
}

export default async function DashboardPage() {
  // El mostrador no ve los totales de venta: entra directo a Ventas.
  const { perfil: usuario } = await getUsuarioActual();
  if (usuario?.rol !== "admin") redirect("/ventas");

  const supabase = await createClient();

  const desde = new Date();
  desde.setDate(desde.getDate() - 35);
  desde.setHours(0, 0, 0, 0);

  const [{ perfil }, ventas, { data: chequesData }, pendientesProv] = await Promise.all([
    getUsuarioActual(),
    traerTodo<VentaDash>((d, h) =>
      supabase
        .from("ventas")
        .select("creado_en, total, doc_type, condicion_pago, cliente_nombre, empresa_cuit")
        .gte("creado_en", desde.toISOString())
        .order("creado_en", { ascending: false })
        .order("id")
        .range(d, h) as unknown as PromiseLike<{ data: VentaDash[] | null }>,
    ),
    supabase
      .from("cheques")
      .select("id, tipo, titular, importe, fecha_cobro, fecha_vencimiento, origen, origen_numero, cobrado")
      .eq("cobrado", false)
      .order("fecha_vencimiento"),
    traerTodo<FacturaPendienteRow>((d, h) =>
      supabase
        .from("facturas_compra")
        .select("neto, iva, otros_impuestos, fecha_factura, proveedores(razon_social)")
        .eq("pagada", false)
        .order("fecha_factura")
        .order("id")
        .range(d, h) as unknown as PromiseLike<{ data: FacturaPendienteRow[] | null }>,
    ),
  ]);

  // Deuda con proveedores agrupada por proveedor, la más antigua primero.
  const porProveedor = new Map<string, DeudaProveedor>();
  for (const f of pendientesProv) {
    const nombre = f.proveedores?.razon_social ?? "Proveedor";
    const total = Number(f.neto) + Number(f.iva) + Number(f.otros_impuestos);
    const p = porProveedor.get(nombre) ?? { proveedor: nombre, total: 0, facturas: 0, masAntigua: f.fecha_factura };
    p.total += total;
    p.facturas += 1;
    if (f.fecha_factura < p.masAntigua) p.masAntigua = f.fecha_factura;
    porProveedor.set(nombre, p);
  }

  return (
    <DashboardView
      nombre={perfil?.nombre ?? ""}
      ventas={ventas}
      cheques={((chequesData as ChequeRow[]) ?? []).map(chequeFromRow)}
      deudas={[...porProveedor.values()].sort((a, b) => a.masAntigua.localeCompare(b.masAntigua))}
    />
  );
}
