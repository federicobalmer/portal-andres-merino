import { randomUUID } from 'node:crypto'
import { configuracionDesafio, tieneAccesoDesafio } from '@/lib/desafio-interno'
import { CRITERIOS, plazoTerminado } from '@/lib/desafio-tecnico'
import { Marca } from './Marca'
import { Caso } from './Caso'
import { Acceso } from './Acceso'
import { Propuesta } from './Propuesta'

export default async function DesafioVendedores() {
  if (!await tieneAccesoDesafio('vendedores')) return <><Marca /><Acceso rol="vendedores" /></>
  const { ficha, cierre_at } = await configuracionDesafio()
  return <div className="reto-vendedores">
    <Marca rol="vendedores" />
    <div className="reto-participacion">
      <Caso ficha={ficha} cierre={cierre_at}>
        <details className="reto-criterios reto-rubrica">
          <summary>Evaluación · 100 puntos</summary>
          <ul>{CRITERIOS.map(c => <li key={c.nombre}><strong>{c.nombre} · {c.maximo} puntos.</strong> {c.detalle}</li>)}</ul>
        </details>
      </Caso>
      {plazoTerminado(cierre_at)
        ? <section className="reto-panel"><h2>Recepción de propuestas cerrada</h2><p>Gracias por participar en el desafío.</p></section>
        : <Propuesta preguntas={ficha.preguntas} envio={randomUUID()} />}
    </div>
  </div>
}
