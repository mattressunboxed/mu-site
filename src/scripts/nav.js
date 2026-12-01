// Header behaviour: desktop mega menu and the mobile menu.
// Desktop: hover intent (open after 120ms, close 150ms after leaving, as on the live site), click
// and keyboard (Enter, Space or ArrowDown opens and focuses the first link; arrows move within a
// panel; Tab from the last link moves to the next menu; Escape closes and returns focus). Panels
// fade in 150ms over a dimmed page. Mobile: full-screen menu; each section slides in from the right.

const DESKTOP = window.matchMedia('(min-width: 992px)');
const HOVER_ENTER = 120;
const HOVER_LEAVE = 150;
const FADE = 150;
const SLIDE = 200;
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function initMega() {
  const nav = document.querySelector('[data-nav]');
  const mega = nav && nav.querySelector('[data-mega]');
  const backdrop = document.querySelector('[data-mega-backdrop]');
  if (!mega || !backdrop) return;
  const toggles = [...nav.querySelectorAll('[data-mega-toggle]')];
  const panel = (id) => mega.querySelector(`[data-mega-panel="${id}"]`);
  const toggle = (id) => nav.querySelector(`[data-mega-toggle="${id}"]`);
  let active = null;
  let enterTimer = 0;
  let leaveTimer = 0;
  const hideTimers = new Map();

  function show(el) {
    clearTimeout(hideTimers.get(el));
    el.hidden = false;
    void el.offsetWidth;
    el.classList.add('is-open');
  }
  function hide(el, instant) {
    el.classList.remove('is-open');
    clearTimeout(hideTimers.get(el));
    if (instant || reduced()) { el.hidden = true; return; }
    hideTimers.set(el, setTimeout(() => { el.hidden = true; }, FADE));
  }

  function open(id) {
    if (active === id) return;
    const switching = active !== null;
    if (active) { hide(panel(active), true); toggle(active).setAttribute('aria-expanded', 'false'); }
    active = id;
    toggle(id).setAttribute('aria-expanded', 'true');
    const p = panel(id);
    if (switching) { p.hidden = false; p.classList.add('is-open'); } else show(p);
    show(backdrop);
  }
  function close(returnFocus) {
    if (!active) return;
    const id = active;
    active = null;
    toggle(id).setAttribute('aria-expanded', 'false');
    hide(panel(id));
    hide(backdrop);
    if (returnFocus) toggle(id).focus();
  }
  function clearTimers() { clearTimeout(enterTimer); clearTimeout(leaveTimer); }
  function focusFirst(id) { const a = panel(id).querySelector('a'); if (a) a.focus(); }

  toggles.forEach((t, i) => {
    const id = t.dataset.megaToggle;
    t.addEventListener('mouseenter', () => {
      if (!DESKTOP.matches) return;
      clearTimers();
      enterTimer = setTimeout(() => open(id), active ? 0 : HOVER_ENTER);
    });
    t.addEventListener('mouseleave', () => {
      if (!DESKTOP.matches) return;
      clearTimeout(enterTimer);
      leaveTimer = setTimeout(() => close(), HOVER_LEAVE);
    });
    t.addEventListener('click', () => {
      clearTimers();
      if (active === id) close();
      else open(id);
    });
    t.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        clearTimers();
        if (active === id) close();
        else { open(id); focusFirst(id); }
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        open(id);
        focusFirst(id);
      } else if (e.key === 'Tab' && !e.shiftKey && active === id) {
        e.preventDefault();
        focusFirst(id);
      }
    });
    const p = panel(id);
    p.addEventListener('keydown', (e) => {
      const links = [...p.querySelectorAll('a')];
      const idx = links.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); links[(idx + 1) % links.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (idx <= 0) t.focus(); else links[idx - 1].focus(); }
      else if (e.key === 'Tab' && !e.shiftKey && idx === links.length - 1) {
        e.preventDefault();
        const next = toggles[i + 1];
        close();
        if (next) next.focus();
        else {
          const after = nav.querySelectorAll('.nav-links a')[0];
          if (after) after.focus();
        }
      } else if (e.key === 'Tab' && e.shiftKey && idx === 0) { e.preventDefault(); t.focus(); }
    });
  });

  mega.addEventListener('mouseenter', () => clearTimeout(leaveTimer));
  mega.addEventListener('mouseleave', () => { if (DESKTOP.matches) leaveTimer = setTimeout(() => close(), HOVER_LEAVE); });
  backdrop.addEventListener('click', () => close());
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && active) close(true); });
  document.addEventListener('click', (e) => { if (active && !e.target.closest('[data-nav]')) close(); });
  DESKTOP.addEventListener('change', () => { clearTimers(); if (active) { const id = active; active = null; toggle(id).setAttribute('aria-expanded', 'false'); hide(panel(id), true); hide(backdrop, true); } });
}

function initMobile() {
  const menu = document.querySelector('[data-mobile-menu]');
  if (!menu) return;
  const main = menu.querySelector('[data-mobile-screen="main"]');
  const menuBtn = document.querySelector('[data-mobile-open="menu"]');
  const searchBtn = document.querySelector('[data-mobile-open="search"]');
  let opener = null;
  let screen = null;

  function lock(on) { document.documentElement.style.overflow = on ? 'hidden' : ''; }

  function openMenu(from, focusSearch) {
    opener = from;
    menu.hidden = false;
    lock(true);
    menuBtn.setAttribute('aria-expanded', 'true');
    const input = main.querySelector('input');
    if (focusSearch && input) input.focus();
    else main.querySelector('[data-mobile-close]').focus();
  }
  function closeMenu() {
    if (menu.hidden) return;
    if (screen) closeScreen(true);
    menu.hidden = true;
    lock(false);
    menuBtn.setAttribute('aria-expanded', 'false');
    if (opener) opener.focus();
    opener = null;
  }
  function openScreen(id, from) {
    const s = menu.querySelector(`[data-mobile-screen="${id}"]`);
    if (!s) return;
    screen = { el: s, from };
    s.hidden = false;
    void s.offsetWidth;
    s.classList.add('is-open');
    const done = () => { main.inert = true; s.querySelector('[data-mobile-back]').focus(); };
    if (reduced()) done(); else setTimeout(done, SLIDE);
  }
  function closeScreen(instant) {
    if (!screen) return;
    const { el, from } = screen;
    screen = null;
    main.inert = false;
    el.classList.remove('is-open');
    if (instant || reduced()) el.hidden = true;
    else setTimeout(() => { el.hidden = true; }, SLIDE);
    if (!instant && from) from.focus();
  }

  menuBtn.addEventListener('click', () => openMenu(menuBtn, false));
  searchBtn.addEventListener('click', () => openMenu(searchBtn, true));
  menu.querySelectorAll('[data-mobile-close]').forEach((b) => b.addEventListener('click', closeMenu));
  menu.querySelectorAll('[data-mobile-back]').forEach((b) => b.addEventListener('click', () => closeScreen(false)));
  menu.querySelectorAll('[data-mobile-screen-open]').forEach((b) => b.addEventListener('click', () => openScreen(b.dataset.mobileScreenOpen, b)));
  menu.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (e.defaultPrevented) return;
      e.preventDefault();
      if (screen) closeScreen(false);
      else closeMenu();
    } else if (e.key === 'Tab') {
      // Keep focus inside the sheet that is showing.
      const scope = screen ? screen.el : main;
      const items = [...scope.querySelectorAll('a[href], button, input')].filter((el) => !el.closest('[hidden]'));
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  DESKTOP.addEventListener('change', () => { if (DESKTOP.matches) closeMenu(); });
}

export function initNav() {
  initMega();
  initMobile();
}
