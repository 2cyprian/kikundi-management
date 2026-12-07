const ROUTES = [
  { id: 'dashboard',   label: 'Dashboard',           group: 'Overview' },
  { id: 'groups',      label: 'Groups',              group: 'Overview' },
  { id: 'members',     label: 'Members',             group: 'People' },
  { id: 'membership',  label: 'Fund Membership',     group: 'People' },
  { id: 'shares',      label: 'Shares',              group: 'Financial' },
  { id: 'weekly',      label: 'Weekly Contributions',group: 'Financial' },
  { id: 'monthly',     label: 'Monthly Contributions',group:'Financial' },
  { id: 'emergency',   label: 'Emergency Fund',      group: 'Financial' },
  { id: 'operations',  label: 'Operations Fund',     group: 'Financial' },
  { id: 'loans',       label: 'Loans',               group: 'Loans' },
  { id: 'repayments',  label: 'Repayments',          group: 'Loans' },
  { id: 'expenses',    label: 'Expenses',            group: 'Financial' },
  { id: 'reports',     label: 'Reports',             group: 'Reports' },
  { id: 'settings',    label: 'Settings',            group: 'Admin' },
  { id: 'audit',       label: 'Audit Logs',          group: 'Admin' }
];

function buildShell(activeId) {
  const user = requireSession();
  if (!user) return;
  const groups = {};
  ROUTES.forEach(r => { (groups[r.group] ||= []).push(r); });
  const nav = Object.entries(groups).map(([g, items]) => `
    <div style="font-size:11px;color:#a7bccb;text-transform:uppercase;letter-spacing:.6px;padding:12px 12px 4px;">${esc(g)}</div>
    ${items.map(i => `<a href="#${i.id}" class="${i.id===activeId?'active':''}">${esc(i.label)}</a>`).join('')}
  `).join('');
  document.body.innerHTML = `
    <div class="shell">
      <aside class="sidebar">
        <div class="brand"><img src="assets/images/logo.svg" alt=""><h1>Kikundi</h1></div>
        <nav class="nav">${nav}</nav>
      </aside>
      <div class="main">
        <div class="topbar">
          <h2 id="page-title">${esc(ROUTES.find(r=>r.id===activeId)?.label || '')}</h2>
          <div class="who">${esc(user.email || user.user_id)} · ${esc(user.role)} <a href="#" id="logout">Logout</a></div>
        </div>
        <div id="page"></div>
      </div>
    </div>
    <div id="toast"></div>
  `;
  document.getElementById('logout').onclick = e => { e.preventDefault(); logout(); };
}

async function navigate() {
  const hash = (location.hash || '#dashboard').slice(1);
  const route = ROUTES.find(r => r.id === hash) || ROUTES[0];
  buildShell(route.id);
  const page = PAGES[route.id];
  if (page) {
    try { await page(document.getElementById('page')); }
    catch (e) { document.getElementById('page').innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
  } else {
    document.getElementById('page').innerHTML = `<div class="empty">Module "${esc(route.id)}" not yet implemented.</div>`;
  }
}

window.addEventListener('hashchange', navigate);
window.addEventListener('DOMContentLoaded', navigate);