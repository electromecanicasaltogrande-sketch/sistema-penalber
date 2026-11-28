// PostgREST devuelve como máximo 1.000 filas por consulta: esto pide la tabla
// completa de a páginas. `armar` recibe el rango y devuelve la consulta.
// Después de la primera página, las siguientes se piden de a 4 en paralelo
// (antes iban una por una y cada viaje a la base sumaba demora).
const PAGINA = 1000;
const EN_PARALELO = 4;

export async function traerTodo<T>(
  armar: (desde: number, hasta: number) => PromiseLike<{ data: T[] | null }>,
): Promise<T[]> {
  const primera = (await armar(0, PAGINA - 1)).data ?? [];
  if (primera.length < PAGINA) return primera;
  const todo: T[] = [...primera];
  for (let base = PAGINA; ; base += PAGINA * EN_PARALELO) {
    const tandas = await Promise.all(
      Array.from({ length: EN_PARALELO }, (_, k) => armar(base + k * PAGINA, base + (k + 1) * PAGINA - 1)),
    );
    for (const { data } of tandas) {
      const filas = data ?? [];
      todo.push(...filas);
      if (filas.length < PAGINA) return todo;
    }
  }
}
