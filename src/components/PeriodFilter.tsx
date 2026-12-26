import { useTranslation } from 'react-i18next'
import { today } from '../lib/format'
import { Input, Segmented } from './ui'

const PERIODS = ['today', 'week', 'month', 'year', 'custom'] as const
export interface PeriodValue { period: string; from: string; to: string }
export function PeriodFilter({ value, onChange }: { value: PeriodValue; onChange: (v: PeriodValue) => void }) {
  const { t } = useTranslation(); const p = PERIODS.find((x) => x === value.period) ?? 'month'
  const choose = (period: (typeof PERIODS)[number]) => onChange(period === 'custom' ? { period, from: value.from || `${today().slice(0, 8)}01`, to: value.to || today() } : { period, from: '', to: '' })
  return (
    <div className="flex max-w-full flex-wrap items-center gap-2">
      <Segmented label={t('period.label')} value={p} onChange={choose} options={PERIODS.map((x) => ({ value: x, label: t(`period.${x}`) }))} />
      {p === 'custom' && <div className="flex items-center gap-2">
        <Input type="date" aria-label={t('period.from')} value={value.from} max={value.to || undefined} onChange={(e) => e.target.value && onChange({ period: p, from: e.target.value, to: value.to })} className="w-auto" /><span aria-hidden>–</span>
        <Input type="date" aria-label={t('period.to')} value={value.to} min={value.from || undefined} onChange={(e) => e.target.value && onChange({ period: p, from: value.from, to: e.target.value })} className="w-auto" />
      </div>}
    </div>
  )
}
