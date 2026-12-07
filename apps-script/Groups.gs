function Groups_list(session) {
  const all = rows('Groups');
  const groups = session.role === 'super_admin' ? all
    : all.filter(g => g.group_id === session.group_id);
  return { ok: true, groups };
}

function Groups_create(session, { group_name, notes }) {
  requireRole(session, ['super_admin']);
  if (!group_name) throw new Error('Group name required');
  return withLock(() => {
    const id = uuid('G-');
    append('Groups', {
      group_id: id, group_name, status: 'active',
      created_at: new Date().toISOString(),
      settings_json: JSON.stringify({ notes: notes || '' })
    });
    Audit_append(session.user_id, id, 'GROUP_CREATE', group_name);
    return { ok: true, group_id: id };
  });
}

function Groups_update(session, { group_id, group_name, notes }) {
  requireRole(session, ['super_admin']);
  const group = findRecord('Groups', 'group_id', group_id);
  if (!group) throw new Error('Group not found');
  if (!String(group_name || '').trim()) throw new Error('Group name required');
  const patch = { group_name: String(group_name).trim() };
  if (notes !== undefined) {
    const settings = group.settings_json ? JSON.parse(group.settings_json) : {};
    settings.notes = notes || '';
    patch.settings_json = JSON.stringify(settings);
  }
  return withLock(() => {
    updateRow('Groups', 'group_id', group_id, patch);
    Audit_append(session.user_id, group_id, 'GROUP_UPDATE', group_name);
    return { ok: true };
  });
}

function Groups_archive(session, { group_id }) {
  requireRole(session, ['super_admin']);
  const group = findRecord('Groups', 'group_id', group_id);
  if (!group) throw new Error('Group not found');
  if (group.status === 'archived') throw new Error('Group is already archived');
  return withLock(() => {
    updateRow('Groups', 'group_id', group_id, { status: 'archived' });
    Audit_append(session.user_id, group_id, 'GROUP_ARCHIVE', group_id);
    return { ok: true };
  });
}

function Dashboard_summary(session, { group_id }) {
  assertGroup(session, group_id);
  const shareCapital = rows('Share_Transactions')
    .filter(t => t.group_id === group_id && isActiveLedgerEntry(t))
    .reduce((s, t) => s + Number(t.amount), 0);
  const repaidByLoan = {};
  rows('Loan_Repayments')
    .filter(r => r.group_id === group_id && isActiveLedgerEntry(r))
    .forEach(r => {
      repaidByLoan[r.loan_id] = (repaidByLoan[r.loan_id] || 0) + Number(r.principal_paid);
    });
  const loanOutstanding = rows('Loans')
    .filter(l => l.group_id === group_id && l.status === 'active')
    .reduce((sum, loan) => sum + Math.max(0,
      Number(loan.principal) - (repaidByLoan[loan.loan_id] || 0)), 0);
  const emergency = emergencyBalance(group_id);
  const operations = operationsBalance(group_id);
  const wk = weekKey(new Date());
  const expectedWeek = expectedPeriod(group_id, 'weekly', wk);
  const collectedWeek = collectedPeriod(group_id, 'weekly', wk);
  return { ok: true, data: {
    members: rows('Members').filter(m => m.group_id === group_id).length,
    shareCapital, loanOutstanding, emergency, operations,
    expectedWeek, collectedWeek
  }};
}