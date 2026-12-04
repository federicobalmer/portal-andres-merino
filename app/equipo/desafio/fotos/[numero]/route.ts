import { BUCKET_DESAFIO, configuracionDesafio, tieneAccesoDesafio } from '@/lib/desafio-interno'
import { ID_DESAFIO } from '@/lib/desafio-tecnico'
import { supabase } from '@/lib/supabase'

export async function GET(req: Request, { params }: { params: Promise<{ numero: string }> }) {
  const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff' }
  if (!await tieneAccesoDesafio('vendedores') && !await tieneAccesoDesafio('jurado')) return new Response(null, { status: 403, headers })
  const { numero } = await params
  if (!/^[1-9]\d*$/.test(numero)) return new Response(null, { status: 404, headers })
  const { ficha } = await configuracionDesafio()
  const foto = ficha.fotos[Number(numero) - 1]
  if (!foto) return new Response(null, { status: 404, headers })
  const deposito = supabase.storage.from(BUCKET_DESAFIO)
  const archivo = new URL(req.url).searchParams.get('vista') === 'miniatura' && foto.miniatura ? foto.miniatura : foto.archivo
  let imagen = await deposito.download(ID_DESAFIO + '/' + archivo)
  if (imagen.error && archivo !== foto.archivo) imagen = await deposito.download(ID_DESAFIO + '/' + foto.archivo)
  if (imagen.error || !imagen.data) return new Response(null, { status: 503, headers })
  return new Response(imagen.data, { headers: { ...headers, 'Content-Type': 'image/webp' } })
}
