import { createContext, useContext, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import {
  monthName,
  shift,
  type Data,
  type Entry,
  type Budget,
  type Goal,
  type Task,
  type Note,
  type Habit,
  type Kind,
} from './model'

export const pages = {
  home: ['ภาพรวม', 'home'],
  wallets: ['กระเป๋าของฉัน', 'wallet'],
  ledger: ['รายรับรายจ่าย', 'wallet'],
  budgets: ['งบประมาณ', 'pie'],
  goals: ['เป้าหมายการออม', 'pig'],
  reports: ['รายงานการเงิน', 'chart'],
  tasks: ['งานของฉัน', 'list'],
  habits: ['ติดตามนิสัย', 'star'],
  calendar: ['ปฏิทิน', 'calendar'],
  notes: ['บันทึกประจำวัน', 'note'],
  settings: ['ตั้งค่า', 'settings'],
} as const
export type Page = keyof typeof pages
export type Modal =
  | { type: 'purse'; original?: string }
  | { type: 'transfer'; from?: string; to?: string; preset?: number }
  | { type: 'entry'; value?: Entry; kind?: Kind; goalId?: string; day?: string; preset?: number; wallet?: string }
  | { type: 'task'; value?: Task; day?: string }
  | { type: 'budget'; value?: Budget }
  | { type: 'goal'; value?: Goal }
  | { type: 'habit'; value?: Habit }
  | { type: 'note'; value?: Note; day?: string }
  | { type: 'search' | 'alerts' }
  | { type: 'import'; data: Data; pictures: Record<string, string> }
export type AppState = {
  data: Data
  today: string
  masked: boolean
  dark: boolean
  go: (page: Page) => void
  open: (m: Modal | null) => void
  commit: (data: Data, message?: string) => boolean
  notify: (message: string) => void
  toggleTheme: () => void
  toggleMask: () => void
}
export const AppContext = createContext<AppState | null>(null)
export const useApp = () => useContext(AppContext)!

const sprites = {
  wallet: ['finance', 0],
  card: ['finance', 3],
  chart: ['finance', 2],
  list: ['finance', 4],
  bag: ['finance', 5],
  star: ['finance', 7],
  gift: ['finance', 6],
  pig: ['extras', 5],
  clock: ['extras', 6],
  calendar: ['extras', 7],
  pie: ['extras', 8],
  note: ['extras', 3],
  settings: ['account', 2],
  bell: ['account', 6],
  home: ['extras', 0],
  verify: ['extras', 4],
} as const
export type ArtName = keyof typeof sprites
export function Art({ name, size = 32 }: { name: ArtName; size?: number }) {
  const [sheet, i] = sprites[name]
  return (
    <i
      aria-hidden="true"
      className="art"
      style={{
        width: size,
        backgroundImage: 'url(./alya/alya-' + sheet + '.webp)',
        backgroundPosition: (i % 3) * 50 + '% ' + Math.floor(i / 3) * 50 + '%',
      }}
    />
  )
}
export function PageHead({
  page,
  action,
  children,
}: {
  page: Page
  action?: [string, () => void]
  children?: ReactNode
}) {
  return (
    <div className="page-head">
      <h1>
        <Art name={pages[page][1]} size={48} />
        {pages[page][0]}
      </h1>
      {children}
      {action && (
        <button className="btn primary" onClick={action[1]}>
          <Plus />
          {action[0]}
        </button>
      )}
    </div>
  )
}
export function PanelHead({
  icon,
  title,
  children,
}: {
  icon: ArtName
  title: ReactNode
  children?: ReactNode
}) {
  return (
    <header className="panel-head">
      <h2>
        <Art name={icon} />
        {title}
      </h2>
      {children}
    </header>
  )
}
export function MonthPicker({ day, onChange }: { day: string; onChange: (day: string) => void }) {
  return (
    <div className="month-picker">
      <button className="icon" aria-label="เดือนก่อนหน้า" onClick={() => onChange(shift(day, 0, -1))}>
        <ChevronLeft />
      </button>
      <b>{monthName(day)}</b>
      <button className="icon" aria-label="เดือนถัดไป" onClick={() => onChange(shift(day, 0, 1))}>
        <ChevronRight />
      </button>
    </div>
  )
}
export function Empty({ children, art = 'Work-Normal' }: { children: ReactNode; art?: string }) {
  return (
    <div className="empty">
      <img src={'./alya/ALYA-' + art + '.webp'} alt="" />
      {children}
    </div>
  )
}
export function Progress({ value, color }: { value: number; color?: string }) {
  const percent = Math.min(100, Math.max(0, value * 100))
  return (
    <div className="progress" role="progressbar" aria-label="ความคืบหน้า" aria-valuenow={Math.round(percent)}>
      <span style={{ width: percent + '%', background: color }} />
    </div>
  )
}
export function SeeAll({ page }: { page: Page }) {
  const { go } = useApp()
  return (
    <button className="link" onClick={() => go(page)}>
      ดูทั้งหมด
      <ChevronRight size={16} />
    </button>
  )
}
