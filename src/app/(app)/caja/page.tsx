import { createClient } from "@/lib/supabase/server";
import { getUsuarioActual } from "@/lib/auth/getUsuarioActual";
import CajaView from "@/components/caja/CajaView";
import { COLUMNAS_CAJA, cajaDeFila } from "@/lib/caja";

export default async function CajaPage() {
  const supabase = await createClient();
  const { perfil } = await getUsuarioActual();
  const esAdmin = perfil?.rol === "admin";

  const [abiertaRes, ultimaRes, historialRes] = await Promise.all([
    supabase.from("cajas").select(COLUMNAS_CAJA).eq("estado", "abierta").maybeSingle(),
    supabase
      .from("cajas")
      .select("fondo_siguiente, cerrada_en")
      .eq("estado", "cerrada")
      .order("cerrada_en", { ascending: false })
      .limit(1)
      .maybeSingle(),
    esAdmin
      ? supabase.from("cajas").select(COLUMNAS_CAJA).eq("estado", "cerrada").order("abierta_en", { ascending: false }).limit(120)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
  ]);

  return (
    <CajaView
      esAdmin={esAdmin}
      nombreUsuario={perfil?.nombre ?? ""}
      inicialAbierta={abiertaRes.data ? cajaDeFila(abiertaRes.data as Record<string, unknown>) : null}
      fondoSugerido={ultimaRes.data?.fondo_siguiente != null ? Number(ultimaRes.data.fondo_siguiente) : 0}
      inicialHistorial={((historialRes.data ?? []) as Record<string, unknown>[]).map(cajaDeFila)}
    />
  );
}
