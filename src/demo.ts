import { blank, expenses, shift, uid, type Data, type Kind, type Task } from './model'

export function demo(today: string): Data {
  const data = blank()
  data.opening = 2850000
  function add(offset: number, kind: Kind, title: string, baht: number, category: string) {
    data.entries.push({ id: uid(), date: shift(today, offset), kind, title, category, amount: baht * 100 })
  }
  data.goals = [
    { id: uid(), title: 'ทริปญี่ปุ่น', target: 3000000 },
    { id: uid(), title: 'เงินสำรองฉุกเฉิน', target: 5000000 },
  ]
  add(0, 'expense', 'กาแฟและครัวซองต์', 135, expenses[0])
  add(0, 'income', 'ค่าจ้างออกแบบเว็บไซต์', 3500, 'งานเสริม')
  add(0, 'expense', 'ซื้อของเข้าบ้าน', 865, expenses[2])
  add(-1, 'expense', 'ค่าเดินทาง BTS', 95, expenses[1])
  add(-1, 'expense', 'ดินเนอร์กับครอบครัว', 1605, expenses[0])
  add(-1, 'income', 'ขายภาพถ่าย', 2150, 'งานเสริม')
  add(-2, 'expense', 'ช้อปปิ้งออนไลน์', 850, expenses[2])
  add(-2, 'income', 'ค่าทำโลโก้', 2800, 'งานเสริม')
  add(-3, 'expense', 'ซื้อหนังสือ', 490, expenses[6])
  add(-3, 'income', 'ค่าดูแลระบบ', 1450, 'งานเสริม')
  add(-4, 'expense', 'ค่าสมาชิกฟิตเนส', 1250, expenses[5])
  add(-4, 'income', 'ค่าออกแบบโปสเตอร์', 1950, 'งานเสริม')
  add(-5, 'expense', 'ค่าอินเทอร์เน็ต', 650, expenses[4])
  add(-5, 'income', 'งานวาดภาพประกอบ', 1000, 'งานเสริม')
  add(-6, 'expense', 'เติมน้ำมัน', 350, expenses[1])
  add(-6, 'income', 'ค่าตัดต่อวิดีโอ', 1450, 'งานเสริม')
  add(-7, 'save', 'เงินเก็บเที่ยวญี่ปุ่น', 8500, data.goals[0].id)
  add(-9, 'save', 'โอนเงินสำรอง', 10000, data.goals[1].id)
  add(-10, 'expense', 'ค่าเช่าห้อง', 7500, expenses[3])
  add(-11, 'income', 'เงินเดือน', 32500, 'เงินเดือน')
  for (let i = 1; i <= 5; i++) {
    add(-11 - 30 * i, 'income', 'เงินเดือน', 30000, 'เงินเดือน')
    add(-10 - 30 * i, 'expense', 'ค่าเช่าห้อง', 7500, expenses[3])
    add(-9 - 30 * i, 'expense', 'ค่าเรียนภาษา', 8500 + 400 * i, expenses[6])
    add(-8 - 30 * i, 'save', 'โอนเงินสำรอง', 3000, data.goals[1].id)
    add(-7 - 30 * i, 'expense', 'ค่าเดินทาง', 4900, expenses[1])
  }
  data.budgets = [5000, 2500, 3000, 8500, 1500, 1500].map((limit, i) => ({
    id: uid(),
    category: expenses[i],
    limit: limit * 100,
  }))
  function task(days: number, title: string, time: string, tag: Task['tag'], done = false) {
    data.tasks.push({ date: shift(today, days), id: uid(), title, time, tag, done })
  }
  task(0, 'ออกกำลังกายตอนเช้า', '07:00', 'สุขภาพ', true)
  task(0, 'ประชุมทีมโปรเจกต์ใหม่', '10:00', 'งาน', true)
  task(0, 'จ่ายค่าอินเทอร์เน็ต', '14:00', 'การเงิน')
  task(0, 'ซื้อของเข้าบ้าน', '17:30', 'ส่วนตัว')
  task(0, 'อ่านหนังสือ 30 นาที', '20:00', 'เรียน')
  task(1, 'ส่งงานออกแบบให้ลูกค้า', '09:30', 'งาน')
  task(2, 'นัดตรวจสุขภาพ', '11:30', 'สุขภาพ')
  task(4, 'สรุปค่าใช้จ่ายประจำสัปดาห์', '20:00', 'การเงิน')
  data.habits = ['ดื่มน้ำ 8 แก้ว', 'อ่านหนังสือ', 'ออกกำลังกาย', 'เข้านอนก่อน 5 ทุ่ม'].map((title, i) => ({
    id: uid(),
    title,
    days: Array.from({ length: 14 }, (_, j) => shift(today, -j)).filter(
      (_, j) => (j + i) % 5 !== 1 && (j || i !== 3),
    ),
  }))
  data.notes = [
    {
      id: uid(),
      date: today,
      title: 'ไอเดียสำหรับทริปญี่ปุ่น',
      body: 'ลองดูที่พักใกล้สถานีรถไฟ แล้วแยกงบเดินทางกับค่าอาหารไว้ต่างหาก',
    },
    {
      id: uid(),
      date: shift(today, -1),
      title: 'เรื่องดี ๆ ของวันนี้',
      body: 'ได้ใช้เวลากับครอบครัวและเริ่มวางแผนเงินออมสำหรับปีหน้า',
    },
  ]
  return data
}


export function phoneDemo(today: string): Data {
  const data = demo(today)
  data.name = 'Golf'
  data.opening = 250000
  data.wallets = [
    { name: 'บัญชีหลัก', opening: 1430000, color: '#1069dc' },
    { name: 'เงินเที่ยว', opening: 320000, color: '#8152cc' },
  ]
  data.mainWallet = 'บัญชีหลัก'
  data.goals[0].deadline = shift(today, 90)
  data.goals[1].deadline = shift(today, 180)
  data.entries = data.entries.map(e => ({ ...e, wallet: e.title.startsWith('กาแฟ') ? 'เงินสด' : 'บัญชีหลัก' }))
  return data
}
