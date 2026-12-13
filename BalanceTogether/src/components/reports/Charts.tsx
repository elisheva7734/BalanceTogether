import type { Agorot } from '@/types/domain'
import { formatAgorot } from '@/utils/money'

/*
 * Small charts drawn with plain HTML. Each bar row also shows its value in text,
 * so the chart doubles as a readable table (no information is carried by color alone).
 * Colors validated with the dataviz palette checks: single series #0d9488;
 * balance poles #0d9488 (gets back) / #dc3c3d (owes).
 */

const SERIES = '#0d9488'
const NEGATIVE = '#dc3c3d'

export interface BarDatum {
  key: string
  label: string
  value: Agorot
  detail?: string
}

/** Ranked horizontal bars for one measure (e.g. spending per category). */
export function RankedBars({ data, caption }: { data: BarDatum[]; caption: string }) {
  const max = Math.max(...data.map((d) => d.value), 1)
  return (
    <figure>
      <figcaption className="sr-only">{caption}</figcaption>
      <ul className="flex flex-col gap-3">
        {data.map((d) => (
          <li key={d.key} title={`${d.label}: ${formatAgorot(d.value)}${d.detail ? ` · ${d.detail}` : ''}`} className="group">
            <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
              <span className="font-medium">
                {d.label}
                {d.detail && <span className="ms-1.5 text-xs font-normal text-ink-muted">{d.detail}</span>}
              </span>
              <span className="num font-semibold">{formatAgorot(d.value)}</span>
            </div>
            <div className="h-2.5 rounded-full bg-canvas">
              <div
                className="h-full rounded-full transition-[width,opacity] group-hover:opacity-80"
                style={{ width: `${Math.max((d.value / max) * 100, d.value > 0 ? 1.5 : 0)}%`, background: SERIES }}
              />
            </div>
          </li>
        ))}
      </ul>
    </figure>
  )
}

/** Balances around a zero line: who should get money back, who owes. */
export function BalanceBars({ data, caption }: { data: BarDatum[]; caption: string }) {
  const max = Math.max(...data.map((d) => Math.abs(d.value)), 1)
  return (
    <figure>
      <figcaption className="sr-only">{caption}</figcaption>
      <div className="mb-2 grid grid-cols-[minmax(5rem,8rem)_1fr_1fr] text-xs text-ink-muted">
        <span />
        <span className="pe-2 text-end">חייב</span>
        <span className="ps-2">מגיע</span>
      </div>
      <ul className="flex flex-col gap-2.5">
        {data.map((d) => {
          const width = `${(Math.abs(d.value) / max) * 100}%`
          const words = d.value === 0 ? 'מאוזן' : d.value > 0 ? `מגיע ${formatAgorot(d.value)}` : `חייב ${formatAgorot(-d.value)}`
          return (
            <li
              key={d.key}
              title={`${d.label}: ${words}`}
              className="grid grid-cols-[minmax(5rem,8rem)_1fr_1fr] items-center"
            >
              <span className="truncate pe-2 text-sm font-medium">{d.label}</span>
              {/* "owes" half grows toward the center line from the left side of the page in RTL */}
              <div className="flex h-6 items-center justify-end border-e border-[#c2c2c2] pe-px">
                {d.value < 0 && <div className="h-2.5 rounded-s-full" style={{ width, background: NEGATIVE }} />}
              </div>
              <div className="flex h-6 items-center ps-px">
                {d.value > 0 && <div className="h-2.5 rounded-e-full" style={{ width, background: SERIES }} />}
              </div>
              <span className="col-start-2 col-end-4 -mt-0.5 text-center text-xs text-ink-muted">
                <span className="num">{words}</span>
              </span>
            </li>
          )
        })}
      </ul>
    </figure>
  )
}
