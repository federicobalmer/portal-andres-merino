import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ID_DESAFIO, RUTA_DESAFIO, rankingPropuestas } from '@/lib/desafio-tecnico'
import { configuracionConAcceso } from '@/lib/desafio-interno'
import { supabase } from '@/lib/supabase'
import { leerPaginas } from '@/lib/paginacion'
import { Acceso } from '../Acceso'
import { Marca } from '../Marca'
import { Caso } from '../Caso'
import { Evaluacion } from './Evaluacion'

const RUTA_JURADO = RUTA_DESAFIO + '/jurado'

export default async function Jurado({ searchParams }: { searchParams: Promise<{ propuesta?: string }> }) {
  const config = await configuracionConAcceso('jurado')
  if (!config) return <><Marca /><Acceso rol="jurado" /></>
  const { ficha, cierre_at } = config
  const { propuesta } = await searchParams

  if (propuesta !== undefined) {
    if (typeof propuesta !== 'string' || !/^[1-9]\d{0,9}$/.test(propuesta)) notFound()
    // El jurado recibe únicamente el contenido técnico de la propuesta.
    const { data, error } = await supabase.from('desafios_propuestas')
      .select('id,respuestas,puntos,observacion,revision').eq('desafio', ID_DESAFIO).eq('id', propuesta).maybeSingle()
    if (error) throw new Error('No se pudo consultar la propuesta.')
    if (!data) notFound()
    return <>
      <Marca rol="jurado" />
      <Link className="reto-volver" href={RUTA_JURADO} prefetch={false}>← Volver a propuestas</Link>
      <section className="reto-panel">
        <h1>Propuesta N.º {data.id}</h1>
        <dl className="reto-respuestas">{ficha.preguntas.map((p, i) => <div key={p}>
          <dt>{i + 1}. {p}</dt><dd>{data.respuestas[i]}</dd>
        </div>)}</dl>
      </section>
      <Evaluacion key={data.id + '-' + data.revision} id={data.id} revision={data.revision} puntos={data.puntos} observacion={data.observacion} />
    </>
  }

  const propuestas = await leerPaginas((desde, hasta) => supabase.from('desafios_propuestas')
    .select('id,total').eq('desafio', ID_DESAFIO).order('id').range(desde, hasta))
  const { ranking, pendientes } = rankingPropuestas(propuestas)
  return <>
    <Marca rol="jurado" />
    <p className="reto-antetitulo">{ficha.titulo} · Jurado</p>
    <h1 className="reto-titulo">Evaluación de propuestas</h1>
    <p className="reto-subtitulo">{propuestas.length} propuestas · {ranking.length} evaluadas · {pendientes.length} por evaluar</p>
    <details className="reto-criterios"><summary>Consultar el caso y las fotografías</summary><Caso ficha={ficha} cierre={cierre_at} secundario /></details>
    {!propuestas.length && <section className="reto-panel"><p>Todavía no se recibieron propuestas.</p></section>}
    {pendientes.length > 0 && <section className="reto-panel">
      <h2>Por evaluar</h2>
      <ul className="reto-lista">{pendientes.map(p => <li key={p.id}>
        <Link href={RUTA_JURADO + '?propuesta=' + p.id} prefetch={false}>Propuesta N.º {p.id}</Link>
        <span>Evaluar</span>
      </li>)}</ul>
    </section>}
    {ranking.length > 0 && <section className="reto-panel">
      <h2>Ranking</h2>
      <p className="reto-ayuda">De mayor a menor puntaje. Podés abrir cualquier propuesta para corregir su evaluación.</p>
      <ol className="reto-lista reto-ranking">{ranking.map(p => <li key={p.id} className={p.puesto <= 3 ? 'reto-podio' : undefined}>
        <span className="reto-puesto">{p.puesto}.º</span>
        <Link href={RUTA_JURADO + '?propuesta=' + p.id} prefetch={false}>Propuesta N.º {p.id}</Link>
        <strong>{p.total} / 100</strong>
      </li>)}</ol>
    </section>}
    <p className="reto-nota">La solución elegida requiere validación técnica antes de ejecutarse.</p>
  </>
}
