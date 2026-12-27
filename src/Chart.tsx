import { useState, useId } from 'react'
import { ChevronDown } from 'lucide-react'
import { money, monthName, series, thaiDate } from './model'
import { Empty, PanelHead, useApp } from './shared'

function tickLabel(baht: number) {
  if (baht >= 1_000_000) return baht / 1_000_000 + 'M'
  if (baht >= 10_000) return baht / 1_000 + 'k'
  return baht.toLocaleString('en-US', { maximumFractionDigits: 2 })
}

// Limit the tangent at each sample so the interpolated curve stays within the data.
function curve(y: number[], dx: number) {
  const slopes = y.slice(1).map((v, i) => v - y[i])
  const m = y.map((_, i) => {
    if (!i) return slopes[0]
    if (i === slopes.length) return slopes[i - 1]
    const a = slopes[i - 1],
      b = slopes[i]
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
  })
  return y
    .map((v, i) => {
      if (!i) return 'M0 ' + v
      const first = [(i - 2 / 3) * dx, y[i - 1] + m[i - 1] / 3]
      const second = [(i - 1 / 3) * dx, v - m[i] / 3]
      return 'C' + [...first, ...second, i * dx, v].join(' ')
    })
    .join(' ')
}

export function Chart({ initial = 7 }: { initial?: number }) {
  const { data, today, masked, go, open } = useApp()
  const [range, setRange] = useState(initial)
  const [hover, setHover] = useState<number | null>(null)
  const id = useId().replaceAll(':', '')
  const points = series(data.entries, today, range)
  const max = Math.max(100, ...points.map((p) => Math.max(p.expense, p.income)))
  const unit = 10 ** Math.floor(Math.log10(max / 4))
  const step = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((v) => v * unit * 4 >= max) ?? 10
  const top = step * 4 * unit
  const lines = [
    { key: 'income', label: 'รายรับ', color: 'var(--line-in)' },
    { key: 'expense', label: 'รายจ่าย', color: 'var(--line-out)' },
  ] as const
  const dx = 600 / (points.length - 1)
  const active = hover === null ? undefined : points[hover]
  return (
    <section className="panel chart">
      <PanelHead icon="chart" title="ภาพรวมการเงิน">
        <div className="range">
          <select
            aria-label="ช่วงเวลาของกราฟ"
            value={range}
            onChange={(e) => {
              setRange(Number(e.target.value))
              setHover(null)
            }}
          >
            <option value={7}>7 วันล่าสุด</option>
            <option value={30}>30 วันล่าสุด</option>
            <option value={6}>6 เดือนล่าสุด</option>
          </select>
          <ChevronDown size={16} />
        </div>
      </PanelHead>
      {points.some((p) => p.income || p.expense) ? (
        <>
          <div className="legend">
            {lines.map((l) => (
              <span key={l.key}>
                <i style={{ background: l.color }} />
                {l.label}
              </span>
            ))}
          </div>
          <div className="graph">
            <div className="axis-y">
              {[4, 3, 2, 1, 0].map((n) => {
                const value = (top * n) / 400
                return <span key={n}>{masked ? '•••' : tickLabel(value)}</span>
              })}
            </div>
            <div
              className="plot"
              onPointerLeave={() => setHover(null)}
              onPointerMove={(e) => {
                const box = e.currentTarget.getBoundingClientRect()
                setHover(
                  Math.max(
                    0,
                    Math.min(range - 1, Math.round(((e.clientX - box.left) / box.width) * (range - 1))),
                  ),
                )
              }}
            >
              {[0, 25, 50, 75, 100].map((y) => (
                <div className="gridline" key={y} style={{ top: y + '%' }} />
              ))}
              <svg className="curves" viewBox="0 0 600 200" preserveAspectRatio="none" aria-hidden="true">
                {lines.map(({ key, color }) => {
                  const path = curve(
                    points.map((p) => 200 - (200 * p[key]) / top),
                    dx,
                  )
                  const gradient = id + key
                  return (
                    <g key={key}>
                      <defs>
                        <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0" stopColor={color} stopOpacity=".23" />
                          <stop offset="1" stopColor={color} stopOpacity=".015" />
                        </linearGradient>
                      </defs>
                      <path d={path + ' L600 200 H0 Z'} fill={'url(#' + gradient + ')'} />
                      <path
                        d={path}
                        stroke={color}
                        strokeWidth="2.8"
                        fill="none"
                        vectorEffect="non-scaling-stroke"
                        strokeLinecap="round"
                      />
                    </g>
                  )
                })}
              </svg>
              {points.map((p, i) => {
                const text =
                  (range === 6 ? monthName(p.date) : thaiDate(p.date)) +
                  (masked ? '' : ' รายรับ ' + money(p.income) + ' รายจ่าย ' + money(p.expense))
                return (
                  <button
                    className={'sample ' + (hover === i ? 'selected' : '')}
                    key={i}
                    style={{ left: (i * 100) / (range - 1) + '%' }}
                    onFocus={() => setHover(i)}
                    onClick={() => setHover(i)}
                    onBlur={() => setHover(null)}
                    aria-label={text}
                  >
                    {lines.map(
                      (l) =>
                        (range !== 30 || hover === i) && (
                          <i
                            key={l.key}
                            style={{ top: 100 - (100 * p[l.key]) / top + '%', background: l.color }}
                          />
                        ),
                    )}
                    {(range !== 30 || i % 6 === 0 || i === 29) && <span>{p.label}</span>}
                  </button>
                )
              })}
              {active && hover !== null && (
                <div
                  className="tooltip"
                  style={{
                    left: (hover * 100) / (range - 1) + '%',
                    transform:
                      'translateX(' +
                      (hover / (range - 1) < 0.28 ? '-5%' : hover / (range - 1) > 0.72 ? '-95%' : '-50%') +
                      ')',
                  }}
                >
                  <b>{range === 6 ? monthName(active.date) : thaiDate(active.date)}</b>
                  {lines.map((l) => (
                    <div key={l.key}>
                      <i style={{ background: l.color }} />
                      {l.label} <b>{masked ? '••••' : money(active[l.key])}</b>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      ) : (
        <Empty art="Money">
          ยังไม่มีรายรับรายจ่ายในช่วงนี้
          {!data.entries.length && !data.opening ? (
            <button className="link" onClick={() => go('settings')}>
              กำหนดยอดเงินตั้งต้น
            </button>
          ) : (
            <button className="link" onClick={() => open({ type: 'entry' })}>
              บันทึกรายการ
            </button>
          )}
        </Empty>
      )}
    </section>
  )
}
