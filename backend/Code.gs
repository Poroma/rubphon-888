/**
 * รับพร@888 — Google Sheets backend (Apps Script Web App)
 *
 * ติดตั้ง (ดูขั้นตอนเต็มใน README.md):
 *   1. เปิด Google Sheet → ส่วนขยาย (Extensions) → Apps Script → วางไฟล์นี้แทนโค้ดเดิม → บันทึก
 *   2. เลือกฟังก์ชัน setup → Run → อนุญาตสิทธิ์ → ดู ADMIN_KEY ใน Execution log
 *   3. Deploy → New deployment → Web app → Execute as: Me, Who has access: Anyone → คัดลอก URL (/exec)
 *   4. วาง URL ใน js/config.js
 *   * แก้โค้ดนี้ทีหลัง ต้อง Deploy → Manage deployments → Edit → Version: New version ทุกครั้ง
 *
 * API: POST (Content-Type: text/plain) body = JSON { action, key?, ...params }
 *      ตอบกลับ { ok: true, data } หรือ { ok: false, error }
 *   public : getActiveSession, getSession{id}, register{id,name,code}
 *   admin  : listSessions, listRegistrations{id}, createSession{title,date},
 *            updateSession{id,patch}, setActive{id}, removeRegistration{id,regId}, clearRegistrations{id},
 *            deleteSession{id}, saveRaffle{id,prizes,winners}, getRaffle{id},
 *            saveGame{id,game,config,plays}, getGame{id,game}   (game: 'soidao')
 */

const SHEET_SESSIONS = 'Sessions';
const SHEET_REGS = 'Registrations';
const HEAD_S = ['id', 'title', 'date', 'open', 'createdAt'];
const SHEET_PRIZES = 'Prizes';
const SHEET_WINS = 'Winners';
const SHEET_PLAYS = 'Plays';         // one row per play of a mini game (e.g. one plucked star)
const SHEET_GCFG = 'GameConfig';     // board setup of a mini game per session (JSON)
const GAMES = ['soidao'];
const HEAD_R = ['id', 'sessionId', 'name', 'code', 'time'];
const HEAD_P = ['sessionId', 'prizeId', 'name', 'qty'];
const HEAD_W = ['sessionId', 'no', 'name', 'prize', 'prizeId', 'time'];
const HEAD_PL = ['sessionId', 'game', 'no', 'ref', 'player', 'result', 'prize', 'time'];
const HEAD_GC = ['sessionId', 'game', 'config'];
const ADMIN_ACTIONS = ['listSessions', 'listRegistrations', 'createSession', 'updateSession', 'setActive', 'removeRegistration', 'clearRegistrations', 'deleteSession', 'saveRaffle', 'getRaffle', 'saveGame', 'getGame'];

/* ---------- One-time setup (run from the editor) ---------- */
function setup() {
  ensureSheets_();
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('ADMIN_KEY')) {
    props.setProperty('ADMIN_KEY', Utilities.getUuid().replace(/-/g, '').slice(0, 10).toUpperCase());
  }
  Logger.log('ADMIN_KEY = ' + props.getProperty('ADMIN_KEY'));
  Logger.log('เปลี่ยนรหัสได้ที่ Project Settings → Script properties → ADMIN_KEY');
}

/* ---------- HTTP entry points ---------- */
function doGet() {
  // Health check: open the /exec URL in a browser to confirm the deployment works
  return json_({ ok: true, service: 'rp888', time: new Date().toISOString() });
}

function doPost(e) {
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const action = String(req.action || '');
    if (ADMIN_ACTIONS.indexOf(action) >= 0) checkKey_(req.key);
    const fn = ACTIONS[action];
    if (!fn) throw new Error('ไม่รู้จักคำสั่ง: ' + action);
    return json_({ ok: true, data: fn(req) });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

/* ---------- Actions ---------- */
const ACTIONS = {
  getActiveSession() {
    const id = PropertiesService.getScriptProperties().getProperty('ACTIVE_ID');
    return id ? findSession_(id) : null;
  },

  getSession(req) {
    return findSession_(String(req.id || '').toUpperCase());
  },

  /** All sessions, newest first, each with `count` (registrations), `winners` (raffle prizes given),
      `games` ({ soidao: { plays, prizes } }) and `active` flag. */
  listSessions() {
    const counts = {}, wins = {}, games = {};
    readRegs_().forEach(r => { counts[r.sessionId] = (counts[r.sessionId] || 0) + 1; });
    readRows_(SHEET_WINS).forEach(r => { const k = String(r[0]); wins[k] = (wins[k] || 0) + 1; });
    readRows_(SHEET_PLAYS).forEach(r => {
      const g = ((games[String(r[0])] = games[String(r[0])] || {})[String(r[1])] = games[String(r[0])][String(r[1])] || { plays: 0, prizes: 0 });
      g.plays++;
      if (r[6] === true || String(r[6]).toUpperCase() === 'TRUE') g.prizes++;
    });
    const activeId = PropertiesService.getScriptProperties().getProperty('ACTIVE_ID');
    return readSessions_()
      .map(s => Object.assign(s, { count: counts[s.id] || 0, winners: wins[s.id] || 0, games: games[s.id] || {}, active: s.id === activeId }))
      .sort((a, b) => b.createdAt - a.createdAt);
  },

  createSession(req) {
    return withLock_(() => {
      const sh = sheet_(SHEET_SESSIONS);
      const s = {
        id: uniqueId_(6, readSessions_().map(x => x.id)),
        title: clean_(req.title, 120) || 'Session',
        date: /^\d{4}-\d{2}-\d{2}$/.test(String(req.date)) ? String(req.date) : today_(),
        open: true,
        createdAt: Date.now()
      };
      sh.appendRow([s.id, safe_(s.title), s.date, true, new Date(s.createdAt)]);
      PropertiesService.getScriptProperties().setProperty('ACTIVE_ID', s.id);
      return s;
    });
  },

  updateSession(req) {
    return withLock_(() => {
      const sh = sheet_(SHEET_SESSIONS);
      const row = findRow_(sh, 0, String(req.id));
      if (!row) throw new Error('ไม่พบ Session');
      const p = req.patch || {};
      if (p.title !== undefined) sh.getRange(row, 2).setValue(safe_(clean_(p.title, 120) || 'Session'));
      if (p.date !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(String(p.date))) sh.getRange(row, 3).setValue(String(p.date));
      if (p.open !== undefined) sh.getRange(row, 4).setValue(!!p.open);
      return findSession_(String(req.id));
    });
  },

  setActive(req) {
    if (!findSession_(String(req.id))) throw new Error('ไม่พบ Session');
    PropertiesService.getScriptProperties().setProperty('ACTIVE_ID', String(req.id));
    return true;
  },

  listRegistrations(req) {
    const sid = String(req.id || '').toUpperCase();
    return readRegs_().filter(r => r.sessionId === sid).sort((a, b) => a.time - b.time);
  },

  register(req) {
    return withLock_(() => {
      const sid = String(req.id || '').toUpperCase();
      const s = findSession_(sid);
      if (!s) throw new Error('ไม่พบ Session นี้');
      if (!s.open) throw new Error('Session นี้ปิดรับลงทะเบียนแล้ว');
      const name = clean_(req.name, 80);
      if (!name) throw new Error('กรุณากรอกชื่อ');
      const code = clean_(req.code, 40);
      const list = readRegs_().filter(r => r.sessionId === sid);
      if (list.some(r => norm_(r.name) === norm_(name))) throw new Error('ชื่อนี้ลงทะเบียนไว้แล้ว');
      const reg = { id: uniqueId_(8, list.map(r => r.id)), sessionId: sid, name: name, code: code, time: Date.now() };
      sheet_(SHEET_REGS).appendRow([reg.id, sid, safe_(name), safe_(code), new Date(reg.time)]);
      reg.no = list.length + 1;
      return reg;
    });
  },

  removeRegistration(req) {
    return withLock_(() => {
      const sh = sheet_(SHEET_REGS);
      const row = findRow_(sh, 0, String(req.regId));
      if (row) sh.deleteRow(row);
      return true;
    });
  },

  /** Deletes a session row and all of its registrations. Clears ACTIVE_ID if it was active. */
  deleteSession(req) {
    return withLock_(() => {
      const sid = String(req.id || '').toUpperCase();
      const sh = sheet_(SHEET_SESSIONS);
      const row = findRow_(sh, 0, sid);
      if (!row) throw new Error('ไม่พบ Session');
      [[SHEET_REGS, 1], [SHEET_PRIZES, 0], [SHEET_WINS, 0], [SHEET_PLAYS, 0], [SHEET_GCFG, 0]]
        .forEach(([name, col]) => replaceRows_(name, r => String(r[col]) === sid, []));
      sh.deleteRow(row);
      const props = PropertiesService.getScriptProperties();
      if (props.getProperty('ACTIVE_ID') === sid) props.deleteProperty('ACTIVE_ID');
      return true;
    });
  },

  clearRegistrations(req) {
    const sid = String(req.id || '').toUpperCase();
    return withLock_(() => { replaceRows_(SHEET_REGS, r => String(r[1]) === sid, []); return true; });
  },

  /** Replaces one session's raffle record (prize list + results) — the raffle page calls this after every draw. */
  saveRaffle(req) {
    return withLock_(() => {
      const sid = String(req.id || '').toUpperCase();
      if (!findSession_(sid)) throw new Error('ไม่พบ Session');
      const prizes = (Array.isArray(req.prizes) ? req.prizes : []).slice(0, 500).map(p =>
        [sid, clean_(p.id, 40), safe_(clean_(p.name, 120)), Math.max(1, parseInt(p.qty, 10) || 1)]);
      const winners = (Array.isArray(req.winners) ? req.winners : []).slice(0, 10000).map((w, i) =>
        [sid, i + 1, safe_(clean_(w.name, 120)), safe_(clean_(w.prize, 120)), clean_(w.prizeId, 40), new Date(toMs_(w.time) || Date.now())]);
      replaceRows_(SHEET_PRIZES, r => String(r[0]) === sid, prizes);
      replaceRows_(SHEET_WINS, r => String(r[0]) === sid, winners);
      return { prizes: prizes.length, winners: winners.length };
    });
  },

  getRaffle(req) {
    const sid = String(req.id || '').toUpperCase();
    return {
      prizes: readRows_(SHEET_PRIZES).filter(r => String(r[0]) === sid)
        .map(r => ({ id: String(r[1]), name: String(r[2]), qty: Number(r[3]) || 1 })),
      winners: readRows_(SHEET_WINS).filter(r => String(r[0]) === sid)
        .map(r => ({ no: Number(r[1]) || 0, name: String(r[2]), prize: String(r[3]), prizeId: String(r[4]), time: toMs_(r[5]) }))
        .sort((a, b) => a.no - b.no)
    };
  },

  /** Replaces one session's record of a mini game: board setup (JSON) + every play. */
  saveGame(req) {
    return withLock_(() => {
      const sid = String(req.id || '').toUpperCase();
      const game = String(req.game || '');
      if (GAMES.indexOf(game) < 0) throw new Error('ไม่รู้จักเกม: ' + game);
      if (!findSession_(sid)) throw new Error('ไม่พบ Session');
      const config = JSON.stringify(req.config == null ? null : req.config);
      if (config.length > 45000) throw new Error('ข้อมูลตั้งค่าเกมใหญ่เกินไป');
      const plays = (Array.isArray(req.plays) ? req.plays : []).slice(0, 5000).map((p, i) =>
        [sid, game, i + 1, clean_(p.ref, 40), safe_(clean_(p.player, 120)), safe_(clean_(p.result, 120)), !!p.prize, new Date(toMs_(p.time) || Date.now())]);
      const mine = r => String(r[0]) === sid && String(r[1]) === game;
      replaceRows_(SHEET_PLAYS, mine, plays);
      replaceRows_(SHEET_GCFG, mine, [[sid, game, config]]);
      return { plays: plays.length };
    });
  },

  getGame(req) {
    const sid = String(req.id || '').toUpperCase();
    const game = String(req.game || '');
    const mine = r => String(r[0]) === sid && String(r[1]) === game;
    const cfg = readRows_(SHEET_GCFG).filter(mine)[0];
    let config = null;
    try { config = cfg ? JSON.parse(String(cfg[2])) : null; } catch (e) {}
    return {
      config: config,
      plays: readRows_(SHEET_PLAYS).filter(mine)
        .map(r => ({ no: Number(r[2]) || 0, ref: String(r[3]), player: String(r[4]), result: String(r[5]),
                     prize: r[6] === true || String(r[6]).toUpperCase() === 'TRUE', time: toMs_(r[7]) }))
        .sort((a, b) => a.no - b.no)
    };
  }
};

/** Replaces all rows matching `match(row)` with `rows` (caller holds the lock). */
function replaceRows_(name, match, rows) {
  const sh = sheet_(name);
  const values = sh.getDataRange().getValues();
  const head = values.shift();
  const keep = values.filter(r => r[0] !== '' && !match(r)).concat(rows);
  sh.getRange(2, 1, Math.max(values.length, 1), head.length).clearContent();
  if (keep.length) sh.getRange(2, 1, keep.length, head.length).setValues(keep);
}

/* ---------- Sheet helpers ---------- */
function ensureSheets_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  [
    [SHEET_SESSIONS, HEAD_S, ['A:A', 'B:B', 'C:C']],
    [SHEET_REGS, HEAD_R, ['A:A', 'B:B', 'C:C', 'D:D']],
    [SHEET_PRIZES, HEAD_P, ['A:A', 'B:B', 'C:C']],
    [SHEET_WINS, HEAD_W, ['A:A', 'C:C', 'D:D', 'E:E']],
    [SHEET_PLAYS, HEAD_PL, ['A:A', 'B:B', 'D:D', 'E:E', 'F:F']],
    [SHEET_GCFG, HEAD_GC, ['A:A', 'B:B', 'C:C']]
  ].forEach(([name, head, textCols]) => {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    if (sh.getLastRow() === 0) sh.appendRow(head);
    sh.getRange(1, 1, 1, head.length).setFontWeight('bold');
    sh.setFrozenRows(1);
    // Plain text so dates stay "YYYY-MM-DD" and phone numbers keep their leading 0
    textCols.forEach(a1 => sh.getRange(a1).setNumberFormat('@'));
  });
}

function sheet_(name) {
  let sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  // Missing sheets (e.g. Prizes/Winners added in a later version) are created on first use
  if (!sh) { ensureSheets_(); sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name); }
  return sh;
}

function readSessions_() {
  const v = sheet_(SHEET_SESSIONS).getDataRange().getValues();
  v.shift();
  return v.filter(r => r[0] !== '').map(r => ({
    id: String(r[0]),
    title: String(r[1]),
    date: r[2] instanceof Date ? Utilities.formatDate(r[2], Session.getScriptTimeZone(), 'yyyy-MM-dd') : String(r[2]),
    open: r[3] === true || String(r[3]).toUpperCase() === 'TRUE',
    createdAt: toMs_(r[4])
  }));
}

function readRows_(name) {
  const v = sheet_(name).getDataRange().getValues();
  v.shift();
  return v.filter(r => r[0] !== '');
}

function readRegs_() {
  const v = sheet_(SHEET_REGS).getDataRange().getValues();
  v.shift();
  return v.filter(r => r[0] !== '').map(r => ({
    id: String(r[0]), sessionId: String(r[1]), name: String(r[2]), code: String(r[3]), time: toMs_(r[4])
  }));
}

function findSession_(id) {
  return readSessions_().filter(s => s.id === id)[0] || null;
}

function findRow_(sh, colIndex, value) {
  const v = sh.getDataRange().getValues();
  for (let i = 1; i < v.length; i++) if (String(v[i][colIndex]) === value) return i + 1;
  return 0;
}

/* ---------- Utils ---------- */
function checkKey_(key) {
  const real = PropertiesService.getScriptProperties().getProperty('ADMIN_KEY');
  if (!real) throw new Error('ยังไม่ได้ตั้ง ADMIN_KEY — รันฟังก์ชัน setup ใน Apps Script ก่อน');
  if (String(key || '') !== real) throw new Error('รหัสผู้จัด (Admin key) ไม่ถูกต้อง');
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('ระบบกำลังยุ่ง กรุณาลองใหม่อีกครั้ง');
  try { return fn(); } finally { lock.releaseLock(); }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function uniqueId_(n, taken) {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let id;
  do { id = ''; for (let i = 0; i < n; i++) id += abc.charAt(Math.floor(Math.random() * abc.length)); }
  while (taken.indexOf(id) >= 0);
  return id;
}

function clean_(s, max) { return String(s == null ? '' : s).trim().replace(/\s+/g, ' ').slice(0, max); }
function norm_(s) { return clean_(s, 200).toLowerCase(); }
// Stop text that starts with = + - @ from being run as a spreadsheet formula
function safe_(s) { return /^[=+\-@]/.test(s) ? "'" + s : s; }
function toMs_(v) { return v instanceof Date ? v.getTime() : Number(v) || 0; }
function today_() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd'); }
