import { obtenerFormularioPorSlug } from '@/app/actions/formularios'
import FormPublico from './FormPublico'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  let titulo = 'Inscripción'
  let privado = true
  try {
    const res = await obtenerFormularioPorSlug(slug)
    titulo = ('formulario' in res ? res.formulario?.titulo : 'titulo' in res ? res.titulo : 'Inscripción') ?? 'Inscripción'
    privado = Boolean(('noExiste' in res && res.noExiste) || ('privado' in res && res.privado) || 'requiereCodigo' in res || ('formulario' in res && res.formulario?.mostrar_en_cartelera === false))
  } catch { /* La página muestra el error con opción de reintento. */ }
  return { title: `${titulo} | Portal`, description: 'Inscripciones a actividades y capacitaciones de Andrés Merino.', robots: privado ? { index: false, follow: false } : undefined, openGraph: { title: privado ? 'Invitación privada | Portal' : `${titulo} | Portal`, url: privado ? undefined : `https://portal.andresmerino.com.ar/form/${encodeURIComponent(slug)}` } }
}

export default async function FormPublicoPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  let inicial: Awaited<ReturnType<typeof obtenerFormularioPorSlug>>
  try {
    inicial = await obtenerFormularioPorSlug(slug)
  } catch {
    inicial = { error: 'No pudimos cargar el formulario. Intentá nuevamente en unos minutos.', noExiste: false }
  }
  if ('noExiste' in inicial && inicial.noExiste) notFound()
  return <FormPublico key={slug} slug={slug} inicial={inicial} />
}
