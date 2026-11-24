import 'server-only'
export async function leerPaginas<T>(consulta: (desde: number, hasta: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const filas: T[] = []
  for (let desde = 0; ; desde += 500) {
    const { data, error } = await consulta(desde, desde + 499)
    if (error) throw new Error('No se pudieron consultar todos los registros. Volvé a intentar.')
    filas.push(...(data ?? []))
    if (!data || data.length < 500) return filas
  }
}
