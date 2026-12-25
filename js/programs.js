/* =====================================================================
   Program registry — the hub (index.html) renders one card per entry.
   To add a program: create its page (e.g. program2.html, copy raffle.html's
   <head> + header), then add/enable an entry here.

   Fields: id, title, desc, href, icon (Lucide name), ready (false = "เร็วๆ นี้")
   ===================================================================== */
window.PROGRAMS = [
  {
    id: 'raffle',
    title: 'จับรางวัล',
    desc: 'หมุนสล็อตสุ่มผู้โชคดีทีละรางวัล มีเสียง โหมดเต็มจอ และนำรายชื่อจากการลงทะเบียนได้',
    href: 'raffle.html',
    icon: 'ticket',
    ready: true
  },
  {
    id: 'wheel',
    title: 'วงล้อสุ่ม',
    desc: 'หมุนวงล้อสุ่มรายชื่อหรือตัวเลือก ใส่ซ้ำเพื่อเพิ่มโอกาส เอาผลออกจากวงล้อได้ มีเสียงและโหมดเต็มจอ',
    href: 'wheel.html',
    icon: 'ferris-wheel',
    ready: true
  },
  {
    id: 'soidao',
    title: 'สอยดาว',
    desc: 'กระดานดาวมีหมายเลข เลือกดาวแล้วลุ้นว่าได้รางวัลอะไร ตั้งจำนวนดาวและรางวัลเองได้ มีดาวเปล่า เสียง และโหมดเต็มจอ',
    href: 'soidao.html',
    icon: 'star',
    ready: true
  }
];
