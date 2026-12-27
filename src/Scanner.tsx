import { useEffect, useRef, useState } from 'react'
import { Camera, ImagePlus, ScanQrCode, X } from 'lucide-react'
import { decodeQR, raster, scanImage } from './qrMedia'
import { parsePromptPay } from './promptpay'

export function Scanner({ close, accept }: { close: () => void; accept: (value: string) => void }) {
  const modal = useRef<HTMLDialogElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const [camera, setCamera] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const callback = useRef(accept)
  callback.current = accept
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
            parsePromptPay(qr)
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
      const qr = await scanImage(file)
      if (modal.current?.open) accept(qr)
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
          <h2>สแกน QR ของผู้รับ</h2>
          <button className="icon" aria-label="ปิดหน้าสแกน" onClick={close}>
            <X />
          </button>
        </header>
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
      </div>
    </dialog>
  )
}
