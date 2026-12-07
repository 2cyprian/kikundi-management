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
      settings_json: JSON.stringify({
        notes: notes || '',
        financial_settings: DEFAULT_GROUP_FINANCIAL_SETTINGS
      })
    });
    Audit_append(session.user_id, id, 'GROUP_CREATE', group_name);
    return { ok: true, group_id: id };
  });
}

function groupFinancialSettings(groupId) {
  const group = findRecord('Groups', 'group_id', groupId);
  if (!group) throw new Error('Group not found');
  const stored = group.settings_json ? JSON.parse(group.settings_json) : {};
  return {
    ...DEFAULT_GROUP_FINANCIAL_SETTINGS,
    ...(stored.financial_settings || {})
  };
}

function GroupSettings_get(session, { group_id }) {
  assertGroup(session, group_id);
  return { ok: true, settings: groupFinancialSettings(group_id) };
}

function GroupSettings_update(session, data) {
  requireRole(session, ['super_admin', 'group_admin']);
  assertGroup(session, data.group_id);
  if (!data.settings || typeof data.settings !== 'object' ||
      Array.isArray(data.settings)) {
    throw new Error('Financial settings must be an object');
  }
  const group = findRecord('Groups', 'group_id', data.group_id);
  if (!group) throw new Error('Group not found');
  if (data.settings && (
      Object.prototype.hasOwnProperty.call(data.settings, 'loan_fund_opening_balance') ||
      Object.prototype.hasOwnProperty.call(data.settings, 'loan_fund_opening_source'))) {
    throw new Error('Record Loan Fund opening capital using the capital ledger');
  }
  const settings = { ...groupFinancialSettings(data.group_id), ...data.settings };
  settings.weekly_start_day = 1;
  settings.monthly_due_day = 31;
  const numberFields = [
    'share_price', 'weekly_total', 'weekly_emergency_amount',
    'loan_to_share_percent', 'loan_interest_rate',
    'emergency_assistance_limit', 'emergency_waiting_period_months',
    'loan_fund_opening_balance'
  ];
  numberFields.forEach(key => {
    settings[key] = Number(settings[key]);
    if (!Number.isFinite(settings[key]) || settings[key] < 0) {
      throw new Error(`${key.replace(/_/g, ' ')} must be zero or greater`);
    }
  });
  if (settings.share_price <= 0 || settings.weekly_total <= 0) {
    throw new Error('Share price and weekly total must be greater than zero');
  }
  if (settings.weekly_emergency_amount > settings.weekly_total) {
    throw new Error('Emergency allocation cannot exceed the weekly total');
  }
  if (!['flat_per_term', 'simple_annual'].includes(settings.loan_interest_method)) {
    throw new Error('Invalid loan interest method');
  }
  if (!Number.isInteger(settings.emergency_waiting_period_months)) {
    throw new Error('Emergency waiting period must be a whole number of months');
  }
  const roles = ['super_admin', 'group_admin', 'treasurer'];
  ['loan_approvers', 'emergency_approvers'].forEach(key => {
    if (!Array.isArray(settings[key]) || !settings[key].length ||
        settings[key].some(role => !roles.includes(role))) {
      throw new Error(`Select at least one valid role for ${key.replace(/_/g, ' ')}`);
    }
    settings[key] = Array.from(new Set(settings[key]));
  });
  settings.loan_fund_opening_source = String(settings.loan_fund_opening_source || '').trim();
  return withLock(() => {
    const currentGroup = findRecord('Groups', 'group_id', data.group_id);
    if (!currentGroup) throw new Error('Group not found');
    const stored = currentGroup.settings_json ? JSON.parse(currentGroup.settings_json) : {};
    stored.financial_settings = settings;
    updateRow('Groups', 'group_id', data.group_id, {
      settings_json: JSON.stringify(stored)
    });
    Audit_append(session.user_id, data.group_id, 'GROUP_FINANCIAL_SETTINGS_UPDATE', '');
    return { ok: true, settings };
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
  const loanFund = loanFundBreakdown(group_id).balance;
  const wk = weekKey(new Date());
  const expectedWeek = expectedPeriod(group_id, 'weekly', wk);
  const collectedWeek = collectedPeriod(group_id, 'weekly', wk);
  return { ok: true, data: {
    members: rows('Members').filter(m => m.group_id === group_id).length,
    shareCapital, loanOutstanding, emergency, operations, loanFund,
    expectedWeek, collectedWeek
  }};
}