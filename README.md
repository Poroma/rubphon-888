# รับพร@888

เว็บสำหรับงานอีเวนต์: เลือกโปรแกรม → ลงทะเบียนผ่าน QR → จับรางวัล
เป็น HTML/CSS/JS ล้วน ไม่ต้อง build เปิด `index.html` ได้เลย (หน้าตาอิงจาก [DESIGN.md](DESIGN.md))

## เว็บไซต์

- เว็บจริง: https://poroma.github.io/rubphon-888/ (GitHub Pages จาก branch `main` — push แล้วเว็บอัปเดตเองภายใน ~1 นาที)
- Repo: https://github.com/Poroma/rubphon-888
- งานที่เหลือ / สถานะล่าสุด: [Continue.md](Continue.md)

## โครงสร้างหน้า

```
index.html        หน้าเลือกโปรแกรม (Hub)
 ├─ raffle.html   โปรแกรม 1: จับรางวัล (สล็อตหมุนรายชื่อ)
 ├─ wheel.html    โปรแกรม 2: วงล้อสุ่ม (ใส่ซ้ำเพิ่มโอกาส, เอาผลออกจากวงล้อได้)
 └─ soidao.html   โปรแกรม 3: สอยดาว (กระดานดาวมีหมายเลข, ดาวรางวัล/ดาวเปล่า)

session.html      ฝั่งผู้จัด: สร้าง Session วันนี้, แสดง QR/ลิงก์, ดูรายชื่อผู้ลงทะเบียน
history.html      ฝั่งผู้จัด: Session ย้อนหลังทั้งหมด — สลับกลับไปใช้, ดู/คัดลอกรายชื่อและผลรางวัล, ลบทั้งงาน
register.html     ฝั่งผู้เข้าร่วม: เปิดจาก QR (register.html#รหัสSession) แล้วกรอกชื่อ
```

## ไฟล์ที่ใช้ร่วมกัน

| ไฟล์ | หน้าที่ |
|---|---|
| `css/theme.css` | Design tokens จาก DESIGN.md + ธีมสี 6 แบบ (`data-palette`) + โหมดมืด (`data-theme`) |
| `css/base.css` | ปุ่ม การ์ด ฟอร์ม ตาราง dialog toast เมนูธีม |
| `js/ui.js` | `UI.toast`, `UI.ask` (confirm), ธีม/โหมดมืดในหัวหน้า (`<div data-shell-tools>`), helper วันที่/คัดลอก |
| `js/config.js` | ใส่ Web app URL ของ Google Apps Script |
| `js/store.js` | ชั้นข้อมูล Session + ผู้ลงทะเบียน (Google Sheets หรือโหมดทดสอบ; ทุกฟังก์ชันคืน Promise) |
| `js/session-sync.js` | ผูกผลของโปรแกรมเข้ากับ Session: บันทึกทุกครั้งที่ผลเปลี่ยน และล้างเมื่อเริ่ม Session ใหม่ (ใช้ในจับรางวัลและสอยดาว) |
| `backend/Code.gs` | โค้ด Apps Script สำหรับวางใน Google Sheet |
| `js/programs.js` | รายการโปรแกรมที่แสดงในหน้า Hub |

## Backend: Google Sheets

ข้อมูล Session และผู้ลงทะเบียนเก็บใน Google Sheet ผ่าน Apps Script ([backend/Code.gs](backend/Code.gs))
ถ้ายังไม่ใส่ URL ใน `js/config.js` เว็บจะทำงานในโหมดทดสอบ (localStorage เครื่องเดียว)

### ขั้นตอนตั้งค่า (ทำครั้งเดียว)

1. **สร้าง Google Sheet** — เปิด https://sheets.new ตั้งชื่อ เช่น `รับพร888 - ลงทะเบียน`
2. **เปิด Apps Script** — เมนู ส่วนขยาย (Extensions) → Apps Script
3. **วางโค้ด** — ลบโค้ดเดิมใน `Code.gs` แล้ววางเนื้อหาไฟล์ `backend/Code.gs` ทั้งหมด → กด 💾 บันทึก
4. **รัน setup** — เลือกฟังก์ชัน `setup` ในแถบด้านบน → Run
   - ครั้งแรกจะขอสิทธิ์: Review permissions → เลือกบัญชี → Advanced → Go to … (unsafe) → Allow
     (ขึ้น "unsafe" เพราะเป็นสคริปต์ของเราเองที่ยังไม่ผ่านการรับรองจาก Google)
   - ดู **ADMIN_KEY** ใน Execution log (จดไว้ ใช้ในหน้า session.html)
   - ใน Sheet จะมีแท็บ `Sessions`, `Registrations`, `Prizes`, `Winners`, `Plays` และ `GameConfig` เพิ่มขึ้นมา
     (ถ้าเคย setup ด้วยเวอร์ชันก่อน แท็บที่ยังไม่มีจะถูกสร้างให้อัตโนมัติตอนใช้งานครั้งแรก)
5. **Deploy เป็น Web app** — ปุ่ม Deploy → New deployment → ⚙ เลือก **Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
   - กด Deploy → คัดลอก **Web app URL** (ลงท้ายด้วย `/exec`)
6. **ทดสอบ URL** — เปิด URL ในเบราว์เซอร์ ต้องเห็น `{"ok":true,"service":"rp888",...}`
7. **ใส่ URL ในเว็บ** — แก้ `js/config.js` → `SHEETS_API_URL: 'https://script.google.com/macros/s/…/exec'`
8. **อัปโหลดเว็บขึ้นโฮสต์ https** — เช่น GitHub Pages, Netlify, Cloudflare Pages หรือเซิร์ฟเวอร์บริษัท
   (มือถือต้องเปิด register.html ได้จากอินเทอร์เน็ต)
9. **เปิด session.html** → ใส่ ADMIN_KEY ในการ์ด "การเชื่อมต่อข้อมูล" → สร้าง Session → ให้ผู้เข้าร่วมสแกน QR

### ข้อควรรู้

- **แก้ Code.gs ทีหลัง** ต้อง Deploy → Manage deployments → ✏ Edit → Version: **New version** → Deploy
  ไม่อย่างนั้น URL เดิมยังรันโค้ดเก่า (URL ไม่เปลี่ยน)
- **บัญชี Google Workspace ขององค์กร** อาจไม่มีตัวเลือก "Anyone" (มีแค่ "Anyone within องค์กร")
  ถ้าเป็นแบบนั้น คนนอกที่ไม่ได้ล็อกอินบัญชีองค์กรจะลงทะเบียนไม่ได้ — ให้ใช้บัญชี Gmail ส่วนตัวสร้าง Sheet/Script แทน
  หรือขอผู้ดูแลระบบเปิดสิทธิ์
- **สิทธิ์:** ลงทะเบียนและดูชื่อ Session ได้โดยไม่ต้องมีรหัส ส่วนสร้าง/แก้ Session ดูรายชื่อ ลบ ล้าง ต้องใช้ ADMIN_KEY
  รหัสเก็บใน localStorage ของเบราว์เซอร์ผู้จัด — ใช้บนเครื่องผู้จัดเท่านั้น
  เปลี่ยนรหัสได้ที่ Apps Script → Project Settings → Script properties → `ADMIN_KEY`
- **ความเร็ว:** Apps Script ตอบกลับประมาณ 1–3 วินาที หน้าผู้จัดดึงรายชื่อใหม่ทุก 5 วินาที (`POLL_MS` ใน config.js)
  รองรับงานหลักร้อยคนได้สบาย ถ้าลงทะเบียนพร้อมกันหลายพันคนควรพิจารณา backend อื่น
- **สอยดาวผูกกับ Session ด้วย:** ทุกดาวที่สอยบันทึกลงแท็บ `Plays` (เกม `soidao`) และการตั้งกระดานลง `GameConfig`
  เริ่ม Session ใหม่ = ล้างรางวัลและกระดาน (คงจำนวนดาวไว้) · สลับกลับ Session เก่า = โหลดกระดานเดิมกลับมาครบ
- **ผลจับรางวัลผูกกับ Session:** หน้าจับรางวัลบันทึกรางวัลและผู้โชคดีลงแท็บ `Prizes` / `Winners` ทุกครั้งที่หมุน
  เมื่อเริ่ม Session ใหม่ หน้าจับรางวัลจะบันทึกผลของ Session เดิมให้เสร็จก่อน แล้วล้างรายชื่อ รางวัล และผล
  (ถ้าบันทึกไม่สำเร็จ เช่น เน็ตหลุด จะยังไม่ล้าง และลองใหม่เอง) ดูผลย้อนหลังได้ที่ history.html → "ผลรางวัล"
  สลับกลับไป Session เก่า หน้าจับรางวัลจะโหลดรางวัลและผลของ Session นั้นกลับมา (รายชื่อกด "นำรายชื่อจากการลงทะเบียน" ใหม่)
- ข้อมูลใน Sheet แก้ด้วยมือได้ (เช่น ลบแถวผู้ลงทะเบียน) แต่อย่าเปลี่ยนชื่อแท็บหรือลำดับคอลัมน์

### เปลี่ยนไปใช้ backend อื่น

แก้เฉพาะ `js/store.js` โดยคงชื่อฟังก์ชันเดิม: `getActiveSession`, `getSession`, `createSession`, `updateSession`,
`listSessions`, `setActive`, `deleteSession`, `listRegistrations`, `register`, `removeRegistration`, `clearRegistrations`,
`saveRaffle`, `getRaffle`, `saveGame`, `getGame`, `subscribe`

## เพิ่มโปรแกรมใหม่

1. สร้างหน้าใหม่ เช่น `program4.html` (คัดลอก `<head>` และ `<header>` จาก raffle.html)
2. เพิ่ม/แก้รายการใน `js/programs.js` ให้ `href: 'program2.html', ready: true`
3. ถ้าต้องใช้รายชื่อผู้ลงทะเบียน: `const s = await Store.getActiveSession(); const regs = await Store.listRegistrations(s.id);`

## localStorage keys

| key | ใช้โดย |
|---|---|
| `rp-ui` | ธีมสี / โหมดมืด / ที่อยู่หน้าลงทะเบียน / Admin key |
| `rp-store-v1` | Session และผู้ลงทะเบียน (โหมดทดสอบ) |
| `slot-raffle-v1` | รายชื่อ รางวัล ผลการจับ เสียง และ Session ที่ผลชุดนี้เป็นของ (หน้าจับรางวัล) |
| `rp-wheel-v1` | รายการบนวงล้อ ประวัติการสุ่ม และเสียง (หน้าวงล้อสุ่ม — เก็บในเครื่องนี้เท่านั้น) |
| `rp-soidao-v1` | จำนวนดาว รางวัล ดาวที่สอยแล้ว เสียง และ Session ที่กระดานนี้เป็นของ (หน้าสอยดาว) |
| `rp-me-<sessionId>` | จำว่าเครื่องนี้ลงทะเบียนแล้ว (หน้า register) |
