/* Group context (per session) — persisted in localStorage */
function currentGroup() {
  const u = currentUser();
  return localStorage.getItem('kikundi_group') || (u && u.group_id) || '';
}
function setCurrentGroup(id) { localStorage.setItem('kikundi_group', id); }

const PAGES = {};

/* ============================ DASHBOARD ============================ */
PAGES.dashboard = async (el) => {
  const g = currentGroup();
  if (!g) { el.innerHTML = '<div class="empty">No group selected. Go to Groups.</div>'; return; }
  const res = await api('dashboard', { group_id: g });
  const d = res.data;
  el.innerHTML = `
    <div class="cards">
      <div class="card"><div class="label">Members</div><div class="value">${d.members}</div></div>
      <div class="card"><div class="label">Share Capital</div><div class="value">${fmtTZS(d.shareCapital)}</div></div>
      <div class="card"><div class="label">Emergency Fund</div><div class="value ${d.emergency>=0?'pos':'neg'}">${fmtTZS(d.emergency)}</div></div>
      <div class="card"><div class="label">Operations Fund</div><div class="value ${d.operations>=0?'pos':'neg'}">${fmtTZS(d.operations)}</div></div>
      <div class="card"><div class="label">Loan Outstanding</div><div class="value">${fmtTZS(d.loanOutstanding)}</div></div>
      <div class="card"><div class="label">Expected This Week</div><div class="value">${fmtTZS(d.expectedWeek)}</div></div>
      <div class="card"><div class="label">Collected This Week</div><div class="value ${d.collectedWeek>=d.expectedWeek?'pos':''}">${fmtTZS(d.collectedWeek)}</div></div>
    </div>
    <p style="color:var(--muted);font-size:13px;">Financial overview for group <strong>${esc(g)}</strong>.</p>
  `;
};

/* ============================== GROUPS ============================= */
PAGES.groups = async (el) => {
  const { groups } = await api('groups.list');
  const user = currentUser();
  const canCreate = user.role === 'super_admin';
  el.innerHTML = `
    ${canCreate ? `
    <form id="new-group">
      <fieldset><legend>Register new group</legend>
        <div class="row">
          <div class="field"><label>Group name</label><input name="group_name" required></div>
          <div class="field"><label>Notes</label><input name="notes"></div>
        </div>
        <button type="submit">Create group</button>
      </fieldset>
    </form>` : ''}
    <div class="toolbar"><strong>Groups</strong><span class="spacer"></span></div>
    ${tableHtml([
      { key:'group_name', label:'Group' },
      { key:'group_id',   label:'ID' },
      { key:'status',     label:'Status', render: r => pill(r.status) },
      { key:'_a', label:'', render: r => `<button class="small ghost" data-select="${esc(r.group_id)}">Select</button>` }
    ], groups)}
  `;
  el.querySelectorAll('[data-select]').forEach(b => {
    b.onclick = () => { setCurrentGroup(b.dataset.select); toast('Switched group'); navigate(); };
  });
  if (canCreate) {
    el.querySelector('#new-group').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await api('groups.create', { group_name: fd.get('group_name'), notes: fd.get('notes') });
        toast('Group created'); navigate();
      } catch (err) { toast(err.message, 'error'); }
    };
  }
};

/* ============================== MEMBERS ============================ */
PAGES.members = async (el) => {
  const g = currentGroup();
  const { members } = await api('members.list', { group_id: g });
  el.innerHTML = `
    <form id="new-member">
      <fieldset><legend>Register member</legend>
        <div class="row">
          <div class="field"><label>Full name</label><input name="full_name" required></div>
          <div class="field"><label>Phone</label><input name="phone" required></div>
        </div>
        <div class="row">
          <div class="field"><label>Registration date</label><input name="registration_date" type="date" value="${new Date().toISOString().slice(0,10)}"></div>
          <div class="field"><label>Notes</label><input name="notes"></div>
        </div>
        <button type="submit">Save member</button>
      </fieldset>
    </form>
    <div class="toolbar"><strong>Members (${members.length})</strong></div>
    ${tableHtml([
      { key:'full_name', label:'Name' },
      { key:'phone', label:'Phone' },
      { key:'registration_date', label:'Registered', render: r => fmtDate(r.registration_date) },
      { key:'status', label:'Status', render: r => pill(r.status) },
      { key:'_a', label:'', render: r => `<a class="small ghost" href="#membership?m=${esc(r.member_id)}">Memberships</a>` }
    ], members)}
  `;
  el.querySelector('#new-member').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api('members.create', {
        group_id: g,
        full_name: fd.get('full_name'), phone: fd.get('phone'),
        registration_date: fd.get('registration_date'), notes: fd.get('notes')
      });
      toast('Member saved'); navigate();
    } catch (err) { toast(err.message, 'error'); }
  };
};

/* ========================= FUND MEMBERSHIP ========================= */
PAGES.membership = async (el) => {
  const g = currentGroup();
  const [{ members }, { memberships }, { rules }] = await Promise.all([
    api('members.list', { group_id: g }),
    api('membership.list', { group_id: g }),
    api('rules.list', { group_id: g })
  ]);
  const memberOpts = members.map(m => `<option value="${esc(m.member_id)}">${esc(m.full_name)}</option>`).join('');
  const ruleOpts = rules.map(r =>
    `<option value="${esc(r.rule_id)}" data-ft="${esc(r.fund_type)}" data-cc="${esc(r.contributor_category)}">${esc(r.fund_type)} / ${esc(r.contributor_category)} — TSh ${Number(r.amount).toLocaleString()} ${esc(r.frequency)}</option>`
  ).join('');
  el.innerHTML = `
    <form id="new-fm">
      <fieldset><legend>Register fund membership</legend>
        <div class="row">
          <div class="field"><label>Member</label><select name="member_id" required>${memberOpts}</select></div>
          <div class="field"><label>Contribution plan</label><select name="rule_id" required>${ruleOpts}</select></div>
        </div>
        <div class="row">
          <div class="field"><label>Start date</label><input name="start_date" type="date" value="${new Date().toISOString().slice(0,10)}" required></div>
          <div class="field"><label>End date (optional)</label><input name="end_date" type="date"></div>
        </div>
        <button type="submit">Add membership</button>
      </fieldset>
    </form>
    <div class="toolbar"><strong>Memberships</strong></div>
    ${tableHtml([
      { key:'member_id', label:'Member', render: r => esc(members.find(m=>m.member_id===r.member_id)?.full_name || r.member_id) },
      { key:'fund_type', label:'Fund' },
      { key:'contributor_category', label:'Category' },
      { key:'contribution_frequency', label:'Frequency' },
      { key:'contribution_amount', label:'Amount', num:true, render: r => fmtTZS(r.contribution_amount) },
      { key:'status', label:'Status', render: r => pill(r.status) }
    ], memberships)}
  `;
  el.querySelector('#new-fm').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const rule = rules.find(r => r.rule_id === fd.get('rule_id'));
    try {
      await api('membership.create', {
        group_id: g, member_id: fd.get('member_id'),
        fund_type: rule.fund_type, contributor_category: rule.contributor_category,
        start_date: fd.get('start_date'), end_date: fd.get('end_date') || ''
      });
      toast('Membership added'); navigate();
    } catch (err) { toast(err.message, 'error'); }
  };
};

/* ============================== SHARES ============================= */
PAGES.shares = async (el) => {
  const g = currentGroup();
  const [{ members }, { transactions }] = await Promise.all([
    api('members.list', { group_id: g }),
    api('shares.list', { group_id: g })
  ]);
  el.innerHTML = `
    <form id="new-share">
      <fieldset><legend>Purchase shares (TSh 5,000 / share)</legend>
        <div class="row">
          <div class="field"><label>Member</label><select name="member_id">${members.map(m=>`<option value="${esc(m.member_id)}">${esc(m.full_name)}</option>`).join('')}</select></div>
          <div class="field"><label>Number of shares</label><input name="shares" type="number" min="1" value="1" required></div>
        </div>
        <div class="field"><label>Reference</label><input name="reference"></div>
        <button type="submit">Record purchase</button>
      </fieldset>
    </form>
    <div class="toolbar"><strong>Share transactions</strong></div>
    ${tableHtml([
      { key:'date', label:'Date', render: r => fmtDate(r.date) },
      { key:'member_id', label:'Member', render: r => esc(members.find(m=>m.member_id===r.member_id)?.full_name || r.member_id) },
      { key:'shares', label:'Shares', num:true },
      { key:'amount', label:'Amount', num:true, render: r => fmtTZS(r.amount) },
      { key:'reference', label:'Reference' }
    ], transactions)}
  `;
  el.querySelector('#new-share').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api('shares.purchase', {
        group_id: g, member_id: fd.get('member_id'),
        shares: Number(fd.get('shares')), reference: fd.get('reference')
      });
      toast('Share purchase recorded'); navigate();
    } catch (err) { toast(err.message, 'error'); }
  };
};

/* ==================== WEEKLY & MONTHLY CONTRIBUTIONS ================ */
async function contributionsPage(el, kind) {
  const g = currentGroup();
  const [{ members }, { contributions }] = await Promise.all([
    api('members.list', { group_id: g }),
    api('contributions.list', { group_id: g, kind })
  ]);
  el.innerHTML = `
    <div class="toolbar">
      <button id="gen" class="secondary">Generate ${kind === 'weekly' ? 'this week' : 'this month'} schedule</button>
      <span class="spacer"></span>
      <button id="export-csv" class="ghost">Export CSV</button>
    </div>
    ${tableHtml([
      { key:'contribution_period', label:'Period' },
      { key:'member_id', label:'Member', render: r => esc(members.find(m=>m.member_id===r.member_id)?.full_name || r.member_id) },
      { key:'expected_amount', label:'Expected', num:true, render: r => fmtTZS(r.expected_amount) },
      { key:'paid_amount', label:'Paid', num:true, render: r => fmtTZS(r.paid_amount) },
      { key:'status', label:'Status', render: r => pill(r.status) },
      { key:'_a', label:'', render: r => `<button class="small" data-pay="${esc(r.contribution_id)}" data-max="${r.expected_amount}">Record payment</button>` }
    ], contributions)}
  `;
  document.getElementById('gen').onclick = async () => {
    try {
      const res = await api('contributions.generate', { group_id: g, kind });
      toast(`Created ${res.created} schedule rows`); navigate();
    } catch (err) { toast(err.message, 'error'); }
  };
  document.getElementById('export-csv').onclick = () => {
    const cols = ['contribution_period','member_id','expected_amount','paid_amount','status'];
    downloadCSV(kind + '-contributions.csv', cols, contributions);
  };
  el.querySelectorAll('[data-pay]').forEach(b => {
    b.onclick = async () => {
      const amt = prompt('Amount received (TSh):', b.dataset.max);
      if (!amt) return;
      const method = prompt('Payment method:', 'cash') || 'cash';
      try {
        await api('contributions.pay', {
          contribution_id: b.dataset.pay,
          paid_amount: Number(amt),
          method, reference: ''
        });
        toast('Payment recorded'); navigate();
      } catch (err) { toast(err.message, 'error'); }
    };
  });
}
PAGES.weekly  = (el) => contributionsPage(el, 'weekly');
PAGES.monthly = (el) => contributionsPage(el, 'monthly');

/* ==================== EMERGENCY / OPERATIONS FUND =================== */
async function fundOverview(el, kind) {
  const g = currentGroup();
  const res = await api('funds.summary', { group_id: g, fund: kind });
  const d = res.data;
  el.innerHTML = `
    <div class="cards">
      <div class="card"><div class="label">Collected</div><div class="value pos">${fmtTZS(d.collected)}</div></div>
      <div class="card"><div class="label">Expenses</div><div class="value neg">${fmtTZS(d.spent)}</div></div>
      <div class="card"><div class="label">Balance</div><div class="value">${fmtTZS(d.balance)}</div></div>
    </div>
    <div class="toolbar"><strong>Expenses charged to ${esc(kind)} fund</strong></div>
    ${tableHtml([
      { key:'date', label:'Date', render: r => fmtDate(r.date) },
      { key:'description', label:'Description' },
      { key:'amount', label:'Amount', num:true, render: r => fmtTZS(r.amount) },
      { key:'recorded_by', label:'Recorded by' }
    ], d.expenses)}
  `;
}
PAGES.emergency  = (el) => fundOverview(el, 'emergency');
PAGES.operations = (el) => fundOverview(el, 'operations');

/* ============================== LOANS ============================== */
PAGES.loans = async (el) => {
  const g = currentGroup();
  const [{ members }, { loans }] = await Promise.all([
    api('members.list', { group_id: g }),
    api('loans.list', { group_id: g })
  ]);
  el.innerHTML = `
    <form id="new-loan">
      <fieldset><legend>Issue loan (collateral-checked)</legend>
        <div class="row">
          <div class="field"><label>Member</label><select name="member_id">${members.map(m=>`<option value="${esc(m.member_id)}">${esc(m.full_name)}</option>`).join('')}</select></div>
          <div class="field"><label>Principal (TSh)</label><input name="principal" type="number" min="1" required></div>
        </div>
        <div class="row-3">
          <div class="field"><label>Interest rate (%)</label><input name="interest_rate" type="number" value="5" required></div>
          <div class="field"><label>Period (months)</label><input name="months" type="number" value="3" required></div>
          <div class="field"><label>Reference</label><input name="reference"></div>
        </div>
        <button type="submit">Disburse loan</button>
      </fieldset>
    </form>
    <div class="toolbar"><strong>Loans</strong></div>
    ${tableHtml([
      { key:'loan_date', label:'Date', render: r => fmtDate(r.loan_date) },
      { key:'member_id', label:'Member', render: r => esc(members.find(m=>m.member_id===r.member_id)?.full_name || r.member_id) },
      { key:'principal', label:'Principal', num:true, render: r => fmtTZS(r.principal) },
      { key:'total_due', label:'Total Due', num:true, render: r => fmtTZS(r.total_due) },
      { key:'due_date', label:'Due', render: r => fmtDate(r.due_date) },
      { key:'status', label:'Status', render: r => pill(r.status) }
    ], loans)}
  `;
  el.querySelector('#new-loan').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api('loans.issue', {
        group_id: g, member_id: fd.get('member_id'),
        principal: Number(fd.get('principal')),
        interest_rate: Number(fd.get('interest_rate')),
        months: Number(fd.get('months')),
        reference: fd.get('reference')
      });
      toast('Loan disbursed'); navigate();
    } catch (err) { toast(err.message, 'error'); }
  };
};

/* =========================== REPAYMENTS ============================ */
PAGES.repayments = async (el) => {
  const g = currentGroup();
  const [{ members }, { loans }, { repayments }] = await Promise.all([
    api('members.list', { group_id: g }),
    api('loans.list', { group_id: g }),
    api('repayments.list', { group_id: g })
  ]);
  const active = loans.filter(l => l.status === 'active');
  el.innerHTML = `
    <form id="new-repay">
      <fieldset><legend>Record repayment</legend>
        <div class="field"><label>Loan</label>
          <select name="loan_id">${active.map(l => {
            const m = members.find(x => x.member_id === l.member_id);
            return `<option value="${esc(l.loan_id)}">${esc(m?.full_name || l.member_id)} — TSh ${Number(l.principal).toLocaleString()}</option>`;
          }).join('') || '<option value="">No active loans</option>'}</select>
        </div>
        <div class="row">
          <div class="field"><label>Principal paid</label><input name="principal_paid" type="number" min="0" value="0" required></div>
          <div class="field"><label>Interest paid</label><input name="interest_paid" type="number" min="0" value="0" required></div>
        </div>
        <div class="field"><label>Method</label><input name="method" value="cash"></div>
        <button type="submit">Record repayment</button>
      </fieldset>
    </form>
    <div class="toolbar"><strong>Repayments</strong></div>
    ${tableHtml([
      { key:'payment_date', label:'Date', render: r => fmtDate(r.payment_date) },
      { key:'loan_id', label:'Loan' },
      { key:'principal_paid', label:'Principal', num:true, render: r => fmtTZS(r.principal_paid) },
      { key:'interest_paid', label:'Interest', num:true, render: r => fmtTZS(r.interest_paid) },
      { key:'payment_method', label:'Method' }
    ], repayments)}
  `;
  el.querySelector('#new-repay').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api('repayments.create', {
        loan_id: fd.get('loan_id'),
        principal_paid: Number(fd.get('principal_paid')),
        interest_paid: Number(fd.get('interest_paid')),
        method: fd.get('method')
      });
      toast('Repayment recorded'); navigate();
    } catch (err) { toast(err.message, 'error'); }
  };
};

/* ============================= EXPENSES ============================ */
PAGES.expenses = async (el) => {
  const g = currentGroup();
  const { expenses } = await api('expenses.list', { group_id: g });
  el.innerHTML = `
    <form id="new-expense">
      <fieldset><legend>Record expense</legend>
        <div class="row-3">
          <div class="field"><label>Fund</label>
            <select name="fund_category">
              <option value="emergency">Emergency</option>
              <option value="operations">Operations</option>
              <option value="loan_fund">Loan Fund</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div class="field"><label>Date</label><input name="date" type="date" value="${new Date().toISOString().slice(0,10)}" required></div>
          <div class="field"><label>Amount (TSh)</label><input name="amount" type="number" min="1" required></div>
        </div>
        <div class="field"><label>Description</label><textarea name="description" required></textarea></div>
        <div class="row">
          <div class="field"><label>Approval reference</label><input name="approval"></div>
          <div class="field"><label>Supporting reference</label><input name="reference"></div>
        </div>
        <button type="submit">Save expense</button>
      </fieldset>
    </form>
    <div class="toolbar"><strong>Expenses</strong></div>
    ${tableHtml([
      { key:'date', label:'Date', render: r => fmtDate(r.date) },
      { key:'fund_category', label:'Fund' },
      { key:'description', label:'Description' },
      { key:'amount', label:'Amount', num:true, render: r => fmtTZS(r.amount) }
    ], expenses)}
  `;
  el.querySelector('#new-expense').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api('expenses.create', {
        group_id: g, fund_category: fd.get('fund_category'),
        date: fd.get('date'), amount: Number(fd.get('amount')),
        description: fd.get('description'), approval: fd.get('approval'),
        reference: fd.get('reference')
      });
      toast('Expense recorded'); navigate();
    } catch (err) { toast(err.message, 'error'); }
  };
};

/* ============================== REPORTS ============================ */
PAGES.reports = async (el) => {
  const g = currentGroup();
  el.innerHTML = `
    <form id="report-form">
      <fieldset><legend>Generate report</legend>
        <div class="row-3">
          <div class="field"><label>Type</label>
            <select name="type">
              <option value="share_capital">Share capital</option>
              <option value="weekly_collection">Weekly collection</option>
              <option value="monthly_collection">Monthly collection</option>
              <option value="loan_outstanding">Loan outstanding</option>
              <option value="expenses">Expenses</option>
            </select>
          </div>
          <div class="field"><label>From</label><input name="from" type="date"></div>
          <div class="field"><label>To</label><input name="to" type="date"></div>
        </div>
        <button type="submit">Run</button>
        <button type="button" id="csv" class="ghost" disabled>Export CSV</button>
        <button type="button" id="print" class="ghost" disabled>Print / PDF</button>
      </fieldset>
    </form>
    <div id="report-out"></div>
  `;
  let last = { rows: [], columns: [] };
  el.querySelector('#report-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const res = await api('reports.run', {
        group_id: g, type: fd.get('type'),
        from: fd.get('from'), to: fd.get('to')
      });
      last = res;
      document.getElementById('report-out').innerHTML = tableHtml(
        res.columns.map(c => ({ key: c, label: c.replace(/_/g,' ') })),
        res.rows
      );
      document.getElementById('csv').disabled = !res.rows.length;
      document.getElementById('print').disabled = !res.rows.length;
    } catch (err) { toast(err.message, 'error'); }
  };
  el.querySelector('#csv').onclick = () =>
    downloadCSV('report.csv', last.columns, last.rows);
  el.querySelector('#print').onclick = () => {
    const w = window.open('', '_blank');
    w.document.write(`<html><head><title>Report</title>
      <link rel="stylesheet" href="assets/css/app.css"></head>
      <body>${document.getElementById('report-out').innerHTML}</body></html>`);
    w.document.close(); w.print();
  };
};

/* ============================= SETTINGS ============================ */
PAGES.settings = async (el) => {
  const g = currentGroup();
  const { rules } = await api('rules.list', { group_id: g });
  el.innerHTML = `
    <form id="new-rule">
      <fieldset><legend>Add / update contribution rule</legend>
        <div class="row-3">
          <div class="field"><label>Fund</label>
            <select name="fund_type">
              <option value="emergency">Emergency</option>
              <option value="operations">Operations</option>
            </select>
          </div>
          <div class="field"><label>Contributor category</label>
            <select name="contributor_category">
              <option value="family">Family</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div class="field"><label>Frequency</label>
            <select name="frequency">
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
          </div>
        </div>
        <div class="row">
          <div class="field"><label>Amount (TSh)</label><input name="amount" type="number" min="1" required></div>
          <div class="field"><label>Effective from</label><input name="effective_from" type="date" value="${new Date().toISOString().slice(0,10)}" required></div>
        </div>
        <button type="submit">Save rule</button>
      </fieldset>
    </form>
    <div class="toolbar"><strong>Active rules</strong></div>
    ${tableHtml([
      { key:'fund_type', label:'Fund' },
      { key:'contributor_category', label:'Category' },
      { key:'frequency', label:'Frequency' },
      { key:'amount', label:'Amount', num:true, render: r => fmtTZS(r.amount) },
      { key:'effective_from', label:'From', render: r => fmtDate(r.effective_from) },
      { key:'status', label:'Status', render: r => pill(r.status) }
    ], rules)}
  `;
  el.querySelector('#new-rule').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api('rules.create', {
        group_id: g, fund_type: fd.get('fund_type'),
        contributor_category: fd.get('contributor_category'),
        frequency: fd.get('frequency'),
        amount: Number(fd.get('amount')),
        effective_from: fd.get('effective_from')
      });
      toast('Rule saved'); navigate();
    } catch (err) { toast(err.message, 'error'); }
  };
};

/* ============================== AUDIT ============================== */
PAGES.audit = async (el) => {
  const g = currentGroup();
  const { logs } = await api('audit.list', { group_id: g });
  el.innerHTML = `
    <div class="toolbar"><strong>Audit trail</strong></div>
    ${tableHtml([
      { key:'timestamp', label:'Time', render: r => new Date(r.timestamp).toLocaleString() },
      { key:'user_id', label:'User' },
      { key:'action', label:'Action' },
      { key:'details', label:'Details' }
    ], logs)}
  `;
};

/* ---------------------- shared CSV downloader ---------------------- */
function downloadCSV(filename, columns, rows) {
  const head = columns.join(',');
  const body = rows.map(r => columns.map(c => {
    const v = r[c] ?? '';
    return /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g,'""')}"` : v;
  }).join(',')).join('\n');
  const blob = new Blob([head + '\n' + body], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
}