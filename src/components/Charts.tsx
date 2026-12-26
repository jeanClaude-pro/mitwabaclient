import { useTranslation } from 'react-i18next'
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { fmtDay, fmtNumber } from '../lib/format'

interface Series { key: 'incoming' | 'outgoing' | 'sold' | 'losses'; label: string; color: string }
type Point = Record<Series['key'], number>
type Row = { label: string } & Partial<Point>
const axis = { stroke: 'var(--muted)', fontSize: 12, tickLine: false, axisLine: false } as const
const tip = { contentStyle: { background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 8, color: 'var(--ink)' }, itemStyle: { color: 'var(--ink)' }, labelStyle: { fontWeight: 600 }, cursor: { fill: 'var(--sunken)', stroke: 'var(--line)' } } as const

/** Table equivalent of every chart, for screen readers and anyone who prefers figures. */
function DataTable({ rows, series, head }: { rows: Row[]; series: Series[]; head: string }) {
  const { t } = useTranslation()
  return (
    <details className="mt-2 text-sm"><summary className="inline-flex min-h-9 cursor-pointer items-center text-muted">{t('chart.table')}</summary>
      <div className="max-h-56 overflow-auto"><table className="num w-full"><thead><tr><th scope="col" className="py-1 text-left font-semibold">{head}</th>{series.map((s) => <th key={s.key} scope="col" className="py-1 text-right font-semibold">{s.label}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r.label} className="border-t border-line"><td className="py-1 pr-2">{r.label}</td>{series.map((s) => <td key={s.key} className="py-1 text-right">{fmtNumber(r[s.key] ?? 0)}</td>)}</tr>)}</tbody></table></div>
    </details>
  )
}
export function TimeChart({ buckets, bucket, data, series, kind }: { buckets: string[]; bucket: 'day' | 'week' | 'month'; data: Map<string, Point>; series: Series[]; kind: 'bar' | 'line' }) {
  const { t } = useTranslation()
  const rows: Row[] = buckets.map((b) => { const r: Row = { label: fmtDay(b, bucket === 'month' ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' }) }; for (const s of series) r[s.key] = data.get(b)?.[s.key] ?? 0; return r })
  const common = <><CartesianGrid vertical={false} stroke="var(--chart-grid)" /><XAxis dataKey="label" {...axis} minTickGap={24} /><YAxis {...axis} width={48} allowDecimals={false} tickFormatter={(v: number) => fmtNumber(v)} /><Tooltip {...tip} formatter={(v) => fmtNumber(Number(v))} />{series.length > 1 && <Legend iconType="circle" iconSize={8} formatter={(v: string) => <span style={{ color: 'var(--ink)' }}>{v}</span>} />}</>
  return (
    <><div className="h-64"><ResponsiveContainer width="100%" height="100%">{kind === 'bar'
      ? <BarChart data={rows} barGap={2} barCategoryGap="25%" margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>{common}{series.map((s) => <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />)}</BarChart>
      : <LineChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>{common}{series.map((s) => <Line key={s.key} dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2} dot={rows.length <= 2} activeDot={{ r: 5, stroke: 'var(--surface)', strokeWidth: 2 }} isAnimationActive={false} />)}</LineChart>}</ResponsiveContainer></div><DataTable rows={rows} series={series} head={t('field.date')} /></>
  )
}
/** Ranked magnitudes as plain HTML bars: names wrap and values stay readable at any width. */
export function RankBars({ rows }: { rows: { id: string; name: string; value: number; text: string; onOpen: () => void }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  return <ol className="space-y-3">{rows.map((r) => <li key={r.id}><button type="button" onClick={r.onOpen} className="w-full text-left hover:opacity-80"><span className="flex items-baseline justify-between gap-3"><span className="min-w-0 font-medium break-words">{r.name}</span><span className="num shrink-0 text-sm font-semibold">{r.text}</span></span><span aria-hidden className="mt-1 block h-2 rounded-r bg-sunken"><span className="block h-full rounded-r" style={{ width: `${Math.max(1, (r.value / max) * 100)}%`, background: 'var(--chart-in)' }} /></span></button></li>)}</ol>
}
