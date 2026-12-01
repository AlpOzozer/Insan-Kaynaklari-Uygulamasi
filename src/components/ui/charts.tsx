import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Empty } from './primitives'

const tick = { fill: 'var(--ink-3)', fontSize: 12 }
const tip = { contentStyle: { background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 6, color: 'var(--ink)' }, itemStyle: { color: 'var(--ink)' }, labelStyle: { color: 'var(--ink-2)' }, cursor: { fill: 'var(--surface-2)' } }
type Fmt = (n: number) => string

/** Tek serili yatay çubuk: kategoriler arası büyüklük karşılaştırması */
export function HBars({ data, label, fmt = String }: { data: Array<{ name: string; value: number }>; label: string; fmt?: Fmt }) {
  if (!data.some((d) => d.value)) return <Empty title="Gösterilecek veri yok" />
  return (
    <div style={{ height: Math.max(90, data.length * 40 + 12) }} role="img" aria-label={`${label}: ${data.map((d) => `${d.name} ${fmt(d.value)}`).join(', ')}`}>
      <ResponsiveContainer>
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 84, left: 0, bottom: 0 }}>
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="name" width={100} tick={{ ...tick, fill: 'var(--ink-2)' }} axisLine={{ stroke: 'var(--grid)' }} tickLine={false} />
          <Tooltip {...tip} formatter={(v) => [fmt(Number(v)), label]} />
          <Bar dataKey="value" fill="var(--series-1)" barSize={18} radius={[0, 4, 4, 0]} isAnimationActive={false}>
            <LabelList dataKey="value" position="right" formatter={(v) => fmt(Number(v))} fill="var(--ink)" fontSize={12} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

/** Zaman içinde sütunlar; iki seriye kadar, göstergesi her zaman görünür */
export function Columns({ data, series, fmt = String }: { data: Array<Record<string, string | number>>; series: Array<{ key: string; label: string }>; fmt?: Fmt }) {
  if (!data.some((d) => series.some((s) => d[s.key]))) return <Empty title="Bu aralıkta veri yok" />
  return (
    <div>
      {series.length > 1 && <div className="mb-2 flex gap-4 text-xs text-ink-2">{series.map((s, i) => <span key={s.key} className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: `var(--series-${i + 1})` }} />{s.label}</span>)}</div>}
      <div className="h-52" role="img" aria-label={data.map((d) => `${d.name}: ${series.map((s) => `${s.label} ${fmt(Number(d[s.key]))}`).join(', ')}`).join('; ')}>
        <ResponsiveContainer>
          <BarChart data={data} barGap={2} margin={{ top: 18, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--grid)" />
            <XAxis dataKey="name" tick={tick} axisLine={{ stroke: 'var(--grid)' }} tickLine={false} />
            <YAxis hide allowDecimals={false} />
            <Tooltip {...tip} formatter={(v, k) => [fmt(Number(v)), series.find((s) => s.key === k)?.label ?? String(k)]} />
            {series.map((s, i) => (
              <Bar key={s.key} dataKey={s.key} fill={`var(--series-${i + 1})`} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false}>
                <LabelList dataKey={s.key} position="top" formatter={(v) => (Number(v) ? fmt(Number(v)) : '')} fill="var(--ink-2)" fontSize={11} />
              </Bar>
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
