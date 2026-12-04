import Image from 'next/image'
import type { ReactNode } from 'react'
import { RUTA_DESAFIO, ultimoMinutoParaParticipar, type FichaDesafio } from '@/lib/desafio-tecnico'

export function Caso({ ficha, cierre, secundario = false, children }: { ficha: FichaDesafio; cierre: string | null; secundario?: boolean; children?: ReactNode }) {
  const Titulo = secundario ? 'h2' : 'h1'
  const fotos = ficha.fotos.map((foto, i) => {
    const ruta = RUTA_DESAFIO + '/fotos/' + (i + 1)
    return <a key={foto.archivo} href={ruta} target="_blank" rel="noreferrer" aria-label={'Ampliar foto ' + (i + 1) + '. ' + foto.texto}>
      <figure>
        <Image src={foto.miniatura ? ruta + '?vista=miniatura' : ruta} unoptimized width={384} height={336} loading={i < 3 ? 'eager' : 'lazy'} alt={foto.texto} />
        <figcaption>{foto.etiqueta || foto.texto}</figcaption>
      </figure>
    </a>
  })
  const adicionales = fotos.slice(3)
  return <section aria-label="Caso a resolver" className="reto-caso">
    <div className="reto-contexto"><span>{ficha.titulo}</span><span>{ficha.sede}</span></div>
    <Titulo>{ficha.subtitulo}</Titulo>
    {cierre && <p className="reto-fecha">Hasta el {ultimoMinutoParaParticipar(cierre)}</p>}
    <p className="reto-situacion">{ficha.situacion}</p>
    <p className="reto-consigna">{ficha.consigna}</p>
    <div className="reto-galeria">{fotos.slice(0, 3)}</div>
    <div className="reto-detalles">
      {adicionales.length > 0 && <details className="reto-otras-fotos">
        <summary>{adicionales.length === 1 ? 'Una foto más' : adicionales.length + ' fotos más'}</summary>
        <div className="reto-galeria">{adicionales}</div>
      </details>}
      {children}
    </div>
  </section>
}
