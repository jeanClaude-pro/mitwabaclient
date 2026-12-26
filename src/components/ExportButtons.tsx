import { FileSpreadsheet, FileText } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { download, toApiError } from '../lib/api'
import { useErrorText } from '../lib/errors'
import { Button } from './ui'

export function ExportButtons({ report, params }: { report: string; params: Record<string, string | undefined> }) {
  const { t, i18n } = useTranslation(); const text = useErrorText(); const [busy, setBusy] = useState<string | null>(null)
  const run = async (format: 'pdf' | 'xlsx') => { setBusy(format); try { await download(`/reports/${report}/export`, { ...params, format, lang: i18n.language }, `mitwaba-${report}.${format}`) } catch (e) { toast.error(text(toApiError(e))) } finally { setBusy(null) } }
  return <><Button variant="secondary" busy={busy === 'pdf'} disabled={!!busy} onClick={() => void run('pdf')} aria-label={t('common.exportPdf')}><FileText />PDF</Button><Button variant="secondary" busy={busy === 'xlsx'} disabled={!!busy} onClick={() => void run('xlsx')} aria-label={t('common.exportExcel')}><FileSpreadsheet />Excel</Button></>
}
