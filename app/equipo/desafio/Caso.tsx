import Image from 'next/image'
import { RUTA_DESAFIO, type FichaDesafio } from '@/lib/desafio-tecnico'

export function Caso({ ficha }: { ficha: FichaDesafio }) {
  return <section aria-label="Caso a resolver" className="reto-caso">
    <p className="reto-antetitulo">{ficha.titulo}</p>
    <h1>{ficha.subtitulo}</h1>
    <p className="reto-sede">{ficha.sede}</p>
    <p>{ficha.situacion}</p>
    <p className="reto-consigna">{ficha.consigna}</p>
    <div className="reto-galeria">
      {ficha.fotos.map((foto, i) => {
        const ruta = RUTA_DESAFIO + '/fotos/' + (i + 1)
        return <figure key={foto.archivo}>
          <a href={ruta} target="_blank" rel="noreferrer" aria-label={'Ampliar foto ' + (i + 1) + '. ' + foto.texto}>
            <Image src={ruta} unoptimized width={1200} height={1600} alt={foto.texto} />
          </a>
          <figcaption>{foto.texto}</figcaption>
        </figure>
      })}
    </div>
  </section>
}
