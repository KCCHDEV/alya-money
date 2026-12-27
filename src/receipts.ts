import { dataSchema, uid, type Data } from './model'
import { phonePreview } from './store'

// Keep large images outside localStorage. The ledger points to an immutable receipt id.
let database: Promise<IDBDatabase> | undefined
function openDB() {
  if (!database)
    database = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(phonePreview ? 'alya-money-playground' : 'alya-money', 1)
      request.onupgradeneeded = () => request.result.createObjectStore('slips')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  return database
}
export async function readSlip(id: string): Promise<string> {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const request = db.transaction('slips').objectStore('slips').get(id)
    request.onsuccess = () =>
      request.result ? resolve(request.result) : reject(new Error('ไม่พบรูปสลิปในเครื่องนี้'))
    request.onerror = () => reject(request.error)
  })
}
export type Pictures = Record<string, string>
export async function storeSlips(add: Pictures, remove: string[] = []) {
  if (!Object.keys(add).length && !remove.length) return
  const db = await openDB()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('slips', 'readwrite'),
      store = tx.objectStore('slips')
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
    for (const [key, url] of Object.entries(add)) store.add(url, key)
    for (const key of remove) store.delete(key)
  })
}
export function slipKeys(data: Data) {
  return data.entries.flatMap((e) => (e.receipt ? [e.receipt.id] : []))
}
export async function exportBackup(data: Data) {
  const slips: Pictures = {}
  for (const id of slipKeys(data)) slips[id] = await readSlip(id)
  return JSON.stringify({ ...data, slips })
}
export function importBackup(text: string) {
  const raw = JSON.parse(text)
  const data = dataSchema.parse(raw)
  const pictures: Pictures = {}
  for (const entry of data.entries) {
    if (!entry.receipt) continue
    const value = raw.slips?.[entry.receipt.id]
    if (
      typeof value !== 'string' ||
      value.length > 8_000_000 ||
      !/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/.test(value)
    )
      throw new Error('ข้อมูลรูปสลิปไม่ถูกต้อง')
    const id = uid()
    pictures[id] = value
    entry.receipt.id = id
  }
  return { data, pictures }
}
// First persist the image, then publish its id. A failed/stale ledger write must not orphan the image.
export async function commitWithImages(
  data: Data,
  pictures: Pictures,
  commit: (d: Data, msg: string) => boolean,
  message: string,
) {
  await storeSlips(pictures)
  if (commit(data, message)) return true
  await storeSlips({}, Object.keys(pictures))
  return false
}
