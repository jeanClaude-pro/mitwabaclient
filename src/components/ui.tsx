import { clsx } from 'clsx'
import { AlertTriangle, ChevronLeft, ChevronRight, Inbox, Loader2, RefreshCw, X } from 'lucide-react'
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { twMerge } from 'tailwind-merge'
import type { ApiError } from '../lib/api'
import { fmtNumber, statusName } from '../lib/format'
import { useErrorText } from '../lib/errors'
import type { PageMeta, StockStatus } from '../lib/types'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'gold'
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-primary text-primary-ink hover:opacity-90', secondary: 'border border-line bg-surface text-ink hover:bg-sunken', ghost: 'text-ink hover:bg-sunken', danger: 'bg-[#a8322a] text-white hover:opacity-90', gold: 'bg-gold text-[#1d1608] hover:brightness-105',
}
const base = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 font-semibold transition active:scale-[0.98] disabled:opacity-55 disabled:active:scale-100 [&_svg]:size-[18px] [&_svg]:shrink-0'
export function Button({ variant = 'primary', busy, className, children, disabled, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; busy?: boolean }) {
  return <button type="button" {...p} disabled={disabled || busy} aria-busy={busy || undefined} className={twMerge(base, VARIANTS[variant], className)}>{busy && <Loader2 className="animate-spin" aria-hidden />}{children}</button>
}
export function LinkButton({ to, variant = 'secondary', className, children }: { to: string; variant?: Variant; className?: string; children: ReactNode }) { return <Link to={to} className={twMerge(base, VARIANTS[variant], className)}>{children}</Link> }
export function IconButton({ label, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) { return <button type="button" aria-label={label} title={label} {...p} className={twMerge('relative inline-flex size-11 items-center justify-center rounded-lg text-current hover:bg-sunken disabled:opacity-50 [&_svg]:size-5', className)} /> }

export function Field({ label, error, hint, optional, children }: { label: string; error?: string | undefined; hint?: ReactNode; optional?: boolean; children: (a: { id: string; 'aria-invalid': boolean; 'aria-describedby': string | undefined }) => ReactNode }) {
  const id = useId(); const { t } = useTranslation()
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">{label}{optional && <span className="font-normal text-muted"> · {t('common.optional')}</span>}</label>
      {children({ id, 'aria-invalid': !!error, 'aria-describedby': error || hint ? `${id}-d` : undefined })}
      {(error || hint) && <p id={`${id}-d`} role={error ? 'alert' : undefined} className={clsx('mt-1 text-sm', error ? 'text-danger' : 'text-muted')}>{error ?? hint}</p>}
    </div>
  )
}
export function Input({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) { return <input {...p} className={twMerge('field', className)} /> }
export function Select({ className, ...p }: SelectHTMLAttributes<HTMLSelectElement>) { return <select {...p} className={twMerge('field pr-8', className)} /> }
/** Two bare date boxes side by side do not say which is which, so the word is inside. */
export function DateInput({ label, className, ...p }: InputHTMLAttributes<HTMLInputElement> & { label: string }) { return <label className={twMerge('field flex items-center gap-2 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-gold', className)}><span className="text-sm text-muted">{label}</span><input type="date" {...p} className="min-w-0 flex-1 bg-transparent text-sm outline-none" /></label> }
export function Avatar({ name, muted }: { name: string; muted?: boolean }) { return <span aria-hidden className={clsx('flex size-11 shrink-0 items-center justify-center rounded-full font-bold', muted ? 'bg-sunken text-muted' : 'bg-brand text-ivory')}>{name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}</span> }
export function Checkbox({ label, hint, ...p }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  return <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2"><input type="checkbox" {...p} className="mt-0.5 size-5 shrink-0 accent-[var(--primary)]" /><span><span className="font-medium">{label}</span>{hint && <span className="block text-sm text-muted">{hint}</span>}</span></label>
}

/** Native <dialog>: focus trap, Escape and inert background come from the browser. A sheet on phones, centred on larger screens. */
export function Dialog({ title, onClose, children, wide, locked }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; locked?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null); const { t } = useTranslation(); const id = useId()
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); return () => d?.close() }, [])
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); if (!locked) onClose() }} onClick={(e) => { if (e.target === ref.current && !locked) onClose() }}
      className={clsx('m-0 mt-auto max-h-[92dvh] w-full max-w-none flex-col overflow-hidden rounded-t-2xl bg-surface p-0 text-ink shadow-xl open:flex sm:m-auto sm:rounded-2xl', wide ? 'sm:max-w-2xl' : 'sm:max-w-lg')}>
      <header className="flex items-center justify-between gap-3 border-b border-line py-2 pr-2 pl-5"><h2 id={id} className="text-lg font-bold">{title}</h2><IconButton label={t('common.close')} onClick={onClose} disabled={locked}><X /></IconButton></header>
      <div className="overflow-y-auto overscroll-contain px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">{children}</div>
    </dialog>
  )
}
export function Confirm({ title, message, action, onConfirm, onClose, busy, danger, disabled, error, children }: { title: string; message: ReactNode; action: string; onConfirm: () => void; onClose: () => void; busy?: boolean; danger?: boolean; disabled?: boolean; error?: ApiError | null; children?: ReactNode }) {
  const { t } = useTranslation()
  return <Dialog title={title} onClose={onClose} locked={!!busy}><div className="space-y-4"><div className="text-muted">{message}</div>{children}<ErrorNote error={error} /><Actions><Button variant="secondary" onClick={onClose} disabled={busy}>{t('common.cancel')}</Button><Button variant={danger ? 'danger' : 'primary'} busy={!!busy} disabled={disabled} onClick={onConfirm}>{action}</Button></Actions></div></Dialog>
}
export const Actions = ({ children }: { children: ReactNode }) => <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">{children}</div>

export function Badge({ tone = 'neutral', children }: { tone?: 'neutral' | 'ok' | 'warn' | 'danger'; children: ReactNode }) {
  return <span className={clsx('inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[13px] font-semibold whitespace-nowrap', { neutral: 'bg-sunken text-ink', ok: 'bg-ok-soft text-ok', warn: 'bg-warn-soft text-warn', danger: 'bg-danger-soft text-danger' }[tone])}>{children}</span>
}
export const StockBadge = ({ status }: { status: StockStatus }) => <Badge tone={status === 'OUT' ? 'danger' : status === 'LOW' ? 'warn' : 'ok'}>{statusName(status)}</Badge>
export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={twMerge('h-4 animate-pulse rounded-md bg-sunken', className)} />
export function ListSkeleton({ rows = 6 }: { rows?: number }) { const { t } = useTranslation(); return <div role="status" aria-label={t('common.loading')} className="panel divide-y divide-line">{Array.from({ length: rows }, (_, i) => <div key={i} className="flex items-center gap-4 p-4"><Skeleton className="size-10 rounded-lg" /><div className="flex-1 space-y-2"><Skeleton className="w-1/2" /><Skeleton className="h-3 w-1/3" /></div><Skeleton className="w-14" /></div>)}</div> }
export function Empty({ title, children, icon }: { title: string; children?: ReactNode; icon?: ReactNode }) { return <div className="panel flex flex-col items-center gap-3 px-6 py-12 text-center"><span className="text-muted [&_svg]:size-8">{icon ?? <Inbox />}</span><p className="font-semibold">{title}</p>{children && <div className="max-w-md text-muted">{children}</div>}</div> }
export function ErrorNote({ error }: { error?: ApiError | null | undefined }) { const text = useErrorText(); return error ? <p role="alert" className="flex gap-2 rounded-lg bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger"><AlertTriangle className="mt-0.5 size-4 shrink-0" />{text(error)}</p> : null }
export function ErrorState({ error, onRetry }: { error: ApiError; onRetry: () => void }) { const text = useErrorText(); const { t } = useTranslation(); return <Empty title={text(error)} icon={<AlertTriangle />}><Button variant="secondary" onClick={onRetry}><RefreshCw />{t('common.retry')}</Button></Empty> }

export function PageHeader({ title, back, children, subtitle }: { title: string; subtitle?: ReactNode; back?: { to: string; label: string }; children?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <div className="min-w-0">{back && <Link to={back.to} className="-ml-1 mb-1 inline-flex min-h-8 items-center gap-1 text-sm font-medium text-muted hover:text-ink"><ChevronLeft className="size-4" />{back.label}</Link>}<h1 className="text-2xl leading-tight font-bold break-words">{title}</h1>{subtitle && <div className="mt-0.5 text-muted">{subtitle}</div>}</div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </header>
  )
}
export function Pagination({ meta, onPage }: { meta: PageMeta; onPage: (p: number) => void }) {
  const { t } = useTranslation()
  if (meta.total === 0) return null
  return <nav aria-label={t('common.pagination')} className="mt-3 flex items-center justify-between gap-3 text-sm text-muted"><span className="num">{fmtNumber((meta.page - 1) * meta.limit + 1)}–{fmtNumber(Math.min(meta.page * meta.limit, meta.total))} / {fmtNumber(meta.total)}</span>{meta.pages > 1 && <span className="flex gap-1"><IconButton label={t('common.previous')} disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)}><ChevronLeft /></IconButton><IconButton label={t('common.next')} disabled={meta.page >= meta.pages} onClick={() => onPage(meta.page + 1)}><ChevronRight /></IconButton></span>}</nav>
}
export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return <div role="group" aria-label={label} className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg bg-sunken p-1">{options.map((o) => <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)} className={clsx('min-h-9 rounded-md px-3 text-sm font-semibold whitespace-nowrap', value === o.value ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink')}>{o.label}</button>)}</div>
}
/** Scrolls inside itself on narrow screens, so the page never does. */
export const TableWrap = ({ children, label }: { children: ReactNode; label: string }) => <div role="region" aria-label={label} tabIndex={0} className="panel overflow-x-auto">{children}</div>
export const Th = ({ children, right, ...p }: { children?: ReactNode; right?: boolean; 'aria-sort'?: 'ascending' | 'descending' | 'none' }) => <th scope="col" {...p} className={clsx('border-b border-line px-3 py-2.5 text-[13px] font-semibold whitespace-nowrap text-muted', right ? 'text-right' : 'text-left')}>{children}</th>
export const Td = ({ children, right, className }: { children?: ReactNode; right?: boolean; className?: string }) => <td className={clsx('px-3 py-2.5 align-top', right && 'num text-right whitespace-nowrap', className)}>{children}</td>
