import { android } from './device'
import { methods, shortcutName, type Bank, type Method } from './payment'

export function MethodPicker({
  bank,
  method,
  choose,
  canView,
  canText,
  onlyLaunch,
  pending,
}: {
  bank: Bank
  method: Method
  choose: (method: Method) => void
  canView: boolean
  canText: boolean
  onlyLaunch: boolean
  pending: boolean
}) {
  if (android && (bank === 'พร้อมเพย์' || bank === 'อื่น ๆ'))
    return <p className="method-picker">เลือกแอปที่รับรูปจากเมนูแชร์ของ Android</p>
  if (android)
    return (
      <div className="method-picker">
        <label>
          {pending ? 'วิธีส่งให้แอปที่เลือก' : 'เมื่อเลื่อนยืนยัน'}
          <select value={method} onChange={(e) => choose(e.target.value as Method)}>
            {canView && <option value="view">{bank === 'TrueMoney' ? 'เปิด QR ตรงใน TrueMoney (ทดลอง)' : 'เปิดรูป QR ด้วยแอปนี้'}</option>}
            {(!onlyLaunch || bank === 'TrueMoney') && (
              <option value="auto">{onlyLaunch ? 'ส่งตรงเท่านั้น (ยังใช้ไม่ได้)' :
                bank === 'TrueMoney' && canView ? 'แชร์ QR ตรงไป TrueMoney (ทดลอง)' : 'ส่งรูป QR โดยตรง (ทดลอง)'}</option>
            )}
            <option value="album">บันทึก QR แล้วเปิดแอป</option>
            {canText && <option value="text">ส่งข้อมูล QR เป็นข้อความ (ครั้งนี้)</option>}
          </select>
        </label>
        <p>
          {method === 'album'
            ? 'ALYA จะเก็บ QR พร้อมยอดไว้ในอัลบั้ม ALYA แล้วเปิด ' + bank + ' ให้เลือกภาพในเมนูสแกนจ่าย'
            : method === 'text'
              ? 'แชร์รหัส QR เป็นข้อความครั้งนี้เท่านั้น ถ้าเปิดหน้าแชต ให้กดย้อนกลับ'
              : bank === 'TrueMoney'
                ? onlyLaunch
                  ? 'ALYA จะไม่เปิดแอปหรือเก็บภาพเอง เลือกวิธีอื่นเพื่อดำเนินการต่อ'
                  : 'ส่ง QR ผู้รับพร้อมยอดให้ TrueMoney โดยไม่บันทึกลงอัลบั้ม แอปอาจเปิดแค่หน้าแรก'
              : 'Android รองรับการส่งรูปให้ ' + bank + ' แต่แอปอาจเปิดแค่หน้าแรก ถ้าเกิดขึ้นให้เลือกบันทึก QR แล้วเปิดแอป'}
        </p>
        <small>
          {method === 'album' ? 'รูปผู้รับจะอยู่ในคลังภาพจนกว่าจะบันทึกสลิปหรือล้างรายการ' : 'ตรวจชื่อผู้รับและยอดก่อนยืนยันในแอปที่ใช้จ่าย'}
        </small>
      </div>
    )
  return (
    <div className="method-picker">
      <label>
        เมื่อเลื่อนยืนยัน
        <select value={method} onChange={(e) => choose(e.target.value as Method)}>
          {Object.entries(methods).map(([key, label]) => (
            <option value={key} key={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {method === 'shortcut' ? (
        <p>
          ตั้งค่าในแอปคำสั่งลัดครั้งแรก สร้างคำสั่งชื่อ <b>{shortcutName(bank)}</b> ให้สร้าง QR
          จากข้อมูลเข้าของคำสั่งลัด บันทึกรูปไปที่อัลบั้ม แล้วเปิดแอปธนาคารของคุณ เลือกรูป QR
          ในแอปเพื่อตรวจและจ่าย
        </p>
      ) : method === 'tasker' ? (
        <p>
          ต้องตั้ง Tasker Secondary App Opened ไว้ก่อน ให้เปิดแอปธนาคารตามค่า <b>%alya_bank</b> และใช้{' '}
          <b>%alya_qr</b> เป็นข้อความ QR หรือบันทึกรูปจากหน้านี้ ใช้คำสั่งเปิดแอปที่กำหนดเองเท่านั้น
        </p>
      ) : method === 'album' ? (
        <p>ดาวน์โหลดรูป QR ของผู้รับ แล้วเลือกรูปจากอัลบั้มในเมนูสแกนจ่ายของธนาคาร</p>
      ) : (
        <p>เลือกแอปธนาคารที่รับรูปได้จากเมนูแชร์ หรือบันทึกรูปแล้วเลือกจากอัลบั้มในแอปธนาคาร</p>
      )}
      <small>
        ชื่อธนาคารใช้บันทึกแหล่งจ่าย ในโหมดแชร์ให้เลือกแอปจากเมนูของเครื่อง การเปิดผ่านทางลัดส่งข้อมูล QR
        ไปยังทางลัดที่คุณตั้งไว้ ต้องตรวจและยืนยันการโอนในแอปธนาคาร
      </small>
    </div>
  )
}
