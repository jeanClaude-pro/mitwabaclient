import { useTranslation } from 'react-i18next'
import { PasswordForm } from '../components/PasswordForm'
import { Button } from '../components/ui'
import { useSession } from '../stores/session'

export function NewPassword() {
  const { t } = useTranslation(); const done = useSession((s) => s.passwordChanged); const signOut = useSession((s) => s.signOut)
  return <main className="mx-auto max-w-md p-6 pt-16"><h1 className="text-2xl font-bold">{t('auth.mustChange')}</h1><p className="mt-1 mb-6 text-muted">{t('auth.mustChangeText')}</p><PasswordForm onDone={done} /><Button variant="ghost" className="mt-3" onClick={() => void signOut()}>{t('auth.signOut')}</Button></main>
}
