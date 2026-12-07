const REPORT_DEFS = {
  share_capital: (g) => rows('Share_Transactions').filter(t => t.group_id === g),
  weekly_collection: (g, f, t) => filterDate('Weekly_Contributions', g, f, t),
  monthly_collection: (g, f, t) => filterDate('Monthly_Contributions', g, f, t),
  loan_outstanding: (g) => rows('Loans').filter(l => l.group_id === g && l.status === 'active'),
  expenses: (g, f, t) => filterDate('Expenses', g, f, t)
};

function filterDate(sheetName, g, f, t) {
  const from = f ? new Date(f).getTime() : 0;
  const to = t ? new Date(t).getTime() : Infinity;
  return rows(sheetName).filter(r => {
    if (r.group_id !== g) return false;
    const raw = r.date || r.payment_date || r.loan_date;
    if (!raw) return true;
    const ts = new Date(raw).getTime();
    return ts >= from && ts <= to;
  });
}

function Reports_run(session, { group_id, type, from, to }) {
  assertGroup(session, group_id);
  const fn = REPORT_DEFS[type];
  if (!fn) throw new Error('Unknown report');
  const data = fn(group_id, from, to);
  const columns = data.length ? Object.keys(data[0]) : [];
  return { ok: true, rows: data, columns };
}