function Membership_list(session, { group_id }) {
  assertGroup(session, group_id);
  const memberships = rows('Fund_Membership').filter(m => m.group_id === group_id);
  return { ok: true, memberships };
}

function Membership_create(session, data) {
  requireRole(session, ['super_admin', 'group_admin', 'treasurer']);
  assertGroup(session, data.group_id);
  const rule = rows('Fund_Rules').find(r =>
    r.group_id === data.group_id &&
    r.fund_type === data.fund_type &&
    r.contributor_category === data.contributor_category &&
    r.status === 'active');
  if (!rule) throw new Error('No active rule for that fund/category');
  return withLock(() => {
    const id = uuid('FM-');
    append('Fund_Membership', {
      membership_id: id, group_id: data.group_id,
      member_id: data.member_id,
      fund_type: data.fund_type,
      contributor_category: data.contributor_category,
      contribution_frequency: rule.frequency,
      contribution_amount: Number(rule.amount),
      start_date: data.start_date,
      end_date: data.end_date || '',
      status: 'active'
    });
    Audit_append(session.user_id, data.group_id, 'FUND_MEMBERSHIP_CREATE', id);
    return { ok: true, membership_id: id };
  });
}

function Rules_list(session, { group_id }) {
  assertGroup(session, group_id);
  const rules = rows('Fund_Rules').filter(r => r.group_id === group_id && r.status === 'active');
  return { ok: true, rules };
}

function Rules_create(session, data) {
  requireRole(session, ['super_admin', 'group_admin']);
  assertGroup(session, data.group_id);
  return withLock(() => {
    const id = uuid('RULE-');
    append('Fund_Rules', {
      rule_id: id, group_id: data.group_id,
      fund_type: data.fund_type,
      contributor_category: data.contributor_category,
      frequency: data.frequency,
      amount: Number(data.amount),
      effective_from: data.effective_from,
      effective_to: '', status: 'active'
    });
    Audit_append(session.user_id, data.group_id, 'RULE_CREATE', id);
    return { ok: true, rule_id: id };
  });
}