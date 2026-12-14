import { redirect } from "next/navigation";
import { getUsuarioActual } from "@/lib/auth/getUsuarioActual";
import CopiasView from "@/components/copias/CopiasView";

export default async function CopiasPage() {
  const { perfil } = await getUsuarioActual();
  if (perfil?.rol !== "admin") redirect("/ventas");
  return <CopiasView />;
}
