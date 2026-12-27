import { android } from './device'
import { Check } from 'lucide-react'
import { Component, type ReactNode, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { dateKey, type Data } from './model'
import { backupFile, loadSpace, read, slot, validate } from './store'
import { importBackup, slipKeys, storeSlips } from './receipts'
import { AppContext, pages, type Modal, type Page } from './shared'
import { Dialogs } from './Dialogs'
import { Header, Home, Details } from './Overview'
import './style.css'
import './wallet.css'
import './motion.css'
import './mobile.css'
import './deck.css'
import './money.css'
import './piggy.css'
import './withdrawal.css'
import './transfer.css'
import { Feedback } from './feedback'

function route(): Page {
  const page = location.hash.slice(1)
  return Object.prototype.hasOwnProperty.call(pages, page) ? (page as Page) : 'home'
}
function App() {
  const [space, setSpace] = useState(loadSpace)
  const [page, setPage] = useState(route)
  const [today, setToday] = useState(() => dateKey())
  const [dark, setDark] = useState(() => read('alya:theme') === 'dark')
  const [masked, setMasked] = useState(() => read('alya:mask') === 'yes')
  const [modal, setModal] = useState<Modal | null>(null)
  const [toast, setToast] = useState('')
  const [warning, setWarning] = useState('')
  const timer = useRef<number>()
  function notify(message: string) {
    clearTimeout(timer.current)
    setToast(message)
    timer.current = window.setTimeout(() => setToast(''), 3500)
  }
  function open(value: Modal | null) {
    if (value) setToast('')
    setWarning('')
    setModal(value)
  }
  function go(next: Page) {
    open(null)
    setToast('')
    location.hash = next
    setPage(next)
  }
  useEffect(() => {
    const update = () => setToday(dateKey())
    const interval = window.setInterval(update, 30000)
    function change() {
      setPage(route())
      open(null)
    }
    function shortcut(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        open({ type: 'search' })
      }
    }
    window.addEventListener('focus', update)
    window.addEventListener('hashchange', change)
    window.addEventListener('keydown', shortcut)
    return () => {
      clearInterval(interval)
      window.removeEventListener('focus', update)
      window.removeEventListener('hashchange', change)
      window.removeEventListener('keydown', shortcut)
    }
  }, [])
  useEffect(() => {
    function refresh(e: StorageEvent) {
      if (e.key === slot || e.key === null) {
        if (!modal) setSpace(loadSpace())
        else setWarning('ข้อมูลเปลี่ยนในแท็บอื่น กรุณาโหลดหน้าใหม่ก่อนบันทึก')
      }
    }
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, [modal])
  useEffect(() => {
    document.title = pages[page][0] + ' • ALYA Money'
  }, [page])
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  }, [dark])
  function preference(key: string, value: string) {
    try {
      localStorage.setItem(key, value)
      return true
    } catch {
      notify('ไม่สามารถบันทึกได้ กรุณาตรวจสอบพื้นที่และสิทธิ์เบราว์เซอร์')
      return false
    }
  }
  function commit(next: Data, message = 'บันทึกแล้ว') {
    const fail = modal ? setWarning : notify
    if (read(slot) !== space.raw) {
      fail('ข้อมูลในแท็บอื่นเปลี่ยนไป กรุณาโหลดหน้าใหม่ก่อนบันทึก')
      return false
    }
    let data
    try {
      data = validate(next)
    } catch (e) {
      fail((e as Error).message)
      return false
    }
    const raw = JSON.stringify(data)
    try {
      localStorage.setItem(slot, raw)
    } catch {
      fail('บันทึกไม่ได้ กรุณาตรวจสอบพื้นที่ว่างและสิทธิ์เบราว์เซอร์')
      return false
    }
    const keep = new Set(slipKeys(data))
    const removed = slipKeys(space.data).filter((id) => !keep.has(id))
    if (removed.length) void storeSlips({}, removed).catch(() => notify('ลบไฟล์สลิปจากเครื่องไม่ได้'))
    setSpace({ data, raw, invalid: false })
    if (message) notify(message)
    return true
  }
  const message = toast && (
    <div className="toast" role="status">
      <Check size={17} />
      {toast}
    </div>
  )
  return (
    <AppContext.Provider
      value={{
        data: space.data,
        today,
        go,
        open,
        commit,
        masked,
        dark,
        notify,
        toggleTheme: () => {
          setDark(!dark)
          preference('alya:theme', dark ? 'light' : 'dark')
        },
        toggleMask: () => {
          setMasked(!masked)
          preference('alya:mask', masked ? 'no' : 'yes')
        },
      }}
    >
      {page === 'home' && <Feedback />}
      <Header />
      <main className="page-home">
        {space.invalid ? (
          <section className="panel padded">
            <h2>อ่านข้อมูลไม่ได้</h2>
            <p>เก็บสำเนาเดิมไว้ก่อนกู้คืนข้อมูลจากไฟล์สำรอง</p>
            <button className="btn" onClick={() => backupFile(space.raw!, 'recovery')}>
              ดาวน์โหลดข้อมูลเดิม
            </button>
            <label className="btn file">
              เลือกไฟล์สำรอง
              <input
                type="file"
                accept=".json"
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  if (file)
                    try {
                      open({ type: 'import', ...importBackup(await file.text()) })
                    } catch {
                      notify('ไฟล์ไม่ถูกต้อง')
                    }
                }}
              />
            </label>
          </section>
        ) : (
          <Home />
        )}
      </main>
      {page !== 'home' && !space.invalid && (
        <Details key={page} page={page}>
          <Feedback />
          {message}
        </Details>
      )}
      {modal && <Dialogs key={modal.type} modal={modal} warning={warning} />}
      {(page === 'home' || space.invalid) && message}
    </AppContext.Provider>
  )
}

class AppBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main role="alert" style={{ padding: '15vh 24px', textAlign: 'center' }}>
        <h2>ALYA Money เปิดหน้านี้ไม่ได้</h2>
        <p>ลองเปิดใหม่ หรืออัปเดต Android System WebView หากยังพบปัญหา</p>
        <p>ข้อมูลที่บันทึกไว้ยังอยู่ในเครื่องนี้</p>
        <button className="btn primary" onClick={() => {
          history.replaceState(null, '', location.pathname)
          location.reload()
        }}>เปิดหน้าแรกอีกครั้ง</button>
      </main>
    )
  }
}

createRoot(document.getElementById('root')!).render(<AppBoundary><App /></AppBoundary>)

if (!android && import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => console.warn('เปิดโหมดออฟไลน์ไม่ได้'))
}
