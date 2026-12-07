function toast(msg, kind = 'ok') {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.className = 'show ' + kind;
  clearTimeout(el._t);
  el._t = setTimeout(() => { el.className = ''; }, 3200);
}

function fmtTZS(n) {
  return 'TSh ' + Number(n || 0).toLocaleString('en-TZ');
}
function fmtDate(d) {
  if (!d) return '—';
  const dt = new Date(d);
  if (isNaN(dt)) return d;
  return dt.toISOString().slice(0, 10);
}
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
}
function pill(status) {
  const s = String(status || '').toLowerCase();
  return `<span class="pill ${esc(s)}">${esc(s)}</span>`;
}
function tableHtml(columns, rows, opts = {}) {
  if (!rows || !rows.length) return '<div class="empty">No records.</div>';
  const head = columns.map(c => `<th>${esc(c.label ?? c.key)}</th>`).join('');
  const body = rows.map(r => '<tr>' + columns.map(c => {
    const v = c.render ? c.render(r) : esc(r[c.key] ?? '');
    return `<td class="${c.num ? 'num' : ''}">${v}</td>`;
  }).join('') + '</tr>').join('');
  return `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}
function confirmDialog(msg) { return window.confirm(msg); }