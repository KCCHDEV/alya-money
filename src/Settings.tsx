import { Download, Upload, Moon, Sun } from 'lucide-react'
import { satang } from './model'
import { PageHead, useApp } from './shared'
import { backupFile, read } from './store'
import { exportBackup, importBackup } from './receipts'
import { WalletPreferences } from './WalletPreferences'

export function Settings() {
  const { data, commit, dark, toggleTheme, open, notify } = useApp()
  async function restore(file?: File) {
    if (!file) return
    try {
      const saved = importBackup(await file.text())
      open({ type: 'import', ...saved })
    } catch {
      notify('ไฟล์ไม่ถูกต้อง กรุณาเลือกไฟล์สำรอง ALYA Money')
    }
  }
  return (
    <>
      <PageHead page="settings" />
      <WalletPreferences />
      <section className="panel padded">
        <div className="spread">
          <h2>โปรไฟล์</h2>
          <button className="btn" onClick={toggleTheme}>
            {dark ? <Sun /> : <Moon />}
            {dark ? 'โหมดสว่าง' : 'โหมดมืด'}
          </button>
        </div>
        <form
          className="fields"
          key={data.name + data.opening}
          onSubmit={(event) => {
            event.preventDefault()
            const fields = new FormData(event.currentTarget)
            commit(
              {
                ...data,
                name: String(fields.get('name')).trim(),
                opening: satang(String(fields.get('opening'))),
              },
              'บันทึกการตั้งค่าแล้ว',
            )
          }}
        >
          <div className="field-row">
            <label>
              ชื่อที่แสดง
              <input required name="name" maxLength={30} defaultValue={data.name} />
            </label>
            <label>
              ยอดตั้งต้นกระเป๋าเงินสด (บาท)
              <input
                name="opening"
                type="number"
                step=".01"
                min="-999999999.99"
                max="999999999.99"
                required
                defaultValue={data.opening / 100}
              />
            </label>
          </div>
          <small>ยอดเงินที่ใช้ได้รวมทุกกระเป๋า หักเงินที่กันไว้ในเป้าหมายออมแล้ว</small>
          <button className="btn primary">บันทึกการตั้งค่า</button>
        </form>
      </section>
      <section className="panel padded">
        <h2>ข้อมูลส่วนตัว</h2>
        <p>
          ข้อมูลและสลิปเก็บในพื้นที่ของแอปหรือเบราว์เซอร์นี้ สำรองข้อมูลก่อนถอนการติดตั้ง ล้างข้อมูล
          หรือเปลี่ยนอุปกรณ์
        </p>
        {read('alya:demo:v1') && (
          <button className="btn" onClick={() => backupFile(read('alya:demo:v1')!, 'previous-demo')}>
            ดาวน์โหลดข้อมูลจากโหมดตัวอย่างเดิม
          </button>
        )}
      </section>
      <section className="panel padded">
        <h2>สำรองและกู้คืนข้อมูล</h2>
        <p>
          บันทึกไฟล์ JSON ของพื้นที่นี้ไว้ในที่ปลอดภัย ไฟล์มีข้อมูลการเงิน รูปสลิป
          และบันทึกส่วนตัวแบบไม่เข้ารหัส
        </p>
        <div className="actions">
          <button
            className="btn"
            onClick={async () => {
              try {
                backupFile(await exportBackup(data), 'personal')
              } catch {
                notify('สำรองข้อมูลไม่ได้ กรุณาตรวจสอบรูปสลิปในเครื่อง')
              }
            }}
          >
            <Download />
            สำรองข้อมูล
          </button>
          <label className="btn file">
            <Upload />
            กู้คืนข้อมูล
            <input
              type="file"
              accept=".json,application/json"
              onChange={(e) => {
                restore(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </label>
        </div>
      </section>
    </>
  )
}
