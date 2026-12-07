/* assets/js/shell.js */
const MODULES = [
  { id: 'dashboard',     label: 'Dashboard',             group: 'Overview'  },
  { id: 'groups',        label: 'Groups',                group: 'Overview'  },
  { id: 'members',       label: 'Members',               group: 'People'    },
  { id: 'membership',    label: 'Fund Membership',       group: 'People'    },
  { id: 'shares',        label: 'Shares',                group: 'Financial' },
  { id: 'contributions', label: 'Contributions',         group: 'Financial' },
  { id: 'emergency',     label: 'Emergency Fund',        group: 'Financial' },
  { id: 'operations',    label: 'Operations Fund',       group: 'Financial' },
  { id: 'loans',         label: 'Loans',                 group: 'Loans'     },
  { id: 'repayments',    label: 'Repayments',            group: 'Loans'     },
  { id: 'expenses',      label: 'Expenses',              group: 'Financial' },
  { id: 'reports',       label: 'Reports',               group: 'Reports'   },
  { id: 'settings',      label: 'Settings',              group: 'Admin'     },
  { id: 'audit',         label: 'Audit Logs',            group: 'Admin'     }
];

function mountShell(activeId, pageTitle) {
  const user = requireSession();
  if (!user) return false;

  // Build grouped nav
  const grouped = {};
  MODULES.forEach(m => { (grouped[m.group] ||= []).push(m); });
  const navHtml = Object.entries(grouped).map(([g, items]) => `
    <div class="nav-group">${esc(g)}</div>
    ${items.map(i => {
      const href = i.id === 'dashboard'
        ? '../../index.html#dashboard'
        : '../../modules/' + i.id + '/index.html';
      return `<a href="${href}" class="${i.id === activeId ? 'active' : ''}">${esc(i.label)}</a>`;
    }).join('')}
  `).join('');

  const groupLabel = currentGroup() || '(no group selected)';

  document.body.insertAdjacentHTML('afterbegin', `
    <div class="shell">
      <aside class="sidebar">
        <div class="sidebar-header">
          <div class="brand">
            <img src="../../assets/images/logo.svg" alt="">
            <h1>Kikundi</h1>
          </div>
          <button class="nav-toggle" id="nav-toggle" type="button" aria-label="Open navigation"
            aria-controls="app-navigation" aria-expanded="false">
            <span></span><span></span><span></span>
          </button>
        </div>
        <nav class="nav" id="app-navigation" aria-label="Main navigation">${navHtml}</nav>
      </aside>
      <div class="main">
        <div class="topbar">
          <h2>${esc(pageTitle || MODULES.find(m=>m.id===activeId)?.label || '')}</h2>
          <div class="who">
            ${esc(user.email || user.user_id)} · ${esc(user.role)}<br>
            <span style="font-size:11px">Group: ${esc(groupLabel)}</span>
            &nbsp;·&nbsp;<a href="#" id="logout-link">Logout</a>
          </div>
        </div>
        <div id="module-root"></div>
      </div>
    </div>
    <div id="toast"></div>
  `);

  document.getElementById('logout-link').onclick = e => { e.preventDefault(); logout(); };

  const sidebar = document.querySelector('.sidebar');
  const nav = document.getElementById('app-navigation');
  const navToggle = document.getElementById('nav-toggle');
  const setNavigationOpen = open => {
    sidebar.classList.toggle('is-open', open);
    navToggle.setAttribute('aria-expanded', String(open));
    navToggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
  };
  navToggle.addEventListener('click', () => {
    setNavigationOpen(navToggle.getAttribute('aria-expanded') !== 'true');
  });
  nav.addEventListener('click', event => {
    if (event.target.closest('a')) setNavigationOpen(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && navToggle.getAttribute('aria-expanded') === 'true') {
      setNavigationOpen(false);
      navToggle.focus();
    }
  });

  // The old body content (module-specific markup) becomes the #module-root
  const root = document.getElementById('module-root');
  // Move any pre-existing #app content into root
  const existing = document.getElementById('app');
  if (existing) {
    while (existing.firstChild) root.appendChild(existing.firstChild);
    existing.remove();
  }
  return true;
}

function moduleRoot() { return document.getElementById('module-root'); }