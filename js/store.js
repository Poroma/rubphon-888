/* =====================================================================
   Data layer — Sessions & registrations.

   2 โหมด (เลือกอัตโนมัติจาก js/config.js):
   - 'sheets' : SHEETS_API_URL มีค่า → อ่าน/เขียน Google Sheet ผ่าน Apps Script (backend/Code.gs)
   - 'local'  : SHEETS_API_URL ว่าง  → localStorage ของเบราว์เซอร์เครื่องนี้ (ใช้ทดสอบ)

   ทุกฟังก์ชันคืน Promise และ throw Error (ข้อความภาษาไทย) เมื่อผิดพลาด
   คำสั่งฝั่งผู้จัดต้องมี Admin key (เก็บใน localStorage 'rp-ui'.adminKey — ตั้งที่หน้า session.html)

   Data shapes:
     Session      { id, title, date: 'YYYY-MM-DD', open: boolean, createdAt: ms }
                  listSessions() adds { count, winners, active }
     Registration { id, sessionId, name, code, time: ms }
     Raffle       { prizes: [{ id, name, qty }], winners: [{ name, prize, prizeId, time }] }  (ผลจับรางวัลของแต่ละ Session)
     Game         { config: any, plays: [{ ref, player, result, prize: boolean, time }] }      (เกมอื่นๆ เช่น 'soidao')
                  listSessions() adds games: { soidao: { plays, prizes } }
   ===================================================================== */
window.Store = (() => {
  const CFG = window.RP_CONFIG || {};
  const API = String(CFG.SHEETS_API_URL || '').trim();
  const POLL_MS = Math.max(2000, Number(CFG.POLL_MS) || 5000);

  const listeners = new Set();
  const notify = () => listeners.forEach(fn => { try { fn(); } catch (e) {} });

  /* ------------------------------------------------------------------
     Google Sheets (Apps Script Web App)
     POST with text/plain avoids the CORS preflight that Apps Script cannot answer.
     ------------------------------------------------------------------ */
  const adminKey = () => {
    try { return JSON.parse(localStorage.getItem('rp-ui') || '{}').adminKey || ''; } catch (e) { return ''; }
  };
  const call = async (action, params = {}) => {
    let res;
    try {
      res = await fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(Object.assign({ action, key: adminKey() }, params))
      });
    } catch (e) {
      throw new Error('เชื่อมต่อ Google Sheets ไม่ได้ — ตรวจสอบอินเทอร์เน็ต หรือ URL ใน js/config.js');
    }
    const j = await res.json().catch(() => null);
    if (!j) throw new Error('Google Sheets ตอบกลับไม่ถูกต้อง — ตรวจสอบว่า Deploy เป็น Web app และให้สิทธิ์ "Anyone"');
    if (!j.ok) throw new Error(j.error || 'เกิดข้อผิดพลาด');
    return j.data;
  };
  const write = async (action, params) => { const r = await call(action, params); notify(); return r; };

  const sheets = {
    getActiveSession: () => call('getActiveSession'),
    getSession: id => call('getSession', { id: String(id || '').toUpperCase() }),
    listSessions: () => call('listSessions'),
    createSession: ({ title, date }) => write('createSession', { title, date }),
    updateSession: (id, patch) => write('updateSession', { id, patch }),
    setActive: id => write('setActive', { id }),
    listRegistrations: id => call('listRegistrations', { id }),
    register: (id, { name, code }) => write('register', { id, name, code }),
    removeRegistration: (id, regId) => write('removeRegistration', { id, regId }),
    clearRegistrations: id => write('clearRegistrations', { id }),
    deleteSession: id => write('deleteSession', { id }),
    // no notify(): the raffle page saves after every draw and also listens for changes
    saveRaffle: (id, { prizes, winners }) => call('saveRaffle', { id, prizes, winners }),
    getRaffle: id => call('getRaffle', { id }),
    saveGame: (id, game, { config, plays }) => call('saveGame', { id, game, config, plays }),
    getGame: (id, game) => call('getGame', { id, game })
  };

  /* ------------------------------------------------------------------
     Local test mode (localStorage, this browser only)
     ------------------------------------------------------------------ */
  const KEY = 'rp-store-v1';
  const read = () => {
    try { return JSON.parse(localStorage.getItem(KEY) || 'null') || { activeId: null, sessions: {}, regs: {} }; }
    catch (e) { return { activeId: null, sessions: {}, regs: {} }; }
  };
  const save = db => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} notify(); };
  const uid = (n = 6) => {
    const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I to avoid confusion
    const a = new Uint32Array(n);
    crypto.getRandomValues(a);
    return [...a].map(x => abc[x % abc.length]).join('');
  };
  const norm = s => String(s).trim().replace(/\s+/g, ' ').toLowerCase();

  const local = {
    async getActiveSession() { const db = read(); return db.activeId ? db.sessions[db.activeId] || null : null; },
    async getSession(id) { return read().sessions[String(id || '').toUpperCase()] || null; },
    async listSessions() {
      const db = read();
      return Object.values(db.sessions)
        .map(s => ({
          ...s,
          count: (db.regs[s.id] || []).length,
          winners: ((db.raffle || {})[s.id]?.winners || []).length,
          games: Object.fromEntries(Object.entries((db.games || {})[s.id] || {}).map(([g, v]) =>
            [g, { plays: v.plays.length, prizes: v.plays.filter(p => p.prize).length }])),
          active: s.id === db.activeId
        }))
        .sort((a, b) => b.createdAt - a.createdAt);
    },
    async deleteSession(id) {
      const db = read();
      if (!db.sessions[id]) throw new Error('ไม่พบ Session');
      delete db.sessions[id];
      delete db.regs[id];
      if (db.raffle) delete db.raffle[id];
      if (db.games) delete db.games[id];
      if (db.activeId === id) db.activeId = null;
      save(db);
    },
    async createSession({ title, date }) {
      const db = read();
      const s = { id: uid(), title: String(title).trim() || 'Session', date, open: true, createdAt: Date.now() };
      db.sessions[s.id] = s; db.regs[s.id] = []; db.activeId = s.id;
      save(db);
      return s;
    },
    async updateSession(id, patch) {
      const db = read();
      if (!db.sessions[id]) throw new Error('ไม่พบ Session');
      Object.assign(db.sessions[id], patch, { id });
      save(db);
      return db.sessions[id];
    },
    async setActive(id) { const db = read(); db.activeId = id; save(db); },
    async listRegistrations(sessionId) { return (read().regs[sessionId] || []).slice(); },
    async register(sessionId, { name, code }) {
      const db = read();
      const sid = String(sessionId || '').toUpperCase();
      const s = db.sessions[sid];
      if (!s) throw new Error('ไม่พบ Session นี้ (โหมดทดสอบ: ต้องเปิดบนเครื่องเดียวกับผู้จัด)');
      if (!s.open) throw new Error('Session นี้ปิดรับลงทะเบียนแล้ว');
      const list = db.regs[sid] || (db.regs[sid] = []);
      const clean = String(name).trim().replace(/\s+/g, ' ');
      if (!clean) throw new Error('กรุณากรอกชื่อ');
      if (list.some(r => norm(r.name) === norm(clean))) throw new Error('ชื่อนี้ลงทะเบียนไว้แล้ว');
      const reg = { id: uid(8), sessionId: sid, name: clean, code: String(code || '').trim(), time: Date.now() };
      list.push(reg);
      save(db);
      return { ...reg, no: list.length };
    },
    async removeRegistration(sessionId, regId) {
      const db = read();
      db.regs[sessionId] = (db.regs[sessionId] || []).filter(r => r.id !== regId);
      save(db);
    },
    async clearRegistrations(sessionId) { const db = read(); db.regs[sessionId] = []; save(db); },
    async saveRaffle(sessionId, { prizes, winners }) {
      const db = read();
      if (!db.sessions[sessionId]) throw new Error('ไม่พบ Session');
      (db.raffle || (db.raffle = {}))[sessionId] = {
        prizes: (prizes || []).map(({ id, name, qty }) => ({ id, name, qty })),
        winners: (winners || []).map(({ name, prize, prizeId, time }) => ({ name, prize, prizeId, time }))
      };
      save(db);
    },
    async getRaffle(sessionId) {
      const r = (read().raffle || {})[sessionId];
      return r ? JSON.parse(JSON.stringify(r)) : { prizes: [], winners: [] };
    },
    async saveGame(sessionId, game, { config, plays }) {
      const db = read();
      if (!db.sessions[sessionId]) throw new Error('ไม่พบ Session');
      const games = (db.games || (db.games = {}));
      (games[sessionId] || (games[sessionId] = {}))[game] = {
        config: config == null ? null : JSON.parse(JSON.stringify(config)),
        plays: (plays || []).map(({ ref, player, result, prize, time }) => ({ ref: String(ref), player: player || '', result, prize: !!prize, time }))
      };
      save(db);
    },
    async getGame(sessionId, game) {
      const g = ((read().games || {})[sessionId] || {})[game];
      return g ? JSON.parse(JSON.stringify(g)) : { config: null, plays: [] };
    }
  };
  addEventListener('storage', e => { if (e.key === KEY) notify(); });

  /* ------------------------------------------------------------------
     subscribe(fn): called when data may have changed.
     Sheets mode polls every POLL_MS while the tab is visible.
     ------------------------------------------------------------------ */
  let timer = 0;
  const subscribe = fn => {
    listeners.add(fn);
    if (API && !timer) timer = setInterval(() => { if (document.visibilityState === 'visible') notify(); }, POLL_MS);
    return () => {
      listeners.delete(fn);
      if (!listeners.size && timer) { clearInterval(timer); timer = 0; }
    };
  };

  return Object.assign({}, API ? sheets : local, {
    mode: API ? 'sheets' : 'local',
    subscribe,
    hasAdminKey: () => !API || !!adminKey()
  });
})();
