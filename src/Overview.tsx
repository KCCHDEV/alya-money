import { useEffect, useRef, type ReactNode } from 'react'
import {
  Bell,
  CalendarDays,
  ChartNoAxesCombined,
  ClipboardPlus,
  LayoutDashboard,
  Moon,
  NotebookPen,
  Plus,
  PiggyBank,
  ChevronRight,
  Eye, EyeOff, ArrowDownLeft, ArrowUpRight, ArrowRightLeft,
  Search,
  Settings2,
  Sun,
  WalletCards,
  X,
} from 'lucide-react'
import { byDate, byMonth, thaiDate, money, savings, spent, sumKind, summary, walletBooks } from './model'
import { Art, pages, PanelHead, Progress, SeeAll, useApp, type Page } from './shared'
import { Recent, Ledger, Goals, Budgets, Reports } from './Finance'
import { Calendar, Habits, Tasks, TodayTasks, Notes } from './Life'
import { Chart } from './Chart'
import { alerts } from './Dialogs'
import { Settings } from './Settings'
import { Purses } from './Purses'

const views = {
  ledger: Ledger,
  wallets: Purses,
  budgets: Budgets,
  goals: Goals,
  reports: Reports,
  tasks: Tasks,
  habits: Habits,
  notes: Notes,
  calendar: Calendar,
  settings: Settings,
}
export function Details({ page, children }: { page: Exclude<Page, 'home'>; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const { go } = useApp()
  const View = views[page]
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog ref={ref} className="details" aria-label={pages[page][0]} onCancel={() => go('home')}>
      <div className="details-content">
        <button className="icon close-detail" onClick={() => go('home')} aria-label="กลับหน้าสรุป">
          <X />
        </button>
        <div className={'page-' + page + ' detail-page'}>
          <View />
        </div>
      </div>
      {children}
    </dialog>
  )
}
const links = [
  ['overview', 'ภาพรวม', LayoutDashboard],
  ['wallet', 'กระเป๋าเงิน', WalletCards],
  ['goals', 'เงินออม', PiggyBank],
  ['finance', 'การเงิน', ChartNoAxesCombined],
  ['daily', 'ชีวิตประจำวัน', CalendarDays],
] as const
function jump(id: string) {
  document.getElementById(id)?.scrollIntoView({
    behavior: window.matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth',
    block: 'start',
  })
}
export function Header() {
  const { data, go, open, today, toggleTheme, dark } = useApp()
  const count = alerts(data, today).length
  const nav = useRef<HTMLElement>(null)
  useEffect(() => {
    function refresh() {
      let active: string = 'overview'
      for (const [id] of links) {
        const el = document.getElementById(id)
        if (el && el.getBoundingClientRect().top <= 120) active = id
      }
      if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 3) active = 'daily'
      nav.current
        ?.querySelectorAll('button')
        .forEach((btn) =>
          btn.setAttribute('aria-current', btn.dataset.target === active ? 'location' : 'false'),
        )
    }
    refresh()
    window.addEventListener('scroll', refresh, { passive: true })
    return () => window.removeEventListener('scroll', refresh)
  }, [])
  return (
    <header className="top personal-header">
      <div className="top-inner">
        <button className="logo" onClick={() => jump('overview')}>
          <img alt="" src="./alya/icon-192-lite.webp" />
          <span>
            ALYA <b>Money</b>
          </span>
        </button>
        <nav aria-label="ส่วนต่าง ๆ ในหน้าสรุป" className="section-nav" ref={nav}>
          {links.map(([id, label, Icon]) => (
            <button
              key={id}
              data-target={id}
              onClick={() =>
                id === 'wallet' ? go('wallets') : id === 'goals' ? go('goals') : jump(id)
              }
            >
              <Icon size={18} />
              {label}
            </button>
          ))}
        </nav>
        <div className="top-actions">
          <button className="icon circle" onClick={() => open({ type: 'search' })} aria-label="ค้นหา">
            <Search />
          </button>
          <button className="icon circle" onClick={toggleTheme} aria-label={dark ? 'โหมดสว่าง' : 'โหมดมืด'}>
            {dark ? <Sun /> : <Moon />}
          </button>
          <button
            className="icon circle"
            aria-label={'การแจ้งเตือน ' + count + ' รายการ'}
            onClick={() => open({ type: 'alerts' })}
          >
            <Bell />
            {count > 0 && <i />}
          </button>
          <button className="icon circle" aria-label="ตั้งค่า" onClick={() => go('settings')}>
            <Settings2 />
          </button>
        </div>
      </div>
    </header>
  )
}

function Plan() {
  const { data, today, open, go, masked } = useApp()
  const rows = byMonth(data.entries, today)
  const limit = data.budgets.reduce((n, b) => n + b.limit, 0)
  const used = data.budgets.reduce((n, b) => n + spent(rows, b.category), 0)
  const target = data.goals.reduce((n, g) => n + g.target, 0)
  const saved = savings(data.entries)
  return (
    <section className="panel money-plan">
      <PanelHead title="แผนการเงิน" icon="pie">
        <button className="link" onClick={() => go('reports')}>
          ดูรายงาน
        </button>
      </PanelHead>
      <div className="plan-summary">
        <button onClick={() => go('ledger')}>
          <span>ใช้จ่ายวันนี้</span>
          <b className="negative">
            {masked
              ? '••••'
              : money(
                  sumKind(
                    rows.filter((r) => r.date === today),
                    'expense',
                  ),
                  true,
                )}
          </b>
        </button>
        <button onClick={() => go('reports')}>
          <span>สุทธิเดือนนี้</span>
          <b>{masked ? '••••' : money(sumKind(rows, 'income') - sumKind(rows, 'expense'), true)}</b>
        </button>
      </div>
      {(
        [
          [limit, used, 'งบที่ใช้เดือนนี้', 'budgets', 'budget', 'ตั้งงบประมาณ'],
          [target, saved, 'ความคืบหน้าเงินออม', 'goals', 'goal', 'เพิ่มเป้าหมาย'],
        ] as const
      ).map(([total, current, title, page, type, action]) => (
        <div className="plan-progress" key={page}>
          <div className="spread">
            <button onClick={() => go(page)}>{title}</button>
            {total ? (
              <button className="link" onClick={() => go(page)}>
                {masked ? '••••' : money(current) + ' / ' + money(total)}
              </button>
            ) : (
              <button className="link" onClick={() => open({ type })}>
                <Plus size={15} />
                {action}
              </button>
            )}
          </div>
          <Progress
            value={total ? current / total : 0}
            color={type === 'goal' ? 'var(--green)' : current > total ? 'var(--red)' : undefined}
          />
        </div>
      ))}
    </section>
  )
}
function Journal() {
  const { data, open, go } = useApp()
  return (
    <section className="panel journal">
      <PanelHead title="บันทึกประจำวัน" icon="note">
        <SeeAll page="notes" />
      </PanelHead>
      {[...data.notes]
        .sort(byDate)
        .slice(0, 2)
        .map((n) => (
          <button key={n.id} className="journal-note" onClick={() => open({ type: 'note', value: n })}>
            <b>{n.title}</b>
            <small>{n.body}</small>
          </button>
        ))}
      <div className="actions">
        <button className="btn" onClick={() => open({ type: 'note' })}>
          <NotebookPen />
          เขียนบันทึก
        </button>
        <button className="btn" onClick={() => go('calendar')}>
          <CalendarDays />
          เปิดปฏิทิน
        </button>
      </div>
    </section>
  )
}
export function Home() {
  const { data, today, open, go, masked, toggleMask } = useApp()
  const stats = summary(data,today)
  const goal = data.goals.find(g => savings(data.entries, g.id) < g.target) ?? data.goals[0]
  const saved = goal ? savings(data.entries,goal.id) : 0
  const amount = (n: number) => masked ? '••••' : money(n, true)
  return (
    <>
      <section className="welcome" id="overview">
        <div className="welcome-copy">
          <h1>สวัสดี {data.name}!</h1>
          <p>
            <CalendarDays size={18} />
            {thaiDate(today, { weekday: 'long', day: 'numeric', month: 'short', year: '2-digit' })}
          </p>
          <div className="actions home-actions">
            <button className="btn primary" onClick={() => open({ type: 'entry' })}>
              <Plus /> เพิ่มรายการ
            </button>
            <button className="btn" onClick={() => open(goal ? { type: 'entry', kind:'save', goalId:goal.id } : { type:'goal' })}>
              <PiggyBank /> ออมเงิน
            </button>
            <button
              className="btn quick-task"
              aria-label="เพิ่มงาน"
              title="เพิ่มงาน"
              onClick={() => open({ type: 'task' })}
            >
              <ClipboardPlus />
              <span>เพิ่มงาน</span>
            </button>
          </div>
        </div>
      </section>
      <section className="balance-ticket" aria-label="สรุปเงิน">
        <div className="spread">
          <button className="mask-amount" onClick={toggleMask}>
            เงินที่ใช้ได้ {masked ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
          <button className="to-books" onClick={() => go('wallets')}><WalletCards size={16} /> {walletBooks(data).length} กระเป๋า <ChevronRight size={14} /></button>
        </div>
        <div className="balance-line">
          <button className="balance-value" onClick={() => go('ledger')} key={stats.available}>{amount(stats.available)}</button>
          <button className="quick-transfer" onClick={() => open({ type:'transfer' })}><ArrowRightLeft size={16}/> โอนเงิน</button>
        </div>
        <div className="flow-pair">
          <button onClick={() => open({ type:'entry', kind:'income' })}>
            <ArrowDownLeft size={20} /><span>รายรับเดือนนี้<b>{amount(stats.income)}</b></span>
          </button>
          <button onClick={() => open({ type:'entry', kind:'expense' })}>
            <ArrowUpRight size={20} /><span>รายจ่ายเดือนนี้<b>{amount(stats.expense)}</b></span>
          </button>
        </div>
      </section>
      <button className="saving-teaser" onClick={() => go('goals')}>
        <Art name="pig" size={49} />
        <span>
          <span className="spread"><b>{goal?.title ?? 'ตั้งเป้าหมายออมเงิน'}</b><strong>{goal ? Math.min(100, Math.floor(saved / goal.target * 100)) + '%' : ''}</strong></span>
          <Progress value={goal ? saved / goal.target : 0} />
          <small>{goal ? (masked ? '••••' : money(saved) + ' จาก ' + money(goal.target)) : 'เริ่มจากเงินก้อนเล็ก ๆ วันนี้'}</small>
        </span>
        <ChevronRight size={18} />
      </button>
      <section id="finance" className="summary-grid">
        <div className="summary-col">
          <Recent />
          <Chart />
        </div>
        <div className="summary-col">
          <Plan />
          <section className="panel">
            <PanelHead icon="pig" title="เป้าหมายการออม">
              <SeeAll page="goals" />
            </PanelHead>
            {data.goals.slice(0, 3).map((g) => (
              <button key={g.id} className="goal-quick" onClick={() => go('goals')}>
                <b>{g.title}</b>
                <small>{Math.round((100 * savings(data.entries, g.id)) / g.target)}%</small>
              </button>
            ))}
            <div className="actions">
              <button className="btn" onClick={() => open({ type: 'goal' })}>
                <Plus />
                เพิ่มเป้าหมาย
              </button>
              <button className="btn" onClick={() => go('budgets')}>
                จัดการงบประมาณ
              </button>
            </div>
          </section>
        </div>
      </section>
      <section id="daily" className="summary-grid">
        <TodayTasks />
        <Habits compact />
        <Journal />
      </section>
    </>
  )
}
