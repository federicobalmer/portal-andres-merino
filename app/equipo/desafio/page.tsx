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
  return <>
    <Marca rol="vendedores" />
    <Caso ficha={ficha} />
    <details className="reto-criterios">
      <summary>Cómo se evalúa la propuesta · 100 puntos</summary>
      <ul>{CRITERIOS.map(c => <li key={c.nombre}><strong>{c.nombre} · {c.maximo} puntos.</strong> {c.detalle}</li>)}</ul>
    </details>
    <Propuesta preguntas={ficha.preguntas} envio={randomUUID()} />
  </>
}
