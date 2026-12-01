// Promo bar carousel below 992px: one item at a time, slides every 4 seconds, swipe to move.
// Ported from the live mupromobanner script (hold 4000ms, slide 700ms), pausing when the tab is hidden.
export function initPromo() {
  const bar = document.querySelector('[data-promo]');
  if (!bar) return;
  const items = [...bar.querySelectorAll('[data-promo-item]')];
  if (items.length < 2) return;
  const HOLD = 4000, SLIDE = 700;
  const mobile = window.matchMedia('(max-width: 991px)');
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  let current = 0, timer = null, busy = false, startX = null;

  function put(el, x, animate) {
    el.style.transition = animate && !still.matches ? `transform ${SLIDE}ms cubic-bezier(0.22,1,0.36,1)` : 'none';
    el.style.transform = `translateX(${x}%)`;
  }
  function mark() { items.forEach((el, n) => { el.inert = n !== current; }); }
  function go(dir) {
    if (busy) return;
    busy = true;
    const from = items[current];
    current = (current + dir + items.length) % items.length;
    const to = items[current];
    put(to, dir > 0 ? 100 : -100, false);
    void to.offsetWidth;
    put(from, dir > 0 ? -100 : 100, true);
    put(to, 0, true);
    mark();
    setTimeout(() => { busy = false; }, SLIDE);
  }
  function stop() { clearInterval(timer); timer = null; }
  function play() { stop(); timer = setInterval(() => go(1), HOLD); }
  function start() { items.forEach((el, n) => put(el, n === current ? 0 : 100, false)); mark(); play(); }
  function reset() { stop(); current = 0; items.forEach((el) => { el.style.transition = ''; el.style.transform = ''; el.inert = false; }); }
  function sync() { if (mobile.matches) start(); else reset(); }

  bar.addEventListener('touchstart', (e) => { startX = e.touches[0].clientX; stop(); }, { passive: true });
  bar.addEventListener('touchend', (e) => {
    if (startX === null) return;
    const dx = e.changedTouches[0].clientX - startX;
    startX = null;
    if (!mobile.matches) return;
    if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
    play();
  });
  document.addEventListener('visibilitychange', () => { if (!mobile.matches) return; if (document.hidden) stop(); else play(); });
  mobile.addEventListener('change', sync);
  sync();
}
