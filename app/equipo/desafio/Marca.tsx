import Image from 'next/image'
import Link from 'next/link'
import { haySesionAdmin } from '@/lib/admin-session'
import { salirDesafio } from '@/app/actions/desafio'
import type { RolDesafio } from '@/lib/desafio-tecnico'

export async function Marca({ rol }: { rol?: RolDesafio }) {
  const desdeAdmin = rol === 'jurado' && await haySesionAdmin()
  return <header className="reto-marca">
    <Image src="/logo-andres-merino-blanco.svg" width={108} height={56} alt="Andrés Merino Pinturerías" />
    {desdeAdmin ? <Link href="/admin/desafio" prefetch={false}>Volver al panel</Link> : rol === 'vendedores' &&
      <form action={salirDesafio.bind(null, rol)}><button className="reto-salir">Cerrar acceso</button></form>}
  </header>
}
