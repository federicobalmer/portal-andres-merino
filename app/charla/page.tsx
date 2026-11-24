import { obtenerPremiosCharla } from '@/app/actions/config'
import CharlaForm from './CharlaForm'

export default async function CharlaPage() {
  const premios = await obtenerPremiosCharla()
  return <CharlaForm premios={premios} />
}
