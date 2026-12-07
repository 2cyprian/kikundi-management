function Membership_list(session, { group_id }) {
  assertGroup(session, group_id);
  const memberships = rows('Fund_Membership').filter(m => m.group_id === group_id);
  return { ok: true, memberships };
}

function Membership_create(session, data) {
  requireRole(session, ['super_admin', 'group_admin', 'treasurer']);
  assertGroup(session, data.group_id);
  const member = findRecord('Members', 'member_id', data.member_id);
  if (!member || member.group_id !== data.group_id || member.status !== 'active') {
    throw new Error('Select an active member in this group');
  }
  const rule = rows('Fund_Rules').find(r =>
    r.group_id === data.group_id &&
    r.fund_type === data.fund_type &&
    r.contributor_category === data.contributor_category &&
    r.status === 'active');
  if (!rule) throw new Error('No active rule for that fund/category');
  return withLock(() => {
    const currentMember = findRecord('Members', 'member_id', data.member_id);
    if (!currentMember || currentMember.group_id !== data.group_id ||
        currentMember.status !== 'active') {
      throw new Error('Select an active member in this group');
    }
    const currentRule = rows('Fund_Rules').find(r =>
      r.group_id === data.group_id &&
      r.fund_type === data.fund_type &&
      r.contributor_category === data.contributor_category &&
      r.status === 'active');
    if (!currentRule) throw new Error('No active rule for that fund/category');
    const id = uuid('FM-');
    append('Fund_Membership', {
      membership_id: id, group_id: data.group_id,
      member_id: data.member_id,
      fund_type: data.fund_type,
      contributor_category: data.contributor_category,
      contribution_frequency: currentRule.frequency,
      contribution_amount: Number(currentRule.amount),
      start_date: data.start_date,
      end_date: data.end_date || '',
      status: 'active'
    });
    Audit_append(session.user_id, data.group_id, 'FUND_MEMBERSHIP_CREATE', id);
    return { ok: true, membership_id: id };
  });
}

function Membership_update(session, data) {
  requireRole(session, ['super_admin', 'group_admin', 'treasurer']);
  assertGroup(session, data.group_id);
  const membership = findRecord('Fund_Membership', 'membership_id', data.membership_id);
  if (!membership || membership.group_id !== data.group_id) throw new Error('Membership not found');
  const endDate = String(data.end_date || '');
  if (endDate && endDate < String(membership.start_date)) throw new Error('End date cannot precede start date');
  if (!endDate) {
    const member = findRecord('Members', 'member_id', membership.member_id);
    if (!member || member.status !== 'active') throw new Error('Only active members can have active memberships');
  }
  return withLock(() => {
    updateRow('Fund_Membership', 'membership_id', data.membership_id, {
      end_date: endDate,
      status: endDate ? 'ended' : 'active'
    });
    Audit_append(session.user_id, data.group_id, 'MEMBERSHIP_UPDATE', data.membership_id);
    return { ok: true };
  });
}

function Membership_end(session, { group_id, membership_id }) {
  requireRole(session, ['super_admin', 'group_admin', 'treasurer']);
  assertGroup(session, group_id);
  const membership = findRecord('Fund_Membership', 'membership_id', membership_id);
  if (!membership || membership.group_id !== group_id) throw new Error('Membership not found');
  if (membership.status !== 'active') throw new Error('Membership is not active');
  const endDate = new Date().toISOString().slice(0, 10);
  return withLock(() => {
    updateRow('Fund_Membership', 'membership_id', membership_id, {
      status: 'ended', end_date: endDate
    });
    Audit_append(session.user_id, group_id, 'MEMBERSHIP_END', membership_id);
    return { ok: true };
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
  if (!['emergency', 'operations'].includes(data.fund_type)) throw new Error('Invalid fund type');
  if (!['family', 'other'].includes(data.contributor_category)) throw new Error('Invalid category');
  if (!['weekly', 'monthly'].includes(data.frequency)) throw new Error('Invalid frequency');
  if (!Number.isFinite(Number(data.amount)) || Number(data.amount) <= 0) {
    throw new Error('Amount must be greater than zero');
  }
  if (!data.effective_from) throw new Error('Effective date required');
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

function Rules_update(session, data) {
  requireRole(session, ['super_admin', 'group_admin']);
  assertGroup(session, data.group_id);
  const rule = findRecord('Fund_Rules', 'rule_id', data.rule_id);
  if (!rule || rule.group_id !== data.group_id) throw new Error('Rule not found');
  if (!['emergency', 'operations'].includes(data.fund_type)) throw new Error('Invalid fund type');
  if (!['family', 'other'].includes(data.contributor_category)) throw new Error('Invalid category');
  if (!['weekly', 'monthly'].includes(data.frequency)) throw new Error('Invalid frequency');
  const amount = Number(data.amount);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('Amount must be greater than zero');
  if (!data.effective_from) throw new Error('Effective date required');
  return withLock(() => {
    updateRow('Fund_Rules', 'rule_id', data.rule_id, {
      fund_type: data.fund_type,
      contributor_category: data.contributor_category,
      frequency: data.frequency,
      amount,
      effective_from: data.effective_from
    });
    Audit_append(session.user_id, data.group_id, 'RULE_UPDATE', data.rule_id);
    return { ok: true };
  });
}

function Rules_archive(session, { group_id, rule_id }) {
  requireRole(session, ['super_admin', 'group_admin']);
  assertGroup(session, group_id);
  const rule = findRecord('Fund_Rules', 'rule_id', rule_id);
  if (!rule || rule.group_id !== group_id) throw new Error('Rule not found');
  if (rule.status !== 'active') throw new Error('Rule is not active');
  return withLock(() => {
    updateRow('Fund_Rules', 'rule_id', rule_id, { status: 'inactive' });
    Audit_append(session.user_id, group_id, 'RULE_ARCHIVE', rule_id);
    return { ok: true };
  });
}