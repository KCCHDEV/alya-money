import { expect, test } from 'bun:test'
import { overPig, reachesGoal, trackShake, type Shake } from '../src/piggy'

test('a deposit celebrates only when it crosses the target, including the last satang', () => {
  expect(reachesGoal(850000, 2149999, 3000000)).toBe(false)
  expect(reachesGoal(2999999, 1, 3000000)).toBe(true)
  expect(reachesGoal(850000, 2150000, 3000000)).toBe(true)
  expect(reachesGoal(850000, 2150001, 3000000)).toBe(true)
  expect(reachesGoal(3000000, 500, 3000000)).toBe(false)
  expect(reachesGoal(3100000, 500, 3000000)).toBe(false)
})

test('the slot and pig accept drops at different sizes, the coin origin and misses do not', () => {
  for (const width of [165, 240, 320]) {
    const pig = { left: 29, top: 290, width, height: width * 194 / 264 }
    const x = pig.left + width / 2
    expect(overPig(x, pig.top + pig.height * 35 / 194, pig)).toBe(true)
    expect(overPig(x + width * .25, pig.top + pig.height * .6, pig)).toBe(true)
    expect(overPig(x, pig.top - width * .27, pig)).toBe(false)
    expect(overPig(pig.left - 1, pig.top + pig.height / 2, pig)).toBe(false)
    expect(overPig(x, pig.top + pig.height, pig)).toBe(false)
  }
})

function shake(moves: number[], width = 200) {
  return moves.reduce<Shake>((state, dx) => trackShake(state, dx, width),
    { direction: 0, extreme: 0, ready: false })
}

test('one complete back-and-forth shake arms withdrawal in either direction', () => {
  for (const width of [130, 215, 290]) {
    expect(shake([-55, 0], width).ready).toBe(true)
    expect(shake([15, 55, 45, -50, 10], width).ready).toBe(true)
    expect(shake([55, 40, 30, 20, 10, 0], width).ready).toBe(true)
  }
})

test('touch jitter, a one-way drag and a short bounce do not arm withdrawal', () => {
  expect(shake([0]).ready).toBe(false)
  expect(shake([1, 20, 30, 55, 90]).ready).toBe(false)
  expect(shake([90, 74, 75, 73, 76, 74]).ready).toBe(false)
  expect(shake(Array.from({length: 120}, (_, i) => i % 2 ? 10 : -10)).ready).toBe(false)
})
