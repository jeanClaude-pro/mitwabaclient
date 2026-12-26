import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Download, FileUp } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Badge, Button, Checkbox, ErrorNote, LinkButton, PageHeader, TableWrap, Td, Th } from '../components/ui'
import { download, get, send, toApiError, upload, type ApiError } from '../lib/api'
import { useErrorText } from '../lib/errors'
import { fmtNumber } from '../lib/format'
import { refreshStock } from '../lib/queries'
import type { ImportBatch } from '../lib/types'

export default function ImportProducts() {
  const { t, i18n } = useTranslation(); const qc = useQueryClient(); const text = useErrorText(); const [id, setId] = useState<string | null>(null); const [busy, setBusy] = useState(false); const [error, setError] = useState<ApiError | null>(null); const [onlyErrors, setOnlyErrors] = useState(false)
  const q = useQuery<ImportBatch, ApiError>({ queryKey: ['import', id], queryFn: () => get(`/products/import/${id}`), enabled: !!id, refetchInterval: (x) => (x.state.data?.status === 'PROCESSING' ? 800 : false) }); const b = id ? q.data : undefined; const finished = b?.status === 'DONE'
  useEffect(() => { if (finished) void Promise.all([refreshStock(qc), qc.invalidateQueries({ queryKey: ['categories'] }), qc.invalidateQueries({ queryKey: ['suppliers'] })]) }, [finished, qc])
  const run = async (fn: () => Promise<ImportBatch>) => { setBusy(true); setError(null); try { const r = await fn(); qc.setQueryData(['import', r.id], r); setId(r.id); setOnlyErrors(r.invalid > 0 && r.status === 'PREVIEW') } catch (e) { setError(toApiError(e)) } finally { setBusy(false) } }
  const pick = (file: File | undefined) => { if (file) void run(() => upload<ImportBatch>('post', '/products/import/preview', new Blob([file], { type: 'application/octet-stream' }), { fileName: file.name })) }
  const confirm = () => { if (b) void run(() => send('post', `/products/import/${b.id}/confirm`)) }
  const template = async () => { try { await download('/products/import/template', { lang: i18n.language }, 'mitwaba-import.xlsx') } catch (e) { toast.error(text(toApiError(e))) } }
  const issue = (code: string) => { const k = [`issues.${code}`, `errors.${code}`].find((x) => i18n.exists(x)); return k ? t(k as 'issues.REQUIRED') : code }
  const label = (f: string) => { const k = `field.${f.replace('Minor', '').replace('initialPieces', 'initialStock')}`; return i18n.exists(k) ? t(k as 'field.name') : f }
  const rows = b?.rows.filter((r) => !onlyErrors || r.status === 'INVALID' || r.status === 'FAILED') ?? []; const done = b ? b.imported + b.failed : 0
  return (
    <>
      <PageHeader title={t('import.title')} back={{ to: '/products', label: t('nav.products') }} />
      {(!b || b.status === 'PREVIEW') && <section className="panel mb-4 space-y-4 p-5"><p className="max-w-2xl text-muted">{t('import.intro')}</p><div className="flex flex-wrap gap-2"><Button variant="secondary" onClick={() => void template()}><Download />{t('import.template')}</Button><label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-primary px-4 font-semibold text-primary-ink focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-gold"><FileUp className="size-[18px]" />{b ? t('import.other') : t('import.choose')}<input type="file" accept=".xlsx,.csv" className="sr-only" disabled={busy} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} /></label></div></section>}
      <ErrorNote error={error ?? q.error} />
      {b && <section className="mt-4 space-y-4">
        <div className="panel space-y-4 p-5" aria-live="polite">
          <div className="flex flex-wrap items-center gap-2"><p className="mr-2 font-bold break-all">{b.fileName}</p>{b.status === 'PREVIEW' ? <><Badge tone="ok">{t('import.valid', { count: b.valid })}</Badge>{b.invalid > 0 && <Badge tone="danger">{t('import.invalid', { count: b.invalid })}</Badge>}</> : <><Badge tone="ok">{t('import.imported', { count: b.imported })}</Badge>{b.failed > 0 && <Badge tone="danger">{t('import.failed', { count: b.failed })}</Badge>}</>}</div>
          {b.status === 'PREVIEW' && <><p className="text-muted">{b.valid ? t('import.confirmText') : t('import.nothing')}</p><Button busy={busy} disabled={!b.valid} onClick={confirm}>{t('import.confirm', { count: b.valid })}</Button></>}
          {b.status === 'PROCESSING' && <><progress className="h-2 w-full accent-[var(--chart-in)]" value={done} max={done + b.valid} aria-label={t('import.progress')} /><p className="num text-muted">{fmtNumber(done)} / {fmtNumber(done + b.valid)}</p>{b.stalled && <Button variant="secondary" busy={busy} onClick={confirm}>{t('import.resume')}</Button>}</>}
          {finished && <div className="flex flex-wrap items-center gap-3"><CheckCircle2 className="size-6 text-ok" /><p className="font-semibold">{t('import.done')}</p><LinkButton to="/products">{t('nav.products')}</LinkButton><Button variant="ghost" onClick={() => setId(null)}>{t('import.other')}</Button></div>}
        </div>
        <Checkbox label={t('import.onlyErrors')} checked={onlyErrors} onChange={(e) => setOnlyErrors(e.target.checked)} />
        {rows.length > 0 && <TableWrap label={t('import.title')}><table className="w-full"><thead><tr><Th right>{t('import.row')}</Th><Th>{t('field.name')}</Th><Th>{t('field.category')}</Th><Th right>{t('field.initialStock')}</Th><Th>{t('field.status')}</Th></tr></thead><tbody className="divide-y divide-line">{rows.slice(0, 200).map((r) => <tr key={r.row}><Td right>{r.row}</Td><Td>{String(r.data.name ?? '')}</Td><Td>{String(r.data.category ?? '')}</Td><Td right>{fmtNumber(Number(r.data.initialPieces ?? 0))}</Td><Td>{r.errors.length ? <ul className="text-sm text-danger">{r.errors.map((e) => <li key={e.field + e.code}><strong>{label(e.field)}</strong> : {issue(e.code)}</li>)}</ul> : r.status === 'FAILED' ? <span className="text-sm text-danger">{issue(r.error ?? 'INTERNAL_ERROR')}</span> : <Badge tone="ok">{t(r.status === 'IMPORTED' ? 'import.rowImported' : 'import.rowValid')}</Badge>}</Td></tr>)}</tbody></table></TableWrap>}
        {rows.length > 200 && <p className="text-sm text-muted">{t('import.more', { count: rows.length - 200 })}</p>}
      </section>}
    </>
  )
}
