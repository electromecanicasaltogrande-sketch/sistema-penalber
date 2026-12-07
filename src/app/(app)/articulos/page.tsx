import { createClient } from "@/lib/supabase/server";
import { buscarArticulosPaginado } from "@/lib/articulos/search";
import ArticulosSecciones from "@/components/articulos/ArticulosSecciones";

const TAMANO_PAGINA = 50;

export default async function ArticulosPage() {
  const supabase = await createClient();
  const { articulos, total } = await buscarArticulosPaginado(supabase, {}, 0, TAMANO_PAGINA);

  return <ArticulosSecciones initialArticulos={articulos} initialTotal={total} />;
}
