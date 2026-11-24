import { redirect } from 'next/navigation'

// La cartelera ahora vive en la home (/). Mantengo /eventos como alias para enlaces/QR viejos.
export default function EventosRedirect() {
  redirect('/')
}
