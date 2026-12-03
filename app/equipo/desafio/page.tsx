import { randomUUID } from 'node:crypto'
import { configuracionDesafio, tieneAccesoDesafio } from '@/lib/desafio-interno'
import { CRITERIOS } from '@/lib/desafio-tecnico'
import { Marca } from './Marca'
import { Caso } from './Caso'
import { Acceso } from './Acceso'
import { Propuesta } from './Propuesta'

export default async function DesafioVendedores() {
  if (!await tieneAccesoDesafio('vendedores')) return <><Marca /><Acceso rol="vendedores" /></>
  const { ficha } = await configuracionDesafio()
  return <div className="reto-vendedores">
    <Marca rol="vendedores" />
    <div className="reto-participacion">
      <div>
        <Caso ficha={ficha} />
        <details className="reto-criterios reto-rubrica">
          <summary>Evaluación · 100 puntos</summary>
          <ul>{CRITERIOS.map(c => <li key={c.nombre}><strong>{c.nombre} · {c.maximo} puntos.</strong> {c.detalle}</li>)}</ul>
        </details>
      </div>
      <Propuesta preguntas={ficha.preguntas} envio={randomUUID()} />
    </div>
  </div>
}
