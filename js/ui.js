/* =====================================================================
   Shared UI shell — loaded by every page (after Lucide, before the page script).
   Provides: UI.$, UI.esc, UI.icons, UI.toast, UI.ask, UI.prefs,
             theme (light/dark) + color palette menu in the header.

   Page requirements:
   - <div data-shell-tools></div> in the header: palette menu + dark-mode button go there.
   - Optional <link rel="icon">: the favicon follows the active palette.
   ===================================================================== */
window.UI = (() => {
  const PREFS_KEY = 'rp-ui';
  const LEGACY_KEY = 'slot-raffle-v1'; // raffle used to keep theme/palette in its own state

  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icons = () => window.lucide?.createIcons({ attrs: { 'stroke-width': 1.75 } });

  /* ----- Preferences (per browser) ----- */
  const prefs = {
    get() {
      try {
        const p = JSON.parse(localStorage.getItem(PREFS_KEY) || 'null');
        if (p) return p;
        const old = JSON.parse(localStorage.getItem(LEGACY_KEY) || 'null') || {};
        return { theme: old.theme || null, palette: old.palette || 'violet' };
      } catch (e) { return { theme: null, palette: 'violet' }; }
    },
    set(patch) {
      const next = Object.assign(prefs.get(), patch);
      try { localStorage.setItem(PREFS_KEY, JSON.stringify(next)); } catch (e) {}
      return next;
    }
  };

  /* ----- Palettes (CSS lives in css/theme.css) ----- */
  const PALETTES = [
    { id: 'violet', name: 'ม่วง (Violet Modern)', sw: ['#7c3aed', '#ec4899', '#f3f0fd'], logoBg: { light: '#32175f', dark: '#1f0f3b' } },
    { id: 'blue', name: 'น้ำเงิน (Blue)', sw: ['#2563eb', '#f59e0b', '#f1f5f9'], logoBg: { light: '#1e3a8a', dark: '#0f1d3a' } },
    { id: 'emerald', name: 'เขียวมรกต (Emerald)', sw: ['#047857', '#f59e0b', '#ecf5f0'], logoBg: { light: '#064e3b', dark: '#062018' } },
    { id: 'rose', name: 'ชมพูกุหลาบ (Rose)', sw: ['#e11d48', '#7c3aed', '#fdf0f2'], logoBg: { light: '#881337', dark: '#2a0f17' } },
    { id: 'gold', name: 'ทองมงคล (Lucky Gold)', sw: ['#b45309', '#dc2626', '#fdf6e7'], logoBg: { light: '#78350f', dark: '#2a1c06' } },
    { id: 'graphite', name: 'ดำกราไฟต์ (Graphite)', sw: ['#27272a', '#d97706', '#f4f4f5'], logoBg: { light: '#18181b', dark: '#27272a' } }
  ];
  const crownPath = 'M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z';
  const setFavicon = bg => {
    const link = document.querySelector('link[rel="icon"]');
    if (!link) return;
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='8' fill='${bg}'/><g transform='translate(4 3.5)' fill='#f59e0b' stroke='#fcd34d' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'><path d='${crownPath}'/><path d='M5 21h14' fill='none'/></g></svg>`;
    link.href = 'data:image/svg+xml,' + encodeURIComponent(svg);
  };

  const root = document.documentElement;
  const isDark = () => root.dataset.theme === 'dark';

  const applyLook = () => {
    const p = prefs.get();
    const sys = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    root.dataset.theme = p.theme || root.dataset.theme || sys;
    const pal = PALETTES.find(x => x.id === p.palette) || PALETTES[0];
    root.dataset.palette = pal.id;
    setFavicon(pal.logoBg[isDark() ? 'dark' : 'light']);

    const tb = $('themeBtn');
    if (tb) tb.innerHTML = `<i data-lucide="${isDark() ? 'sun' : 'moon'}"></i>`;
    const list = $('paletteList');
    if (list) list.innerHTML = PALETTES.map(x => `<button type="button" role="radio" aria-checked="${x.id === pal.id}" data-pal="${x.id}">
        <span class="sw" aria-hidden="true">${x.sw.map(c => `<i style="background:${c}"></i>`).join('')}</span>
        <span class="name">${esc(x.name)}</span><span class="tick"><i data-lucide="check"></i></span>
      </button>`).join('');
    icons();
  };

  /* ----- Header tools: palette menu + dark mode ----- */
  const mountTools = () => {
    const slot = document.querySelector('[data-shell-tools]');
    if (!slot) return;
    slot.style.display = 'contents';
    slot.innerHTML = `
      <div class="menu-wrap">
        <button class="btn btn-ghost" id="paletteBtn" type="button" aria-haspopup="true" aria-expanded="false" aria-controls="paletteMenu" aria-label="เลือกธีมสี" title="เลือกธีมสี"><i data-lucide="palette"></i><span class="hide-sm">ธีมสี</span></button>
        <div class="menu" id="paletteMenu" role="radiogroup" aria-label="ธีมสี">
          <p>เลือกธีมสี</p>
          <div id="paletteList" style="display:grid;gap:var(--space-1)"></div>
        </div>
      </div>
      <button class="btn btn-ghost btn-icon" id="themeBtn" type="button" aria-label="สลับโหมดสว่าง/มืด" title="สลับโหมดสว่าง/มืด"><i data-lucide="moon"></i></button>`;

    const menuOpen = on => {
      $('paletteMenu').classList.toggle('open', on);
      $('paletteBtn').setAttribute('aria-expanded', String(on));
      if (on) $('paletteList').querySelector('[aria-checked="true"]')?.focus();
    };
    $('paletteBtn').addEventListener('click', () => menuOpen(!$('paletteMenu').classList.contains('open')));
    $('paletteList').addEventListener('click', e => {
      const b = e.target.closest('[data-pal]');
      if (!b) return;
      prefs.set({ palette: b.dataset.pal });
      applyLook();
      menuOpen(false);
      $('paletteBtn').focus();
    });
    $('paletteMenu').addEventListener('keydown', e => {
      const items = [...$('paletteList').querySelectorAll('[data-pal]')];
      const i = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
      }
      if (e.key === 'Escape') { e.stopPropagation(); menuOpen(false); $('paletteBtn').focus(); }
    });
    document.addEventListener('click', e => { if (!e.target.closest('.menu-wrap')) menuOpen(false); });
    $('themeBtn').addEventListener('click', () => {
      prefs.set({ theme: isDark() ? 'light' : 'dark' });
      applyLook();
    });
  };

  /* ----- Toast + confirm dialog (injected once) ----- */
  const mountOverlays = () => {
    if (!$('toast')) {
      document.body.insertAdjacentHTML('beforeend',
        '<div class="toast" id="toast" role="status"><span id="toastIco" style="display:flex"></span><span id="toastMsg"></span></div>');
    }
    if (!$('confirmDlg')) {
      document.body.insertAdjacentHTML('beforeend', `
        <dialog id="confirmDlg" aria-labelledby="confirmTitle">
          <div class="dlg-body">
            <h2 class="confirm-title"><span id="confirmIco" style="display:flex"></span><span id="confirmTitle">ยืนยัน</span></h2>
            <p class="muted" id="confirmMsg"></p>
          </div>
          <div class="dlg-actions">
            <button class="btn btn-secondary" id="confirmNo" type="button">ยกเลิก</button>
            <button class="btn btn-danger" id="confirmYes" type="button"></button>
          </div>
        </dialog>`);
      $('confirmNo').addEventListener('click', () => $('confirmDlg').close());
      $('confirmYes').addEventListener('click', () => { $('confirmDlg').close(); ask.cb?.(); });
    }
  };

  const toast = (msg, warn) => {
    const t = $('toast');
    t.classList.toggle('warn', !!warn);
    $('toastIco').innerHTML = `<i data-lucide="${warn ? 'triangle-alert' : 'check'}"></i>`;
    $('toastMsg').textContent = msg;
    icons();
    t.classList.add('show');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => t.classList.remove('show'), 4000);
  };

  /** Confirm dialog. danger=true (default) for destructive actions per DESIGN.md. */
  const ask = (title, msg, yesLabel, onYes, { danger = true, icon } = {}) => {
    $('confirmTitle').textContent = title;
    $('confirmMsg').textContent = msg;
    const yes = $('confirmYes');
    yes.className = 'btn ' + (danger ? 'btn-danger' : 'btn-primary');
    yes.innerHTML = `<i data-lucide="${icon || (danger ? 'trash-2' : 'check')}"></i><span></span>`;
    yes.querySelector('span').textContent = yesLabel;
    $('confirmIco').innerHTML = `<i data-lucide="${danger ? 'triangle-alert' : 'info'}"></i>`;
    $('confirmIco').style.color = danger ? 'var(--color-danger)' : 'var(--color-primary)';
    icons();
    ask.cb = onYes;
    $('confirmDlg').showModal();
    $('confirmNo').focus();
  };

  /* ----- Small helpers ----- */
  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const thaiDate = iso => {
    if (!iso) return '';
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' });
  };
  const copy = async (text, okMsg) => {
    try { await navigator.clipboard.writeText(text); toast(okMsg || 'คัดลอกแล้ว'); }
    catch (e) { toast('คัดลอกไม่สำเร็จ', true); }
  };

  mountTools();
  mountOverlays();
  applyLook();

  return { $, esc, icons, toast, ask, prefs, today, thaiDate, copy, applyLook, PALETTES };
})();
