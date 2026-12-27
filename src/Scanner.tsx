import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Camera, ImagePlus, Link2, ScanQrCode, Settings2, X } from 'lucide-react'
import { decodeQR, raster, readQRImage } from './qrMedia'
import { parsePromptPay } from './promptpay'
import { useApp } from './shared'
import { android, bankCapabilities, isTrueMoneyLink, paymentApps, trueMoneyBlocked } from './device'
import { scanWallet, walletMethod } from './walletSettings'

function scanNotice() {
  if (!android) return ''
  const available = bankCapabilities()
  const bank = scanWallet()
  if (bank === 'TrueMoney' && available.TrueMoney === 'missing') return 'ไม่พบ TrueMoney ในเครื่อง เลือกกระเป๋าอื่นในตั้งค่า'
  if (paymentApps(available, bank).selected !== 'TrueMoney') return ''
  const method = walletMethod('TrueMoney', available, true, !!android.viewImage)
  if (method === 'album') return 'TrueMoney · ตั้งไว้ให้เลือกรูปจากอัลบั้ม เปลี่ยนวิธีได้ในตั้งค่ากระเป๋า'
  return trueMoneyBlocked('TrueMoney', method, available)
    ? 'ยังส่งตรงไม่ได้ หากไม่อยากเลือกรูป ให้สแกนใน TrueMoney แล้วกลับมาจดรายจ่าย'
    : 'TrueMoney · ทดลองส่ง QR พร้อมยอดโดยไม่เก็บลงอัลบั้ม'
}

export function Scanner({ close, accept, allowSettings }: { close: () => void; accept: (value: string) => void; allowSettings?: boolean }) {
  const { go } = useApp()
  const modal = useRef<HTMLDialogElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const [camera, setCamera] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice] = useState(() => allowSettings ? scanNotice() : '')
  const linksEnabled = allowSettings && !!android?.openTrueMoneyLink
  const [link, setLink] = useState<string | null>(null)
  function showLink(value: string) {
    setError('')
    setCamera(false)
    setLink(value)
  }
  function review(value: string) {
    if (linksEnabled && isTrueMoneyLink(value)) return showLink(value)
    parsePromptPay(value)
    accept(value)
  }
  const callback = useRef(review)
  callback.current = review
  useEffect(() => {
    const dialog = modal.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  useEffect(() => {
    if (!camera) return
    let alive = true,
      stream: MediaStream | undefined,
      timer = 0
    const stop = () => stream?.getTracks().forEach((track) => track.stop())
    async function scan() {
      if (!alive) return
      const player = video.current!
      try {
        if (player.readyState >= 2) {
          const qr = await decodeQR(raster(player, 1050).pixels)
          if (!alive) return
          if (qr) {
            callback.current(qr)
            return
          }
        }
      } catch (e) {
        if (alive) setError((e as Error).message)
      }
      if (alive) timer = window.setTimeout(scan, 240)
    }
    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error()
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
          audio: false,
        })
        if (!alive) {
          stop()
          return
        }
        video.current!.srcObject = stream
        await video.current!.play()
        void scan()
      } catch {
        if (alive) {
          setCamera(false)
          setError('เปิดกล้องไม่ได้ กรุณาอนุญาตกล้องผ่าน HTTPS หรือเลือก QR จากรูป')
        }
      }
    }
    void start()
    function hidden() {
      if (document.hidden) setCamera(false)
    }
    document.addEventListener('visibilitychange', hidden)
    return () => {
      alive = false
      stop()
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', hidden)
    }
  }, [camera])
  async function fromFile(file?: File) {
    if (!file) return
    setCamera(false)
    setBusy(true)
    setError('')
    try {
      const qr = await readQRImage(file)
      if (modal.current?.open) review(qr)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <dialog ref={modal} className="scanner" aria-label="สแกน QR ของผู้รับ" onCancel={close}>
      <div className="dialog-content">
        <header className="spread">
          <h2>{link === null ? 'สแกน QR ของผู้รับ' : 'ลิงก์ TrueMoney'}</h2>
          <button className="icon" aria-label="ปิดหน้าสแกน" onClick={close}>
            <X />
          </button>
        </header>
        {link !== null && linksEnabled ? (
          <TrueMoneyLink initial={link} back={() => setLink(null)} close={close} />
        ) : <>
        <div className="camera-view">
          {camera ? (
            <video ref={video} autoPlay muted playsInline />
          ) : (
            <div className="camera-off">
              <ScanQrCode size={72} strokeWidth={1.3} />
              <b>{busy ? 'กำลังอ่าน QR' : 'QR พร้อมเพย์'}</b>
              <span>{busy ? 'รอสักครู่' : 'เปิดกล้องหรือเลือกรูปจากเครื่อง'}</span>
            </div>
          )}
          <i aria-hidden="true" />
        </div>
        {error ? (
          <p role="alert" className="negative">
            {error}
          </p>
        ) : (
          <p>{camera ? 'วาง QR พร้อมเพย์ของผู้รับไว้ในกรอบ' : 'ใช้ QR รับเงินของปลายทางเท่านั้น'}</p>
        )}
        {notice && <p className="scan-notice" role="status">{notice}</p>}
        <div className="actions">
          <button
            className="btn primary"
            disabled={busy}
            onClick={() => {
              setCamera(!camera)
              setError('')
            }}
          >
            <Camera />
            {camera ? 'ปิดกล้อง' : 'เปิดกล้อง'}
          </button>
          <label className="btn file">
            <ImagePlus />
            {busy ? 'กำลังอ่าน…' : 'เลือกรูป QR'}
            <input
              aria-label="เลือกรูป QR"
              type="file"
              accept="image/*"
              disabled={busy}
              onChange={(e) => {
                void fromFile(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </label>
        </div>
        {linksEnabled && (
          <button type="button" className="scan-preferences tmn-entry" disabled={busy} onClick={() => showLink('')}>
            <Link2 size={18} /> วางลิงก์ TrueMoney
          </button>
        )}
        {allowSettings && (
          <button type="button" className="scan-preferences" disabled={busy} onClick={() => go('settings')}>
            <Settings2 size={18} /> ตั้งค่ากระเป๋า
          </button>
        )}
        </>}
      </div>
    </dialog>
  )
}

function TrueMoneyLink({ initial, back, close }: { initial: string; back: () => void; close: () => void }) {
  const [value, setValue] = useState(initial)
  const [failed, setFailed] = useState(false)
  const [opening, setOpening] = useState(false)
  const valid = isTrueMoneyLink(value.trim())
  useEffect(() => {
    const result = (event: Event) => {
      if ((event as CustomEvent).detail === true) return close()
      setFailed(true)
      setOpening(false)
    }
    window.addEventListener('alya-truemoney-link', result)
    return () => window.removeEventListener('alya-truemoney-link', result)
  }, [close])
  function launchLink() {
    if (!valid || opening || !android?.openTrueMoneyLink) return
    setOpening(true)
    setFailed(false)
    try {
      android.openTrueMoneyLink(value.trim())
    } catch {
      setOpening(false)
      setFailed(true)
    }
  }
  return (
    <section className="tmn-link">
      <Link2 size={34} aria-hidden="true" />
      <label>ลิงก์ที่ร้านค้าหรือผู้รับส่งให้
        <input type="url" value={value} autoComplete="off" spellCheck={false} autoCapitalize="none" disabled={opening}
          onChange={e => { setValue(e.target.value); setFailed(false) }} placeholder="https://tmn.app.link/…" />
      </label>
      {value && !valid && <p role="alert">รับเฉพาะลิงก์สั้น https://tmn.app.link/ ที่ไม่มีพารามิเตอร์ต่อท้าย</p>}
      <p>ALYA เปิดลิงก์เดิมโดยไม่เติมยอด ลิงก์อาจพาไปหน้าอื่นได้ โปรดตรวจชื่อผู้รับและจำนวนเงินใน TrueMoney ก่อนโอน</p>
      {failed && <p role="alert">เปิดลิงก์ไม่ได้ ตรวจว่าติดตั้ง TrueMoney และแอปรองรับลิงก์นี้</p>}
      <button type="button" className="btn primary" disabled={!valid || opening} onClick={launchLink}>เปิดใน TrueMoney</button>
      <button type="button" className="scan-preferences" disabled={opening} onClick={back}><ArrowLeft size={17} /> กลับไปสแกน QR</button>
    </section>
  )
}
