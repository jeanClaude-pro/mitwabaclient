import { Download, Share, SquarePlus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useUi } from '../stores/ui'
import { Button, Dialog } from './ui'

// iPadOS presents itself as a Mac; touch tells them apart.
const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)

/** Visible only where installing is possible: Chrome's own dialog when it is offered, steps on iPhone and iPad. */
export function InstallButton({ className, onDark }: { className?: string; onDark?: boolean }) {
  const { t } = useTranslation(); const prompt = useUi((s) => s.installPrompt); const installed = useUi((s) => s.installed); const install = useUi((s) => s.install); const [steps, setSteps] = useState(false)
  if (installed || (!prompt && !isApple())) return null
  return (
    <>
      <Button variant="ghost" className={`${onDark ? 'text-ivory hover:bg-white/10' : ''} ${className ?? ''}`} onClick={() => (prompt ? void install() : setSteps(true))}><Download />{t('pwa.install')}</Button>
      {steps && <Dialog title={t('pwa.install')} onClose={() => setSteps(false)}><ol className="space-y-4 text-left">
        <li className="flex items-start gap-3"><Share aria-hidden className="mt-0.5 size-6 shrink-0" />{t('pwa.iosShare')}</li><li className="flex items-start gap-3"><SquarePlus aria-hidden className="mt-0.5 size-6 shrink-0" />{t('pwa.iosAdd')}</li></ol><p className="mt-4 text-sm text-muted">{t('pwa.iosBrowser')}</p></Dialog>}
    </>
  )
}
