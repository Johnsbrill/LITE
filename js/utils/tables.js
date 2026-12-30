// Makes every <table> responsive: on small screens rows become labelled cards (CSS in base.css). Runs automatically as pages redraw.
function label(table) {
  table.classList.add('responsive');
  const heads = [...table.querySelectorAll('thead th')].map(th => th.textContent.trim());
  table.querySelectorAll('tbody tr').forEach(tr => [...tr.children].forEach((td, i) => { if (td.dataset.label === undefined) td.dataset.label = heads[i] ?? ''; }));
}
export function initResponsiveTables() {
  let queued = false;
  const run = () => { queued = false; document.querySelectorAll('#outlet table, .modal table').forEach(label); };
  new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(run); } }).observe(document.body, { childList: true, subtree: true });
  run();
}
