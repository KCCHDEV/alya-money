import qrcode from 'qrcode-generator'

export async function decodeQR(pixels: ImageData) {
  const jsQR = (await import('jsqr')).default
  return jsQR(pixels.data, pixels.width, pixels.height, { inversionAttempts: 'attemptBoth' })?.data
}

export function raster(source: HTMLImageElement | HTMLVideoElement, maxSide = 1600) {
  const width = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth
  const height = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight
  const scale = Math.min(1, maxSide / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  if (canvas.width < 1 || canvas.height < 1) throw new Error('ไม่พบภาพ')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
  return { canvas, pixels: ctx.getImageData(0, 0, canvas.width, canvas.height) }
}
async function loadImage(file: File) {
  if (!/^image\/(jpe?g|webp|png|heic|heif|avif|gif)$/.test(file.type) || file.size > 15 * 1024 * 1024)
    throw new Error('เลือกรูปภาพที่มีขนาดไม่เกิน 15 MB')
  const img = new Image()
  img.src = URL.createObjectURL(file)
  try {
    await img.decode()
    return raster(img)
  } catch {
    throw new Error('เปิดรูปนี้ไม่ได้ ลองเลือกรูป JPG หรือ PNG')
  } finally {
    URL.revokeObjectURL(img.src)
  }
}
// Camera and imported images go through the same validation in Scanner.
export async function readQRImage(file: File) {
  const result = await decodeQR((await loadImage(file)).pixels)
  if (!result) throw new Error('ไม่พบ QR ในรูป ลองเลือกรูปที่เห็น QR ชัดเจน')
  return result
}
export async function prepareSlip(file: File) {
  const { canvas, pixels } = await loadImage(file)
  const code = await decodeQR(pixels)
  if (code?.startsWith('000201') && code.includes('A00000067701'))
    throw new Error('รูปนี้เป็น QR สำหรับจ่ายเงิน กรุณาเลือกสลิปหลังโอนสำเร็จ')
  if (Math.min(canvas.width, canvas.height) < 90) throw new Error('ภาพเล็กเกินไป กรุณาเลือกรูปสลิปที่อ่านได้')
  const image = canvas.toDataURL('image/jpeg', 0.92)
  const digest = crypto.subtle && (await crypto.subtle.digest('SHA-256', new TextEncoder().encode(image)))
  const fingerprint = digest
    ? Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
    : undefined
  return { image, fingerprint }
}

export function renderQR(payload: string) {
  const code = qrcode(0, 'M')
  code.addData(String.fromCharCode(...new TextEncoder().encode(payload)), 'Byte')
  code.make()
  const count = code.getModuleCount()
  const canvas = document.createElement('canvas')
  const size = Math.max(5, Math.ceil(540 / (count + 8)))
  canvas.width = canvas.height = (count + 8) * size
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#000'
  for (let y = 0; y < count; y++)
    for (let x = 0; x < count; x++)
      if (code.isDark(y, x)) ctx.fillRect((x + 4) * size, (y + 4) * size, size, size)
  const url = canvas.toDataURL('image/png')
  const binary = atob(url.split(',')[1])
  const file = new File([Uint8Array.from(binary, (c) => c.charCodeAt(0))], 'ALYA-Recipient.png', {
    type: 'image/png',
  })
  return { url, file }
}
