function contribSheet(kind) {
  if (!['weekly', 'monthly'].includes(kind)) throw new Error('Invalid contribution kind');
  return kind === 'weekly' ? 'Weekly_Contributions' : 'Monthly_Contributions';
}

function weekKey(date) {
  const d = new Date(date);
  const day = d.getDay() || 7;
  d.setDate(d.getDate() - day + 1); // Monday
  return d.toISOString().slice(0, 10);
}
function monthKey(date) {
  return new Date(date).toISOString().slice(0, 7);
}

function Contributions_list(session, { group_id, kind }) {
  assertGroup(session, group_id);
  const contributions = rows(contribSheet(kind))
    .filter(c => c.group_id === group_id);
  return { ok: true, contributions };
}

function Contributions_generate(session, { group_id, kind }) {
  requireRole(session, ['super_admin', 'group_admin', 'treasurer']);
  assertGroup(session, group_id);
  const period = kind === 'weekly' ? weekKey(new Date()) : monthKey(new Date());
  const targetSheet = contribSheet(kind);
  return withLock(() => {
    const memberships = rows('Fund_Membership').filter(m =>
      m.group_id === group_id && m.status === 'active' &&
      m.contribution_frequency === kind &&
      m.fund_type !== 'shares');
    const existing = rows(targetSheet);
    let created = 0;
    memberships.forEach(m => {
      const already = existing.some(r =>
        r.membership_id === m.membership_id && r.contribution_period === period &&
        isActiveLedgerEntry(r));
      if (already) return;
      append(targetSheet, {
        contribution_id: uuid('C-'), group_id,
        member_id: m.member_id, membership_id: m.membership_id,
        contribution_period: period,
        expected_amount: Number(m.contribution_amount),
        paid_amount: 0, status: 'unpaid',
        recorded_by: session.user_id,
        created_at: new Date().toISOString()
      });
      created++;
    });
    Audit_append(session.user_id, group_id, 'CONTRIB_GENERATE', kind + ':' + created);
    return { ok: true, created };
  });
}

function Contributions_pay(session, { contribution_id, paid_amount, method, reference }) {
  requireRole(session, ['super_admin', 'group_admin', 'treasurer']);
  const amt = Number(paid_amount);
  if (isNaN(amt) || amt <= 0) throw new Error('Amount must be > 0');
  // find contribution in either sheet
  let target = null;
  for (const name of ['Weekly_Contributions', 'Monthly_Contributions']) {
    const found = rows(name).find(r => r.contribution_id === contribution_id);
    if (found) { target = { name, row: found }; break; }
  }
  if (!target) throw new Error('Contribution not found');
  assertGroup(session, target.row.group_id);
  return withLock(() => {
    const current = findRecord(target.name, 'contribution_id', contribution_id);
    if (!current) throw new Error('Contribution not found');
    if (!isActiveLedgerEntry(current)) throw new Error('Voided or reversed contributions cannot receive payments');
    const newPaid = Number(current.paid_amount) + amt;
    const status = newPaid >= Number(current.expected_amount) ? 'paid'
                 : newPaid > 0 ? 'partial' : 'unpaid';
    updateRow(target.name, 'contribution_id', contribution_id, {
      paid_amount: newPaid,
      payment_date: new Date().toISOString().slice(0, 10),
      payment_method: method,
      reference: reference || '',
      status
    });
    Audit_append(session.user_id, target.row.group_id, 'CONTRIB_PAY', contribution_id);
    return { ok: true, paid_amount: newPaid, status };
  });
}

function Contributions_update(session, { contribution_id, expected_amount }) {
  requireRole(session, ['super_admin', 'group_admin', 'treasurer']);
  const amount = Number(expected_amount);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('Expected amount must be greater than zero');
  let target = null;
  for (const name of ['Weekly_Contributions', 'Monthly_Contributions']) {
    const found = findRecord(name, 'contribution_id', contribution_id);
    if (found) { target = { name, row: found }; break; }
  }
  if (!target) throw new Error('Contribution not found');
  assertGroup(session, target.row.group_id);
  return withLock(() => {
    const current = findRecord(target.name, 'contribution_id', contribution_id);
    if (!current) throw new Error('Contribution not found');
    if (!isActiveLedgerEntry(current) || Number(current.paid_amount) > 0) {
      throw new Error('Only unpaid, active schedules can be edited');
    }
    updateRow(target.name, 'contribution_id', contribution_id, { expected_amount: amount });
    Audit_append(session.user_id, target.row.group_id, 'CONTRIB_UPDATE', contribution_id);
    return { ok: true };
  });
}

function Contributions_void(session, { contribution_id }) {
  requireRole(session, ['super_admin', 'group_admin']);
  let target = null;
  for (const name of ['Weekly_Contributions', 'Monthly_Contributions']) {
    const found = findRecord(name, 'contribution_id', contribution_id);
    if (found) { target = { name, row: found }; break; }
  }
  if (!target) throw new Error('Contribution not found');
  assertGroup(session, target.row.group_id);
  return withLock(() => {
    const current = findRecord(target.name, 'contribution_id', contribution_id);
    if (!current) throw new Error('Contribution not found');
    if (!isActiveLedgerEntry(current)) throw new Error('Contribution is already void or reversed');
    if (Number(current.paid_amount) > 0) throw new Error('Paid contributions cannot be voided');
    updateRow(target.name, 'contribution_id', contribution_id, { status: 'void' });
    Audit_append(session.user_id, target.row.group_id, 'CONTRIB_VOID', contribution_id);
    return { ok: true };
  });
}

function Contributions_reverse(session, { contribution_id }) {
  requireRole(session, ['super_admin', 'group_admin']);
  let target = null;
  for (const name of ['Weekly_Contributions', 'Monthly_Contributions']) {
    const found = findRecord(name, 'contribution_id', contribution_id);
    if (found) { target = { name, row: found }; break; }
  }
  if (!target) throw new Error('Contribution not found');
  assertGroup(session, target.row.group_id);
  return withLock(() => {
    const current = findRecord(target.name, 'contribution_id', contribution_id);
    if (!current) throw new Error('Contribution not found');
    if (!isActiveLedgerEntry(current)) throw new Error('Contribution is already void or reversed');
    if (Number(current.paid_amount) <= 0) throw new Error('Unpaid schedules should be voided instead');
    updateRow(target.name, 'contribution_id', contribution_id, { status: 'reversed' });
    Audit_append(session.user_id, current.group_id, 'CONTRIB_REVERSE', contribution_id);
    return { ok: true };
  });
}

function expectedPeriod(group_id, kind, period) {
  return rows(contribSheet(kind))
    .filter(c => c.group_id === group_id && c.contribution_period === period &&
      isActiveLedgerEntry(c))
    .reduce((s, c) => s + Number(c.expected_amount), 0);
}
function collectedPeriod(group_id, kind, period) {
  return rows(contribSheet(kind))
    .filter(c => c.group_id === group_id && c.contribution_period === period &&
      isActiveLedgerEntry(c))
    .reduce((s, c) => s + Number(c.paid_amount), 0);
}