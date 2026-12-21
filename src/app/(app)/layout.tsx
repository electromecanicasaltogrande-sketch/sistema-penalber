import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getUsuarioActual } from "@/lib/auth/getUsuarioActual";
import AppShell from "@/components/shell/AppShell";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, perfil } = await getUsuarioActual();

  if (!user || !perfil) redirect("/login");

  const enVentana = (await headers()).get("sec-fetch-dest") === "iframe";

  return (
    <AppShell rol={perfil.rol} nombre={perfil.nombre} enVentana={enVentana}>
      {children}
    </AppShell>
  );
}
