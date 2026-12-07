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

function Dashboard_summary(session, { group_id }) {
  assertGroup(session, group_id);
  const shareCapital = rows('Share_Transactions')
    .filter(t => t.group_id === group_id)
    .reduce((s, t) => s + Number(t.amount), 0);
  const loanOutstanding = rows('Loans')
    .filter(l => l.group_id === group_id && l.status === 'active')
    .reduce((s, l) => s + Number(l.principal), 0);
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