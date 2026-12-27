import { z } from 'zod'
import { parsePromptPay } from './promptpay'

export const banks = [
  'พร้อมเพย์',
  'K PLUS',
  'SCB EASY',
  'Krungthai NEXT',
  'TrueMoney',
  'Bangkok Bank',
  'krungsri',
  'ttb touch',
  'MyMo',
  'BAAC Mobile',
  'อื่น ๆ',
] as const
export type Bank = (typeof banks)[number]
export const methods = {
  auto: 'ส่งรูปให้แอปผ่านเมนูแชร์',
  album: 'เก็บรูปผู้รับเพื่อนำเข้าแอป',
  shortcut: 'เปิดผ่านคำสั่งลัด iPhone',
  tasker: 'เปิดผ่าน Tasker บน Android',
}
export type Method = keyof typeof methods | 'view' | 'text'
export const paymentDetails = z
  .object({
    id: z.string().min(1).max(64),
    bank: z.enum(banks),
    payload: z.string().max(1024),
    date: z.iso.date(),
    title: z.string().min(1).max(100),
    amount: z.int().positive().max(99_999_999_999),
    category: z.string(),
  })
  .refine((p) => {
    try {
      return parsePromptPay(p.payload).amount === p.amount
    } catch {
      return false
    }
  }, 'ตรวจสอบรายการที่รอแนบสลิปไม่ได้')
export type Payment = z.infer<typeof paymentDetails>
export const receiptDetails = z.object({
  id: z.string().regex(/^[\da-f-]{16,64}$/i),
  bank: z.enum(banks),
  payee: z.string().max(60),
  fingerprint: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .optional(),
})
export type Receipt = z.infer<typeof receiptDetails>

export function shortcutName(bank: Bank) {
  return 'ALYA ' + bank
}
export function shortcutURL(method: Method, payment: Payment) {
  const payload = encodeURIComponent(payment.payload)
  if (method === 'shortcut')
    return (
      'shortcuts://run-shortcut?name=' +
      encodeURIComponent(shortcutName(payment.bank)) +
      '&input=text&text=' +
      payload
    )
  if (method === 'tasker')
    return (
      'intent://secondary?alya_bank=' +
      encodeURIComponent(payment.bank) +
      '&alya_qr=' +
      payload +
      '#Intent;scheme=tasker;package=net.dinglisch.android.taskerm;end'
    )
  return null
}
