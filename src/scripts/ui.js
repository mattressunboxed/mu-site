// Small site-wide behaviours ported from the live footer code, plus the newsletter form.

// Accordions: any .accordion-trigger toggles aria-expanded and its panel's aria-hidden.
function initAccordions() {
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.accordion-trigger');
    if (!btn) return;
    const panel = document.getElementById(btn.getAttribute('aria-controls') || '') || btn.nextElementSibling;
    const open = btn.getAttribute('aria-expanded') === 'true';
    btn.setAttribute('aria-expanded', open ? 'false' : 'true');
    if (panel) panel.setAttribute('aria-hidden', open ? 'true' : 'false');
  });
}

// Affiliate disclosure popover (.mu-disc with .mu-disc_btn and .mu-disc_panel), kept on screen.
function initDisclosures() {
  const GUTTER = 16;
  document.querySelectorAll('.mu-disc').forEach((root, i) => {
    if (root.dataset.muDiscInit) return;
    root.dataset.muDiscInit = '1';
    const btn = root.querySelector('.mu-disc_btn');
    const panel = root.querySelector('.mu-disc_panel');
    if (!btn || !panel) return;
    const id = 'mu-disc-panel-' + i;
    panel.id = id;
    btn.setAttribute('aria-controls', id);
    function place() {
      panel.style.left = '0px';
      const vw = document.documentElement.clientWidth;
      const rootBox = root.getBoundingClientRect();
      const btnBox = btn.getBoundingClientRect();
      const w = panel.offsetWidth;
      let x = btnBox.left + btnBox.width / 2 - w / 2;
      x = Math.max(GUTTER, Math.min(x, vw - GUTTER - w));
      panel.style.left = Math.round(x - rootBox.left) + 'px';
    }
    function setOpen(open) {
      panel.hidden = !open;
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) place();
    }
    btn.addEventListener('click', () => setOpen(panel.hidden));
    document.addEventListener('click', (e) => { if (!panel.hidden && !root.contains(e.target)) setOpen(false); });
    window.addEventListener('resize', () => { if (!panel.hidden) place(); });
    root.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !panel.hidden) { setOpen(false); btn.focus(); }
    });
  });
}

// Newsletter sign-up: posts to /api/newsletter and shows the reply in place.
function initNewsletter() {
  document.querySelectorAll('[data-newsletter]').forEach((form) => {
    const status = form.querySelector('[data-newsletter-status]');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      let text = 'Something went wrong. Please try again.';
      try {
        const res = await fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } });
        const data = await res.json().catch(() => ({}));
        if (data.message) text = data.message;
        if (res.ok) form.reset();
      } catch (err) {}
      btn.disabled = false;
      if (status) { status.textContent = text; status.hidden = false; }
    });
  });
}

export function initUi() {
  initAccordions();
  initDisclosures();
  initNewsletter();
}
