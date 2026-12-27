import { useEffect, useState, type CSSProperties } from 'react'
import { Volume2, VolumeX } from 'lucide-react'
import { read } from './store'
import { Art } from './shared'

type Effect = 'tick' | 'coin' | 'zip' | 'lift' | 'deposit' | 'goal' | 'rattle' | 'catch' | 'send'
let audio: AudioContext | undefined
let enabled = read('alya:sound') !== 'off'
function unlock() {
  if (!enabled || !window.AudioContext) return
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume().catch(() => {})
  } catch { /* Sound is optional. */ }
}
export function effect(which: Effect) {
  if (!enabled) return
  unlock()
  const ctx = audio
  if (!ctx || ctx.state === 'closed') return
  try {
    // Short percussive envelopes: a soft button, a lifted wallet, a metallic coin.
    const ping = (hz: number, end: number, length: number, volume: number, delay = 0) => {
      const wave = ctx.createOscillator()
      const gain = ctx.createGain()
      const t = ctx.currentTime + delay
      wave.frequency.setValueAtTime(hz, t)
      wave.frequency.exponentialRampToValueAtTime(end, t + length)
      gain.gain.setValueAtTime(.0001, t)
      gain.gain.exponentialRampToValueAtTime(volume, t + .005)
      gain.gain.exponentialRampToValueAtTime(.0001, t + length)
      wave.connect(gain).connect(ctx.destination)
      wave.start(t)
      wave.stop(t + length)
    }
    if (which === 'tick') ping(530, 195, .052, .032)
    else if (which === 'zip') ping(190, 720, .19, .052)
    else if (which === 'lift') ping(470, 1030, .12, .035)
    else if (which === 'send') {
      ping(290, 1170, .235, .038)
      ping(1590, 360, .29, .026, .21)
    }
    else if (which === 'rattle') {
      // Loose coins knocking against the ceramic as the direction changes.
      ping(510, 290, .071, .039)
      ping(2100, 1950, .096, .016, .012)
      ping(1310, 1170, .118, .022, .045)
    } else if (which === 'catch') {
      // A short metal clink over a softer impact inside the leather pocket.
      ping(315, 108, .127, .043)
      ping(1730, 1690, .206, .037, .008)
      ping(2780, 2700, .133, .016, .017)
    } else if (which === 'deposit') {
      // Metallic rim, hollow ceramic resonance and a second, softer bounce.
      ping(2910, 2580, .12, .034)
      ping(1640, 1590, .28, .055)
      ping(530, 268, .19, .073, .092)
      ping(1220, 1170, .32, .042, .105)
      ping(1890, 1760, .17, .025, .212)
    } else {
      ping(1150, 1100, .24, .044)
      ping(2480, 2390, .16, .013)
      ping(1570, 1540, .35, .036, .075)
      if (which === 'goal') {
        ping(820, 1600, .42, .038, .16)
        ping(440, 98, .31, .055, .22)
        for (let i = 0; i < 7; i++) {
          const hz = 1800 + (i * 719 % 1400)
          ping(hz, hz * .92, .28, .015, .31 + i * .075)
        }
      }
    }
  } catch { /* A suspended context must not interrupt the ledger. */ }
}
export function celebrate(pig = false) {
  effect('coin')
  window.dispatchEvent(new CustomEvent('alya-saved', { detail: { pig } }))
}
function switchSound() {
  enabled = !enabled
  try { localStorage.setItem('alya:sound', enabled ? 'on' : 'off') } catch {}
  if (enabled) effect('coin')
  window.dispatchEvent(new Event('alya-sound-change'))
}
if (import.meta.env.DEV) window.addEventListener('alya-sound-switch', switchSound)

export function SoundButton() {
  const [active, setActive] = useState(enabled)
  useEffect(() => {
    const sync = () => setActive(enabled)
    window.addEventListener('alya-sound-change', sync)
    return () => window.removeEventListener('alya-sound-change', sync)
  }, [])
  return (
    <button type="button" aria-pressed={active} aria-label={active ? 'ปิดเสียงเอฟเฟกต์' : 'เปิดเสียงเอฟเฟกต์'} className="btn sound-toggle"
      onClick={switchSound}>
      {active ? <Volume2 /> : <VolumeX />} {active ? 'เปิดเสียงอยู่' : 'ปิดเสียงอยู่'}
    </button>
  )
}
export function Feedback() {
  const [burst, setBurst] = useState<{ pig: boolean; at: number }>()
  useEffect(() => {
    let timer = 0
    function tap(event: Event) {
      if (event.target instanceof Element && event.target.closest('button:not(:disabled):not(.sound-toggle)')) effect('tick')
      else unlock()
    }
    function saved(event: Event) {
      setBurst({ ...(event as CustomEvent).detail, at: performance.now() })
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setBurst(undefined), 1180)
    }
    window.addEventListener('pointerdown', tap, true)
    window.addEventListener('keydown', unlock)
    window.addEventListener('alya-saved', saved)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('pointerdown', tap, true)
      window.removeEventListener('keydown', unlock)
      window.removeEventListener('alya-saved', saved)
    }
  }, [])
  if (!burst) return null
  return (
    <div key={burst.at} aria-hidden="true" className="saved-burst">
      <span><Art name={burst.pig ? 'pig' : 'wallet'} size={80} /></span>
      {Array.from({ length: 14 }, (_, i) => {
        const a = 2.4 * i
        const r = 75 + (i * 43 % 76)
        return <i key={i} style={{ '--dx': Math.cos(a)*r+'px', '--dy': Math.sin(a)*r+'px',
          '--turn': (i*71)+'deg', '--delay': (i%5)*19+'ms' } as CSSProperties} />
      })}
    </div>
  )
}
