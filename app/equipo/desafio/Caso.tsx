import Image from 'next/image'
import { RUTA_DESAFIO, type FichaDesafio } from '@/lib/desafio-tecnico'

export function Caso({ ficha, secundario = false }: { ficha: FichaDesafio; secundario?: boolean }) {
  const Titulo = secundario ? 'h2' : 'h1'
  return <section aria-label="Caso a resolver" className="reto-caso">
    <div className="reto-contexto"><span>{ficha.titulo}</span><span>{ficha.sede}</span></div>
    <Titulo>{ficha.subtitulo}</Titulo>
    <p className="reto-situacion">{ficha.situacion}</p>
    <p className="reto-consigna">{ficha.consigna}</p>
    <div className="reto-galeria">
      {ficha.fotos.map((foto, i) => {
        const ruta = RUTA_DESAFIO + '/fotos/' + (i + 1)
        return <a key={foto.archivo} href={ruta} target="_blank" rel="noreferrer" aria-label={'Ampliar foto ' + (i + 1) + '. ' + foto.texto}>
          <figure>
            <Image src={foto.miniatura ? ruta + '?vista=miniatura' : ruta} unoptimized width={384} height={512} alt={foto.texto} />
            <figcaption>{foto.etiqueta || foto.texto}</figcaption>
          </figure>
        </a>
      })}
    </div>
  </section>
}
