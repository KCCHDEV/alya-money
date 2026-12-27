import { android } from './device'
import { blank, dataSchema, dateKey, type Data } from './model'

import { phoneDemo } from './demo'

export const phonePreview = !!import.meta.env?.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).get('preview') === 'phone'
export const slot = phonePreview ? 'alya:playground:v1' : 'alya:personal:v1'
export function read(key: string) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function loadSpace() {
  const raw = read(slot)
  const initial = raw === null && phonePreview ? phoneDemo(dateKey()) : blank()
  if (raw === null) return { data: initial, raw, invalid: false }
  try {
    return { data: dataSchema.parse(JSON.parse(raw)), raw, invalid: false }
  } catch {
    // Keep the original string available for recovery and prevent implicit replacement.
    return { data: blank(), raw, invalid: true }
  }
}

export function backupFile(text: string, label: string) {
  if (android) return android.saveFile(text, 'json')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  link.download = 'alya-backup-' + label + '-' + dateKey() + '.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

export function validate(data: Data) {
  const parsed = dataSchema.safeParse(data)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    throw new Error(issue.code === 'custom' ? issue.message : 'กรุณาตรวจสอบชื่อ วันที่ และจำนวนเงินอีกครั้ง')
  }
  return parsed.data
}
