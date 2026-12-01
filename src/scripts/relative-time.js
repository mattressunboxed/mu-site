// "updated 34 min ago". Ported from the live mu_prices_last_updated script: any element with
// data-mu-updated="<ISO time>" shows the time since then, refreshed every minute.
function rel(t) {
  const m = Math.floor((Date.now() - t) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return m + ' min ago';
  const h = Math.floor(m / 60);
  if (h < 24) return h + (h === 1 ? ' hour ago' : ' hours ago');
  const d = Math.floor(h / 24);
  return d + (d === 1 ? ' day ago' : ' days ago');
}
function run() {
  document.querySelectorAll('[data-mu-updated]').forEach((el) => {
    const t = Date.parse(el.getAttribute('data-mu-updated'));
    if (!isNaN(t)) el.textContent = rel(t);
  });
}
export function initRelativeTime() {
  run();
  setInterval(run, 60000);
}
