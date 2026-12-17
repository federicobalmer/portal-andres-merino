import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { haySesionAdmin } from '@/lib/admin-session'
import { configuracionDesafio } from '@/lib/desafio-interno'
import { ID_DESAFIO, RUTA_DESAFIO, rankingPropuestas, ultimoMinutoParaParticipar } from '@/lib/desafio-tecnico'
import { supabase } from '@/lib/supabase'
import { leerPaginas } from '@/lib/paginacion'
import { Invitacion } from './Invitacion'
import '../../equipo/desafio/desafio.css'

export const metadata: Metadata = { title: 'Actividad interna · Andrés Merino', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

export default async function AdminDesafio() {
  if (!await haySesionAdmin()) redirect('/admin')
  const [config, propuestas] = await Promise.all([
    configuracionDesafio(),
    leerPaginas((desde, hasta) => supabase.from('desafios_propuestas').select('id,nombre,sucursal,total')
      .eq('desafio', ID_DESAFIO).order('id').range(desde, hasta)),
  ])
  const { ranking, pendientes } = rankingPropuestas(propuestas)
  return <main className="reto"><div className="reto-contenido">
    <header className="reto-marca">
      <Image src="/logo-andres-merino-blanco.svg" width={108} height={56} alt="Andrés Merino Pinturerías" />
      <Link href="/admin" prefetch={false}>Volver al panel</Link>
    </header>
    <p className="reto-antetitulo">Equipo interno</p>
    <h1 className="reto-titulo">{config.ficha.titulo}</h1>
    <p className="reto-subtitulo">{config.ficha.subtitulo} · {config.ficha.sede}
      {config.cierre_at && <><br />Cierre de propuestas · {ultimoMinutoParaParticipar(config.cierre_at)}</>}
    </p>
    <section className="reto-panel">
      <h2>Invitaciones</h2>
      <p className="reto-ayuda">Cada enlace da acceso a quien lo recibe. Compartilo sólo con el grupo indicado.</p>
      <div className="reto-invitaciones">
        <Invitacion rol="vendedores" clave={config.clave_vendedores} />
        <Invitacion rol="jurado" clave={config.clave_jurado} equipo={config.ficha.jurado} />
      </div>
    </section>
    <section className="reto-panel">
      <h2>Resultados</h2>
      <p className="reto-ayuda">{propuestas.length} propuestas recibidas · {ranking.length} evaluadas · {pendientes.length} por evaluar</p>
      {ranking.length > 0 && <><h3>Ranking</h3><ol className="reto-lista reto-ranking">{ranking.map(p => <li key={p.id} className={p.puesto <= 3 ? 'reto-podio' : undefined}>
        <span className="reto-puesto">{p.puesto}.º</span>
        <div><strong>{p.nombre}</strong><small>{p.sucursal} · Propuesta N.º {p.id}</small></div>
        <Link href={RUTA_DESAFIO + '/jurado?propuesta=' + p.id} prefetch={false}>{p.total} / 100</Link>
      </li>)}</ol></>}
      {pendientes.length > 0 && <><h3>Por evaluar</h3><ul className="reto-lista">{pendientes.map(p => <li key={p.id}>
        <div><strong>{p.nombre}</strong><small>{p.sucursal} · Propuesta N.º {p.id}</small></div>
        <Link href={RUTA_DESAFIO + '/jurado?propuesta=' + p.id} prefetch={false}>Evaluar</Link>
      </li>)}</ul></>}
      <Link className="reto-enlace" href={RUTA_DESAFIO + '/jurado'} prefetch={false}>Abrir vista del jurado</Link>
    </section>
  </div></main>
}
