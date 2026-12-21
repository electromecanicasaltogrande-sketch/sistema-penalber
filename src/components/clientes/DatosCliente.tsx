import type { Cliente } from "@/lib/clientes/types";

// Renglones debajo del nombre para distinguir clientes que se llaman igual
export default function DatosCliente({ cliente, telefono = false }: { cliente: Cliente; telefono?: boolean }) {
  const direccion = [cliente.direccion, cliente.localidad]
    .map((s) => s?.trim())
    .filter(Boolean)
    .join(", ");
  const documento = [cliente.cuit, telefono && cliente.telefono ? `Tel. ${cliente.telefono}` : ""].filter(Boolean).join(" · ");
  return (
    <>
      {documento && <span className="block text-xs text-ink-faint">{documento}</span>}
      <span className={`block text-xs ${direccion ? "font-medium text-ink-soft" : "text-ink-faint"}`}>
        {direccion || "Sin dirección cargada"}
      </span>
    </>
  );
}
