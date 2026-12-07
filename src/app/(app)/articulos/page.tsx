import { createClient } from "@/lib/supabase/server";
import { getUsuarioActual } from "@/lib/auth/getUsuarioActual";
import { buscarArticulosPaginado } from "@/lib/articulos/search";
import ArticulosSecciones from "@/components/articulos/ArticulosSecciones";

const TAMANO_PAGINA = 50;

export default async function ArticulosPage() {
  const supabase = await createClient();
  const [{ articulos, total }, { perfil }] = await Promise.all([
    buscarArticulosPaginado(supabase, {}, 0, TAMANO_PAGINA),
    getUsuarioActual(),
  ]);

  return <ArticulosSecciones initialArticulos={articulos} initialTotal={total} esAdmin={perfil?.rol === "admin"} />;
}
