/* =====================================================================
   Site config — แก้ไฟล์นี้หลัง Deploy Apps Script (ดู README.md)
   ===================================================================== */
window.RP_CONFIG = {
  // Web app URL จาก Apps Script (ลงท้ายด้วย /exec)
  // เว้นว่าง = โหมดทดสอบ เก็บข้อมูลในเบราว์เซอร์เครื่องนี้ (localStorage)
  SHEETS_API_URL: 'https://script.google.com/macros/s/AKfycby7sYpYFUEw27LyTdhRScRlnlgpQ1b8_dQTyt9pmgy3TCMIWpiY3VEZpfwt2kp9jN_9/exec',

  // หน้าผู้จัด / หน้าจับรางวัล ดึงข้อมูลใหม่ทุกกี่มิลลิวินาที (เฉพาะโหมด Google Sheets)
  POLL_MS: 5000
};
