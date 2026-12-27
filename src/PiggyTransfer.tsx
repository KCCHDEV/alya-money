import type { ReactNode } from 'react'
import { Check, Coins, Target, Wallet } from 'lucide-react'
import { money, savings, type Entry } from './model'
import { useApp } from './shared'

export type TransferProps = {
  draft: Entry
  posted: boolean
  after: number
  onDrop: () => boolean
  children: ReactNode
}

type FrameProps = Omit<TransferProps, 'onDrop'> & {
  phase: 'idle' | 'drag' | 'ready' | 'miss'
  hint: string
  confirm: () => void
  scene: ReactNode
}

export function PiggyTransfer({ draft, posted, after, phase, hint, confirm, scene, children }: FrameProps) {
  const { data, masked } = useApp()
  const goal = data.goals.find(g => g.id === draft.category)!
  const withdraw = draft.kind === 'withdraw'
  const current = savings(data.entries, goal.id)
  const percent = Math.min(100, current * 100 / goal.target)
  const walletCaption = posted ? 'คงเหลือ ' : withdraw ? 'ยอดในกระเป๋าหลังถอน ' : 'หลังออมจะเหลือ '
  return (
    <div className="pig-transfer" data-kind={draft.kind} data-phase={posted ? 'posted' : phase}>
      <div className="pig-total">
        <div className="pig-title"><Target size={17} /><b>{goal.title}</b></div>
        <strong data-wide={draft.amount >= 100000000 || undefined}>{money(draft.amount, true)}</strong>
        <div className="pig-progress">
          <div className="spread">
            <span>{masked ? 'ยอดออม' : (withdraw ? 'ในกระปุก ' : 'ออมแล้ว ') + money(current) + ' / ' + money(goal.target)}</span>
            <b>{Math.floor(percent)}%</b>
          </div>
          <div role="progressbar" aria-label="เงินออมสะสม" aria-valuenow={Math.floor(percent)}>
            <i style={{ width: percent + '%' }} />
          </div>
        </div>
      </div>
      {scene}
      <b className="pig-hint" role="status">{hint}</b>
      <div className="pig-from">
        {children}
        <small className={after < 0 ? 'negative' : ''}>{walletCaption}{masked ? '••••' : money(after, true)}</small>
      </div>
      <button type="button" className="btn primary pig-submit" onClick={confirm} disabled={posted || phase === 'drag' || phase === 'ready'}>
        {posted ? <><Check />บันทึกแล้ว</> : withdraw ? <><Wallet />ถอนเข้ากระเป๋า</> : <><Coins />หยอดเหรียญ</>}
      </button>
    </div>
  )
}
