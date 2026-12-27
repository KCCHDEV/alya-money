import { describe, expect, test } from 'bun:test'
import { lockAxis, readyToThrow, swipeStep } from '../src/walletGesture'

describe('wallet gestures', () => {
  test('ignore jitter and never lift a side wallet, a downward stroke or an ambiguous diagonal', () => {
    expect(lockAxis(-7, 2, true)).toBeUndefined()
    expect(lockAxis(1, -90, false)).toBe('cancel')
    expect(lockAxis(0, 12, true)).toBe('cancel')
    expect(lockAxis(15, -16, true)).toBe('cancel')
    expect(lockAxis(9, -25, true)).toBe('lift')
    expect(lockAxis(-25, -9, false)).toBe('swipe')
  })
  test('short horizontal motion springs back, measured drags and quick flicks switch one place', () => {
    expect(swipeStep(-26, 320, 30)).toBe(0)
    expect(swipeStep(-54, 320, 360)).toBe(0)
    expect(swipeStep(-54, 320, 85)).toBe(1)
    expect(swipeStep(82, 320, 420)).toBe(-1)
    expect(swipeStep(-615, 320, 355)).toBe(1)
  })
  test('only release high enough and near the vertical axis can confirm', () => {
    expect(readyToThrow(0, -81)).toBe(false)
    expect(readyToThrow(73, -85)).toBe(false)
    expect(readyToThrow(11, 100)).toBe(false)
    expect(readyToThrow(7, -82)).toBe(true)
  })
})
