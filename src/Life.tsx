import { useState } from 'react'
import { CalendarDays, Check, ChevronRight, Clock3, Flame, NotebookPen, Pencil, Plus } from 'lucide-react'
import {
  asDate,
  byDate,
  byTime,
  dayName,
  monthOf,
  shift,
  streak,
  thaiDate,
  upsert,
  type Habit,
  type Task,
} from './model'
import { Empty, MonthPicker, PageHead, PanelHead, Progress, SeeAll, useApp } from './shared'
import { EntryRows } from './Finance'

export function TaskRows({ rows, showDate = false }: { rows: Task[]; showDate?: boolean }) {
  const { data, open, commit, today } = useApp()
  return (
    <div className="task-rows">
      {rows.map((t) => (
        <div key={t.id} className={'task-row ' + (t.done ? 'done' : '')}>
          <button
            className="check"
            role="checkbox"
            aria-label={t.title}
            aria-checked={t.done}
            onClick={() =>
              commit(
                { ...data, tasks: upsert(data.tasks, { ...t, done: !t.done }) },
                t.done ? 'ย้ายกลับไปยังงานที่ต้องทำ' : 'ทำงานเสร็จแล้ว',
              )
            }
          >
            {t.done && <Check size={14} strokeWidth={3} />}
          </button>
          <button className="task-content" onClick={() => open({ type: 'task', value: t })}>
            <span className="row-title">{t.title}</span>
            {showDate && <small>{t.tag}</small>}
            {showDate && (
              <small className={t.date < today && !t.done ? 'negative' : ''}>
                {t.date === today ? 'วันนี้' : thaiDate(t.date)}
              </small>
            )}
            <time>
              {t.time && <Clock3 size={14} />}
              {t.time || 'ทั้งวัน'}
            </time>
          </button>
        </div>
      ))}
      {!rows.length && <Empty art="Cheer">ยังไม่มีงานในรายการนี้</Empty>}
    </div>
  )
}

export function TodayTasks() {
  const { today, data, open, go } = useApp()
  const tasks = data.tasks.filter((t) => t.date === today).sort(byTime)
  const done = tasks.filter((t) => t.done).length
  if (tasks.length > 5) tasks.sort((a, b) => Number(a.done) - Number(b.done))
  return (
    <section className="panel today-tasks">
      <PanelHead
        icon="calendar"
        title={
          <>
            งานวันนี้{' '}
            <span className="count">
              {done}/{tasks.length}
            </span>
          </>
        }
      >
        <button className="icon plus" aria-label="เพิ่มงานวันนี้" onClick={() => open({ type: 'task' })}>
          <Plus />
        </button>
      </PanelHead>
      <Progress value={tasks.length ? done / tasks.length : 0} />
      <TaskRows rows={tasks.slice(0, 5)} />
      <button className="link more" onClick={() => go('tasks')}>
        ดูงานทั้งหมด <ChevronRight size={16} />
      </button>
    </section>
  )
}

export function Tasks() {
  const { data, today, open } = useApp()
  const [current, setMode] = useState('ทั้งหมด')
  const filters: Record<string, (t: Task) => boolean> = {
    ทั้งหมด: () => true,
    วันนี้: (t) => t.date === today,
    เกินกำหนด: (t) => !t.done && t.date < today,
    ที่กำลังจะมาถึง: (t) => t.date > today && !t.done,
    เสร็จแล้ว: (t) => t.done,
  }
  const tasks = data.tasks
    .filter(filters[current])
    .sort((a, b) => Number(a.done) - Number(b.done) || byTime(a, b))
  return (
    <>
      <PageHead page="tasks" action={['เพิ่มงาน', () => open({ type: 'task' })]} />
      <section className="panel">
        <div className="tabs">
          {Object.keys(filters).map((f) => (
            <button key={f} aria-pressed={current === f} onClick={() => setMode(f)}>
              {f}
            </button>
          ))}
        </div>
        <TaskRows rows={tasks} showDate />
      </section>
    </>
  )
}

function useHabitToggle() {
  const { data, commit } = useApp()
  return (h: Habit, key: string) => {
    const checked = h.days.includes(key)
    const days = checked ? h.days.filter((d) => d !== key) : [...h.days, key]
    commit(
      { ...data, habits: upsert(data.habits, { ...h, days }) },
      checked ? 'ยกเลิกเช็กอินแล้ว' : 'เช็กอินแล้ว',
    )
  }
}
export function Habits({ compact = false }: { compact?: boolean }) {
  const { data, open, today } = useApp()
  const toggle = useHabitToggle()
  const days = Array.from({ length: 7 }, (_, i) => shift(today, i - 6))
  const rows = compact ? data.habits.slice(0, 4) : data.habits
  return (
    <>
      {!compact && <PageHead page="habits" action={['เพิ่มนิสัย', () => open({ type: 'habit' })]} />}
      <section className="panel">
        <PanelHead icon="star" title={compact ? 'นิสัยวันนี้' : 'เช็กอิน 7 วันล่าสุด'}>
          {compact ? <SeeAll page="habits" /> : <small>{thaiDate(today)}</small>}
        </PanelHead>
        {!rows.length && (
          <Empty>
            <button className="link" onClick={() => open({ type: 'habit' })}>
              เพิ่มนิสัยที่อยากทำทุกวัน
            </button>
          </Empty>
        )}
        {rows.map((h) => (
          <div className={'habit ' + (compact ? 'compact' : '')} key={h.id}>
            <button className="habit-title" onClick={() => open({ type: 'habit', value: h })}>
              <b>{h.title}</b>
              {!compact && <Pencil size={15} />}
              <small>
                <Flame size={16} />
                {streak(h, today)} วัน
              </small>
            </button>
            <div className="habit-days">
              {(compact ? [today] : days).map((day) => {
                const done = h.days.includes(day)
                return (
                  <button
                    key={day}
                    role="checkbox"
                    aria-checked={done}
                    aria-label={h.title + ' ' + thaiDate(day)}
                    onClick={() => toggle(h, day)}
                  >
                    {!compact && (
                      <small>
                        {thaiDate(day, { weekday: 'short' })} {asDate(day).getDate()}
                      </small>
                    )}
                    <span className="check">{done && <Check size={14} strokeWidth={3} />}</span>
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </section>
    </>
  )
}

export function Calendar() {
  const { data, today, open } = useApp()
  const [selected, setSelected] = useState(today)
  const start = monthOf(selected) + '-01'
  const offset = asDate(start).getDay()
  const size = Math.ceil((offset + asDate(shift(start, -1, 1)).getDate()) / 7) * 7
  const days = Array.from({ length: size }, (_, i) => shift(start, i - offset))
  const tasks = data.tasks.filter((t) => t.date === selected).sort(byTime)
  const entries = data.entries.filter((e) => e.date === selected)
  const notes = data.notes.filter((n) => n.date === selected)
  const taskDates = new Set(data.tasks.map((t) => t.date))
  const entryDates = new Set(data.entries.map((e) => e.date))
  const noteDates = new Set(data.notes.map((n) => n.date))
  return (
    <>
      <PageHead page="calendar">
        <button className="btn" onClick={() => setSelected(today)}>
          วันนี้
        </button>
      </PageHead>
      <div className="calendar-layout">
        <section className="panel padded">
          <MonthPicker day={selected} onChange={setSelected} />
          <div className="calendar">
            {'อา จ อ พ พฤ ศ ส'.split(' ').map((d) => (
              <small key={d}>{d}</small>
            ))}
            {days.map((day) => (
              <button
                key={day}
                onClick={() => setSelected(day)}
                aria-label={dayName(day)}
                aria-pressed={selected === day}
                className={monthOf(day) !== monthOf(selected) ? 'outside' : day === today ? 'today' : ''}
              >
                {asDate(day).getDate()}
                <span>
                  {taskDates.has(day) && <i />}
                  {entryDates.has(day) && <i className="cash-dot" />}
                  {noteDates.has(day) && <i className="note-dot" />}
                </span>
              </button>
            ))}
          </div>
          <div className="legend">
            <span>
              <i />
              งาน
            </span>
            <span>
              <i className="cash-dot" />
              การเงิน
            </span>
            <span>
              <i className="note-dot" />
              บันทึก
            </span>
          </div>
        </section>
        <section className="panel padded day-plan">
          <h2>{dayName(selected)}</h2>
          <div className="actions">
            <button className="btn" onClick={() => open({ type: 'task', day: selected })}>
              <Plus />
              งาน
            </button>
            {selected <= today && (
              <button className="btn" onClick={() => open({ type: 'entry', day: selected })}>
                <Plus />
                รายการ
              </button>
            )}
            <button className="btn" onClick={() => open({ type: 'note', day: selected })}>
              <Plus />
              บันทึก
            </button>
          </div>
          {tasks.length > 0 && <TaskRows rows={tasks} />}
          {entries.length > 0 && <EntryRows rows={entries} />}
          {notes.map((n) => (
            <button className="note-line" key={n.id} onClick={() => open({ type: 'note', value: n })}>
              <NotebookPen size={18} />
              {n.title}
            </button>
          ))}
          {!notes.length && !tasks.length && !entries.length && <Empty>ยังไม่มีแผนสำหรับวันนี้</Empty>}
        </section>
      </div>
    </>
  )
}

export function Notes() {
  const { data, open } = useApp()
  return (
    <>
      <PageHead page="notes" action={['เพิ่มบันทึก', () => open({ type: 'note' })]} />
      {!data.notes.length && <Empty>เขียนบันทึกแรกของคุณ</Empty>}
      <div className="tiles">
        {[...data.notes].sort(byDate).map((n) => (
          <button key={n.id} className="panel padded note" onClick={() => open({ type: 'note', value: n })}>
            <small>
              <CalendarDays size={16} />
              {thaiDate(n.date)}
            </small>
            <h2>{n.title}</h2>
            <p>{n.body}</p>
          </button>
        ))}
      </div>
    </>
  )
}
