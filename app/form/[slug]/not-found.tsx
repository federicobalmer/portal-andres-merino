import Link from 'next/link'
export default function FormularioNoEncontrado() {
  return <main className="registration-page"><div className="public-success"><h1>Evento no encontrado</h1><p>Revisá el enlace o consultá la agenda.</p><Link className="text-link" href="/">Volver a la agenda</Link></div></main>
}
