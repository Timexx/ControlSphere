import { redirect } from 'next/navigation'
import { machineHref } from '@/components/security/situation'

/** Everything about the security of one machine is on its own page. */
export default async function SecurityDetailRedirect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  redirect(machineHref(id, 'luecken'))
}
