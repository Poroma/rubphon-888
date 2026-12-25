/* =====================================================================
   SessionSync — ผูกผลของโปรแกรม (จับรางวัล, สอยดาว, …) เข้ากับ Session ที่ใช้งานอยู่

   - ทุกครั้งที่ผลเปลี่ยน เรียก sync.changed() → บันทึกลงประวัติของ Session (ผ่าน opts.push)
   - เมื่อ Session ที่ใช้งานเปลี่ยน: บันทึกผลของ Session เดิมให้เสร็จก่อน แล้วเรียก opts.reset()
     ด้วยข้อมูลที่เคยบันทึกไว้ของ Session ใหม่ (ว่าง = เริ่มใหม่, มีข้อมูล = สลับกลับไป Session เก่า)
   - ถ้าบันทึกไม่สำเร็จ (เน็ตหลุด / ไม่มีรหัสผู้จัด) จะยังไม่ล้าง และลองใหม่ทุกครั้งที่ Store แจ้ง

   ต้องโหลดหลัง js/ui.js และ js/store.js

   const sync = SessionSync({
     state: () => state,                 // object ที่มี sessionId / unsynced / orphan (เก็บอยู่ใน state ของหน้า)
     save,                               // บันทึก state ลง localStorage
     payload: () => ({...}),             // ข้อมูลที่จะส่งไปเก็บ (ต้อง JSON ได้)
     push: (sid, payload) => Promise,    // เช่น Store.saveRaffle
     pull: sid => Promise<payload>,      // เช่น Store.getRaffle
     hasData: () => boolean,             // มีข้อมูลในหน้าหรือยัง (ใช้ตอนผูก Session ครั้งแรก)
     reset: (saved, session) => number,  // ล้าง/โหลดข้อมูลของ Session ใหม่ → คืนจำนวนผลที่โหลดกลับมา
     isBusy: () => boolean,              // กำลังหมุน/สอยอยู่ → รอก่อน
     hintEl: element,                    // บรรทัดสถานะ (ไม่บังคับ)
     what: 'ผลจับรางวัล'                  // คำเรียกผลในข้อความ
   });
   ===================================================================== */
window.SessionSync = opts => {
  const st = opts.state;
  const what = opts.what || 'ผล';
  let session = null;      // active Session ล่าสุดที่รู้
  let syncing = null;      // Promise ของการบันทึกที่กำลังทำ
  let syncErr = '';
  let following = false;
  let warnedFor = '';      // แจ้งเตือน "ยังไม่เริ่ม Session ใหม่" ครั้งเดียวต่อ Session

  const show = () => {
    const el = opts.hintEl;
    if (!el) return;
    const s = st();
    if (!s.sessionId) { el.textContent = `ยังไม่มี Session — ${what}จะยังไม่ถูกเก็บในประวัติ สร้าง Session ได้ที่หน้า "ลงทะเบียน Session"`; return; }
    const name = session && session.id === s.sessionId ? `“${session.title}”` : s.sessionId;
    if (!Store.hasAdminKey()) el.textContent = `${what}ยังไม่ถูกบันทึกลงประวัติ — ใส่รหัสผู้จัดที่หน้า "ลงทะเบียน Session" ก่อน`;
    else if (s.orphan) el.textContent = `Session ของ${what}ชุดนี้ถูกลบไปแล้ว — จะไม่ถูกเก็บในประวัติ (คัดลอกผลไว้ได้)`;
    else if (syncErr) el.textContent = `บันทึก${what}ลงประวัติไม่สำเร็จ (${syncErr}) — จะลองใหม่อัตโนมัติ`;
    else if (s.unsynced) el.textContent = `กำลังบันทึก${what}ลงประวัติของ Session ${name}…`;
    else el.textContent = `${what}บันทึกในประวัติของ Session ${name} แล้ว`;
  };

  // Push the current results to history. Resolves true when everything is saved.
  const flush = () => {
    if (syncing) return syncing.then(() => st().unsynced ? flush() : true);
    const s = st();
    if (!s.unsynced || !s.sessionId) return Promise.resolve(true);
    if (!Store.hasAdminKey()) { show(); return Promise.resolve(false); }
    const sid = s.sessionId;
    const data = opts.payload();
    const snap = JSON.stringify(data);
    syncing = Promise.resolve().then(() => opts.push(sid, data)).then(() => {
      syncErr = '';
      // unchanged while saving → clean; otherwise stay dirty for the next flush
      if (st().sessionId === sid && JSON.stringify(opts.payload()) === snap) { st().unsynced = false; opts.save(); }
      return true;
    }, e => {
      // Session ถูกลบไปแล้ว → ไม่มีที่ให้เก็บ เลิกพยายามบันทึก
      if (/ไม่พบ Session/.test(e.message) && st().sessionId === sid) {
        Object.assign(st(), { unsynced: false, orphan: true });
        opts.save(); syncErr = '';
        return true;
      }
      syncErr = e.message;
      return false;
    }).finally(() => { syncing = null; show(); });
    show();
    return syncing;
  };

  const changed = () => { st().unsynced = true; opts.save(); flush(); };

  const follow = async () => {
    if (following || opts.isBusy()) return;
    following = true;
    try {
      let s;
      try { s = await Store.getActiveSession(); } catch (e) { return; }
      session = s;
      const cur = st();
      if (!s || s.id === cur.sessionId) return;

      if (!cur.sessionId && opts.hasData()) {
        // ข้อมูลที่ทำไว้ก่อนมีระบบประวัติ → ถือเป็นของ Session ปัจจุบัน ไม่ล้าง
        cur.sessionId = s.id;
        changed();
        return;
      }

      // 1) บันทึกผลของ Session เดิมให้ครบก่อน ถ้าไม่สำเร็จจะยังไม่ล้าง (ลองใหม่รอบถัดไป)
      if (cur.sessionId && !(await flush())) {
        if (warnedFor !== s.id) {
          warnedFor = s.id;
          UI.toast(Store.hasAdminKey()
            ? `ยังไม่เริ่ม Session ใหม่บนหน้านี้ เพราะบันทึก${what}ของ Session เดิมไม่สำเร็จ — จะลองใหม่อัตโนมัติ`
            : `ยังไม่เริ่ม Session ใหม่บนหน้านี้ — ใส่รหัสผู้จัดก่อน เพื่อบันทึก${what}ของ Session เดิม`, true);
        }
        return;
      }
      if (opts.isBusy()) return;

      // 2) ล้างข้อมูล แล้วโหลดข้อมูลเดิมของ Session นี้ (ถ้าเคยเล่นไว้)
      let saved = null;
      if (Store.hasAdminKey()) { try { saved = await opts.pull(s.id); } catch (e) {} }
      const had = st().sessionId;
      Object.assign(st(), { sessionId: s.id, unsynced: false, orphan: false });
      const restored = opts.reset(saved, s) || 0;
      opts.save();
      if (had) UI.toast(restored
        ? `สลับเป็น “${s.title}” — โหลด${what}เดิม ${restored} รายการ`
        : `เริ่ม Session “${s.title}” — ล้างข้อมูลแล้ว ${what}ของ Session ก่อนหน้าดูได้ที่หน้าย้อนหลัง`);
    } finally {
      following = false;
      show();
    }
  };

  const tick = () => follow().then(flush);
  return { changed, flush, follow, tick, show };
};
