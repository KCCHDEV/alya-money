import { useRef, useState, type CSSProperties } from 'react'
import { ArrowRight, Check, ChevronsRight } from 'lucide-react'

type DragPoint = { id: number; x: number; y: number }
export function SwipeSave({
  onSave,
  disabled = false,
  label = 'ลากให้สุดเพื่อบันทึกสลิป',
  action = 'บันทึก',
}: {
  onSave: () => void
  disabled?: boolean
  label?: string
  action?: string
}) {
  const track = useRef<HTMLDivElement>(null)
  const start = useRef<DragPoint>()
  const [progress, setProgress] = useState(0)
  const [dragging, setDragging] = useState(false)
  const ready = progress === 1
  function measure(clientX: number) {
    if (!track.current || !start.current) return 0
    const bounds = track.current.getBoundingClientRect()
    const travel = Math.floor(bounds.width - bounds.height)
    if (travel <= 0) return 0
    return Math.max(0, Math.min(1, (clientX - start.current.x) / travel))
  }
  function cancel() {
    start.current = undefined
    setDragging(false)
    setProgress(0)
  }
  function finish() {
    cancel()
    if (!disabled) onSave()
  }
  return (
    <div
      className={'swipe-track ' + (disabled ? 'disabled' : ready ? 'ready' : '')}
      ref={track}
      data-dragging={dragging || undefined}
      style={{ '--slide': progress } as CSSProperties}
    >
      <span className="swipe-fill" />
      <span className="swipe-text" style={{ opacity: Math.max(0, 1 - progress * 2) }}>
        {label} <ChevronsRight size={18} />
      </span>
      {progress >= 0.7 && (
        <span className="swipe-hint" aria-hidden="true">
          {ready ? (start.current ? 'ปล่อยเพื่อ' : 'กด Enter เพื่อ') + action : 'ลากให้สุด'}
        </span>
      )}
      <div
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-disabled={disabled}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.floor(progress * 100)}
        aria-valuetext={ready ? 'ปล่อยหรือกด Enter เพื่อ' + action : 'เลื่อนไปขวาจนสุดแล้วกด Enter'}
        className="swipe-knob"
        onPointerDown={(e) => {
          if (disabled || e.button !== 0 || !e.isPrimary) return
          setDragging(true)
          e.currentTarget.setPointerCapture(e.pointerId)
          start.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
        }}
        onPointerMove={(e) => {
          if (start.current?.id === e.pointerId) setProgress(measure(e.clientX))
        }}
        onPointerUp={(e) => {
          if (start.current?.id !== e.pointerId) return
          if (measure(e.clientX) === 1) finish()
          else cancel()
        }}
        onPointerCancel={cancel}
        onLostPointerCapture={cancel}
        onBlur={cancel}
        onKeyDown={(e) => {
          if (disabled) return
          if (e.key === 'ArrowRight') setProgress(Math.min(1, progress + 0.25))
          else if (e.key === 'ArrowLeft') setProgress(Math.max(0, progress - 0.25))
          else if (e.key === 'Home' || e.key === 'Escape') cancel()
          else if (e.key === 'End') setProgress(1)
          else if (e.key === 'Enter') {
            if (ready && !start.current) finish()
          } else return
          e.preventDefault()
        }}
      >
        {ready ? <Check className="finish-check" strokeWidth={2.6} /> : <ArrowRight strokeWidth={2.4} />}
      </div>
    </div>
  )
}
