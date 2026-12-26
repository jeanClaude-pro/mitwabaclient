import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Dialog } from './ui'

type NativeDetector = { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> }
/** Uses the browser's own detector where it exists (Android); loads the ZXing decoder only where it does not (iPhone, desktop). */
export function Scanner({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const { t } = useTranslation(); const video = useRef<HTMLVideoElement>(null); const done = useRef(onCode); const [failed, setFailed] = useState(false)
  useEffect(() => { done.current = onCode }, [onCode])
  useEffect(() => {
    let stop = false; let stream: MediaStream | null = null; let controls: { stop: () => void } | null = null
    const found = (c: string) => { if (stop) return; stop = true; navigator.vibrate?.(60); done.current(c) }
    const start = async () => {
      const el = video.current; if (!el) return
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
      if (stop) { stream.getTracks().forEach((x) => x.stop()); return }
      const Native = (window as unknown as { BarcodeDetector?: new () => NativeDetector }).BarcodeDetector
      if (Native) {
        el.srcObject = stream; await el.play(); const detector = new Native()
        const tick = async () => { if (stop) return; const [c] = await detector.detect(el).catch(() => []); if (c?.rawValue) found(c.rawValue); else setTimeout(() => void tick(), 180) }
        void tick()
      } else { const { BrowserMultiFormatReader } = await import('@zxing/browser'); controls = await new BrowserMultiFormatReader().decodeFromStream(stream, el, (r) => { if (r) found(r.getText()) }); if (stop) controls.stop() }
    }
    start().catch(() => { if (!stop) setFailed(true) })
    return () => { stop = true; controls?.stop(); stream?.getTracks().forEach((x) => x.stop()) }
  }, [])
  return <Dialog title={t('scan.title')} onClose={onClose}>{failed ? <p role="alert" className="text-muted">{t('scan.unavailable')}</p> : <><div className="relative overflow-hidden rounded-xl bg-black"><video ref={video} playsInline muted className="aspect-[4/3] w-full object-cover" /><div aria-hidden className="absolute inset-x-[12%] top-1/2 h-24 -translate-y-1/2 rounded-lg border-2 border-gold" /></div><p className="mt-3 text-center text-muted">{t('scan.hint')}</p></>}</Dialog>
}
