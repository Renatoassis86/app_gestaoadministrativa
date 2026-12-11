import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import Sidebar from '@/components/layout/Sidebar'
import type { Profile } from '@/types/database'
import { GovernancaBotao } from '@/components/layout/GovernancaBotao'
import { ehDonoGovernanca } from '@/lib/governanca'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single<Profile>()

  if (profile && !profile.is_active) redirect('/login?error=inactive')

  return (
    <div className="flex">
      <Sidebar profile={profile} />
      <div
        className="dashboard-content"
        style={{ marginLeft: 'var(--sidebar-w)', flex: 1, minWidth: 0, minHeight: '100vh', display: 'flex', flexDirection: 'column' }}
      >
        {children}
      </div>
      {ehDonoGovernanca(user.email) && <GovernancaBotao />}
    </div>
  )
}
