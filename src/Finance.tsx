import { useState } from 'react'
import {
  ArrowRightLeft,
  BookOpen,
  BriefcaseBusiness,
  BusFront,
  Candy,
  CircleDollarSign,
  Coffee,
  Eye,
  EyeOff,
  Gift,
  HeartPulse,
  House,
  Pencil,
  PiggyBank,
  Receipt,
  Search,
  ShoppingBag,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import {
  byDate,
  byMonth,
  expenses,
  incomes,
  incoming,
  inWallet,
  isSavingsEntry,
  kinds,
  money,
  monthOf,
  savings,
  savingPlan,
  cash,
  walletBooks,
  spent,
  summary,
  sumKind,
  thaiDate,
  type Entry,
} from './model'
import { Art, Empty, MonthPicker, PageHead, PanelHead, Progress, SeeAll, useApp } from './shared'
import { Chart } from './Chart'

const categoryIcons: Record<string, [LucideIcon, string]> = {
  [expenses[0]]: [Coffee, 'amber'],
  [expenses[1]]: [BusFront, 'blue'],
  [expenses[2]]: [ShoppingBag, 'pink'],
  [expenses[3]]: [House, 'violet'],
  [expenses[4]]: [Receipt, 'blue'],
  [expenses[5]]: [HeartPulse, 'pink'],
  [expenses[6]]: [BookOpen, 'teal'],
  [expenses[7]]: [Candy, 'violet'],
  [incomes[0]]: [Wallet, 'teal'],
  [incomes[1]]: [BriefcaseBusiness, 'teal'],
  [incomes[2]]: [TrendingUp, 'teal'],
  [incomes[3]]: [Gift, 'amber'],
}
function CategoryIcon({ category }: { category?: string }) {
  const [Icon, color] = category
    ? categoryIcons[category] || [CircleDollarSign, 'blue']
    : [PiggyBank, 'violet']
  return (
    <span className={'category ' + color}>
      <Icon size={20} />
    </span>
  )
}

export function Metrics({ day }: { day?: string }) {
  const { data, today, masked, toggleMask } = useApp()
  const { available, income, expense, saved } = summary(data, day ?? today)
  const period =
    day && monthOf(day) !== monthOf(today)
      ? ' ' + thaiDate(day, { month: 'short', year: '2-digit' })
      : 'เดือนนี้'
  const metrics = [
    ['wallet', 'ยอดเงินคงเหลือ', available, 'blue-text'],
    ['card', 'รายรับ' + period, income, 'positive'],
    ['bag', 'รายจ่าย' + period, expense, 'negative'],
    ['pig', 'เงินออมสะสม', saved, ''],
  ] as const
  return (
    <section aria-label="ยอดเงินของฉัน" className="panel metrics">
      {metrics.map(([icon, label, value, cl], i) => {
        const display = masked ? '••••••' : money(value, true)
        return (
          <div key={icon}>
            <Art name={icon} size={54} />
            <div>
              <span>
                {label}
                {i === 0 && (
                  <button aria-label={masked ? 'แสดงยอดเงิน' : 'ซ่อนยอดเงิน'} onClick={toggleMask}>
                    {masked ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                )}
              </span>
              <b
                className={cl}
                data-long={display.length > 12 || undefined}
                style={
                  display.length > 11
                    ? { fontSize: 'clamp(12px, ' + 123 / display.length + 'cqw, 26px)' }
                    : undefined
                }
              >
                {display}
              </b>
            </div>
          </div>
        )
      })}
    </section>
  )
}

export function EntryRows({ rows, wallet }: { rows: Entry[]; wallet?: string }) {
  const { open, data, masked, today } = useApp()
  return (
    <div className="entry-rows">
      {rows.length === 0 && <Empty art="Money">ยังไม่มีรายการในช่วงนี้</Empty>}
      {rows.map((e) => {
        if (e.kind === 'transfer') {
          const received = wallet && wallet === e.toWallet
          const sign = !wallet ? '' : received ? '+' : '−'
          const title = wallet ? (received ? 'รับจาก ' + e.wallet : 'โอนไป ' + e.toWallet) : e.title
          return (
            <button className="entry-row" key={e.id} onClick={() => open({ type: 'entry', value: e })}>
              <span className="category blue"><ArrowRightLeft size={20}/></span>
              <span className="row-title">
                <b>{title}</b>
                <small>
                  <span className="mobile-date">{e.date === today ? 'วันนี้' : thaiDate(e.date)} · </span>
                  {wallet ? kinds.transfer : e.wallet + ' → ' + e.toWallet}
                </small>
              </span>
              <span className="row-date">{e.date === today ? 'วันนี้' : thaiDate(e.date)}</span>
              <strong className="blue-text">{masked ? '••••' : sign + money(e.amount, true)}</strong>
            </button>
          )
        }
        const transfer = isSavingsEntry(e.kind)
        const category = transfer ? data.goals.find((g) => g.id === e.category)?.title : e.category
        return (
          <button className="entry-row" key={e.id} onClick={() => open({ type: 'entry', value: e })}>
            <CategoryIcon category={transfer ? undefined : category} />
            <span className="row-title">
              <b>{e.title}</b>
              <small>
                <span className="mobile-date">{e.date === today ? 'วันนี้' : thaiDate(e.date)} · </span>
                {!e.receipt && (e.wallet ?? cash) + ' · '}
                {e.receipt && (
                  <span className="slip-mark">
                    <Receipt size={13} />
                    สลิป · {e.receipt.bank} ·{' '}
                  </span>
                )}
                {transfer && e.title === kinds[e.kind] + ' · ' + category ? 'เงินออม' : category}
              </small>
            </span>
            <span className="row-date">{e.date === today ? 'วันนี้' : thaiDate(e.date)}</span>
            <strong className={transfer ? 'blue-text' : incoming(e.kind) ? 'positive' : 'negative'}>
              {masked ? '••••' : (incoming(e.kind) ? '+' : '−') + money(e.amount, true)}
            </strong>
          </button>
        )
      })}
    </div>
  )
}

export function Recent() {
  const { data } = useApp()
  return (
    <section className="panel">
      <PanelHead title="รายการล่าสุด" icon="wallet">
        <SeeAll page="ledger" />
      </PanelHead>
      <EntryRows rows={[...data.entries].sort(byDate).slice(0, 4)} />
    </section>
  )
}

export function Ledger() {
  const { data, today, open } = useApp()
  const [day, setDay] = useState(today)
  const [filter, setFilter] = useState('all')
  const [wallet, setWallet] = useState('')
  const [text, setText] = useState('')
  const rows = byMonth(data.entries, day)
    .filter(
      (e) =>
        (!wallet || inWallet(e, wallet)) &&
        (filter === 'all' || e.kind === filter) &&
        (
          e.title + ' ' + (e.wallet ?? cash) + ' ' + (e.toWallet ?? '') + ' ' +
          (isSavingsEntry(e.kind) ? data.goals.find((g) => g.id === e.category)?.title : e.category)
        )
          .toLowerCase()
          .includes(text.trim().toLowerCase()),
    )
    .sort(byDate)
  return (
    <>
      <PageHead page="ledger" action={['เพิ่มรายการ', () => open({ type: 'entry' })]} />
      <Metrics day={day} />
      <section className="panel">
        <div className="toolbar">
          <MonthPicker day={day} onChange={setDay} />
          <label className="inline-search">
            <Search size={18} />
            <input
              type="search"
              aria-label="ค้นหารายการ"
              placeholder="ชื่อหรือหมวดหมู่"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <select aria-label="กรองกระเป๋า" value={wallet} onChange={e => setWallet(e.target.value)}>
            <option value="">ทุกกระเป๋า</option>
            {walletBooks(data).map(w => <option key={w.name}>{w.name}</option>)}
          </select>
          <select aria-label="ประเภทรายการ" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">ทุกประเภท</option>
            {Object.entries(kinds).map(([k, v]) => (
              <option value={k} key={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <EntryRows rows={rows} wallet={wallet} />
      </section>
    </>
  )
}

export function Budgets() {
  const { data, today, open, masked } = useApp()
  const [day, setDay] = useState(today)
  const rows = byMonth(data.entries, day)
  const total = data.budgets.reduce((n, b) => n + b.limit, 0)
  const used = data.budgets.reduce((n, b) => n + spent(rows, b.category), 0)
  const cash = (n: number) => (masked ? '••••' : money(n))
  return (
    <>
      <PageHead
        page="budgets"
        action={
          data.budgets.length < expenses.length ? ['ตั้งงบประมาณ', () => open({ type: 'budget' })] : undefined
        }
      />
      <section className="panel padded">
        <div className="spread">
          <h2>งบรายเดือน</h2>
          <MonthPicker day={day} onChange={setDay} />
        </div>
        <p>
          ใช้ไป {cash(used)} จาก {cash(total)} ในหมวดที่ตั้งงบไว้
        </p>
        <Progress value={total ? used / total : 0} color={used > total ? 'var(--red)' : undefined} />
        <small>วงเงินแต่ละหมวดใช้ซ้ำทุกเดือน ยอดใช้จ่ายเริ่มนับใหม่วันที่ 1</small>
      </section>
      {!data.budgets.length && <Empty art="Money">ตั้งงบประมาณแรกเพื่อดูยอดที่เหลือในแต่ละหมวด</Empty>}
      <div className="tiles">
        {data.budgets.map((b) => {
          const amount = spent(rows, b.category),
            left = b.limit - amount
          const color = left < 0 ? 'var(--red)' : left / b.limit < 0.2 ? 'var(--orange)' : undefined
          return (
            <section key={b.id} className="panel padded">
              <div className="spread">
                <h3>
                  <CategoryIcon category={b.category} />
                  {b.category}
                </h3>
                <button
                  className="icon"
                  aria-label={'แก้ไขงบ' + b.category}
                  onClick={() => open({ type: 'budget', value: b })}
                >
                  <Pencil />
                </button>
              </div>
              <div className="spread">
                <b>
                  {cash(amount)} / {cash(b.limit)}
                </b>
                <small>{Math.round((amount / b.limit) * 100)}%</small>
              </div>
              <Progress value={amount / b.limit} color={color} />
              <span style={{ color }}>
                {left < 0 ? 'เกินงบ ' : 'คงเหลือ '}
                {cash(Math.abs(left))}
              </span>
            </section>
          )
        })}
      </div>
    </>
  )
}

export function Goals() {
  const { data, open, masked, today } = useApp()
  const rows = data.entries.filter((e) => isSavingsEntry(e.kind)).sort(byDate)
  return (
    <>
      <PageHead page="goals" action={['เพิ่มเป้าหมาย', () => open({ type: 'goal' })]} />
      <div className="vault-banner">
        <div>
          <small>เงินออมทั้งหมด</small>
          <strong key={savings(rows)}>{masked ? '••••' : money(savings(rows), true)}</strong>
          <span>สำเร็จ {data.goals.filter(g => savings(rows, g.id) >= g.target).length} จาก {data.goals.length} เป้าหมาย</span>
        </div>
        <div className="vault-art" aria-hidden="true">
          <i>฿</i>
          <Art name="pig" size={85} />
        </div>
      </div>
      {!data.goals.length && <Empty art="Money">ตั้งเป้าหมายแรก แล้วเริ่มเก็บเงินทีละนิด</Empty>}
      <div className="tiles">
        {data.goals.map((g) => {
          const amount = savings(rows, g.id)
          const plan = savingPlan(g, amount, today)
          return (
            <section key={g.id} className="panel padded saving-card">
              <div className="spread">
                <h2>
                  <Art name={amount >= g.target ? "star" : "gift"} size={39} />
                  {g.title}
                </h2>
                <button
                  className="icon"
                  aria-label={'แก้ไขเป้าหมาย ' + g.title}
                  onClick={() => open({ type: 'goal', value: g })}
                >
                  <Pencil />
                </button>
              </div>
              <div className="spread">
                <b>{masked ? '••••' : money(amount) + ' / ' + money(g.target)}</b>
                <small>{Math.min(100, Math.floor((amount / g.target) * 100))}%</small>
              </div>
              <Progress value={amount / g.target} color={amount >= g.target ? 'var(--green)' : undefined} />
              {!plan.left ? <strong className="positive">ถึงเป้าหมายแล้ว!</strong> : (
                <div className="pace">
                  <b>อีก {masked ? '••••' : money(plan.left, true)} ถึงเป้าหมาย</b>
                  {g.deadline && <small>{plan.days ? 'ภายใน ' + thaiDate(g.deadline) + ' · เหลือ ' + plan.days + ' วัน' : 'ครบกำหนดแล้ว · ปรับวันได้ที่แก้ไข'}</small>}
                  {plan.daily && <button className="link" onClick={() => open({ type:'entry', kind:'save', goalId:g.id, preset:plan.daily })}>
                    ออมวันนี้ {masked ? '••••' : money(plan.daily, true)} →
                  </button>}
                </div>
              )}
              <div className="actions">
                <button
                  className="btn primary"
                  onClick={() => open({ type: 'entry', kind: 'save', goalId: g.id })}
                >
                  ฝากออม
                </button>
                <button
                  className="btn"
                  disabled={!amount}
                  onClick={() => open({ type: 'entry', kind: 'withdraw', goalId: g.id })}
                >
                  ถอนออม
                </button>
              </div>
            </section>
          )
        })}
      </div>
      {rows.length > 0 && (
        <section className="panel">
          <PanelHead icon="list" title="ประวัติการออม" />
          <EntryRows rows={rows} />
        </section>
      )}
    </>
  )
}

export function Reports() {
  const { data, today, masked } = useApp()
  const [day, setDay] = useState(today)
  const rows = byMonth(data.entries, day)
  const income = sumKind(rows, 'income'),
    expense = sumKind(rows, 'expense')
  const categories = expenses
    .map((category) => ({ category, value: spent(rows, category) }))
    .filter((r) => r.value)
    .sort((a, b) => b.value - a.value)
  return (
    <>
      <PageHead page="reports" />
      <Chart initial={6} />
      <section className="panel padded">
        <div className="spread">
          <h2>สรุปรายเดือน</h2>
          <MonthPicker day={day} onChange={setDay} />
        </div>
        <div className="totals">
          <span>
            รายรับ<b className="positive">{masked ? '••••' : money(income)}</b>
          </span>
          <span>
            รายจ่าย<b className="negative">{masked ? '••••' : money(expense)}</b>
          </span>
          <span>
            สุทธิ<b>{masked ? '••••' : money(income - expense)}</b>
          </span>
        </div>
        <h3>สัดส่วนรายจ่าย</h3>
        {!categories.length && <Empty>ยังไม่มีรายจ่ายในเดือนนี้</Empty>}
        {categories.map(({ category, value }) => (
          <div className="bar" key={category}>
            <CategoryIcon category={category} />
            <div>
              <div className="spread">
                <b>{category}</b>
                <span>
                  {masked ? '••••' : money(value)} · {Math.round((value / expense) * 100)}%
                </span>
              </div>
              <Progress value={value / expense} />
            </div>
          </div>
        ))}
      </section>
    </>
  )
}
