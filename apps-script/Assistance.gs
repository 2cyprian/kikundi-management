function Assistance_list(session, { group_id }) {
  assertGroup(session, group_id);
  const requests = rows('Emergency_Assistance')
    .filter(request => request.group_id === group_id)
    .sort((a, b) => String(b.requested_date).localeCompare(String(a.requested_date)));
  return { ok: true, requests };
}

function memberQualifiesForEmergency(groupId, memberId, settings) {
  const member = findRecord('Members', 'member_id', memberId);
  if (!member || member.group_id !== groupId || member.status !== 'active') return false;
  if (memberShareValue(groupId, memberId) > 0) return true;
  const memberships = rows('Fund_Membership').filter(m =>
    m.group_id === groupId && m.member_id === memberId &&
    m.fund_type === 'emergency' && m.contributor_category === 'other' &&
    m.status === 'active');
  if (!memberships.length) return false;
  const start = memberships.map(m => normalizedDateKey(m.start_date))
    .filter(Boolean).sort()[0];
  if (!settings.emergency_waiting_period_months) return true;
  if (!start) return false;
  const eligible = new Date(start + 'T00:00:00');
  eligible.setMonth(eligible.getMonth() + settings.emergency_waiting_period_months);
  return eligible <= new Date();
}

function Assistance_create(session, data) {
  requireRole(session, ['super_admin', 'group_admin', 'treasurer']);
  assertGroup(session, data.group_id);
  const amount = Number(data.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Assistance amount must be greater than zero');
  }
  if (!String(data.reason || '').trim()) throw new Error('Reason is required');
  const requestedDate = data.requested_date || new Date().toISOString().slice(0, 10);
  if (isNaN(new Date(requestedDate).getTime())) throw new Error('Valid request date required');
  const settings = groupFinancialSettings(data.group_id);
  if (!memberQualifiesForEmergency(data.group_id, data.beneficiary_member_id, settings)) {
    throw new Error('Beneficiary is not eligible for Emergency assistance');
  }
  if (settings.emergency_assistance_limit > 0 &&
      amount > settings.emergency_assistance_limit) {
    throw new Error(`Assistance limit is ${settings.emergency_assistance_limit}`);
  }
  return withLock(() => {
    const currentSettings = groupFinancialSettings(data.group_id);
    if (currentSettings.emergency_assistance_limit > 0 &&
        amount > currentSettings.emergency_assistance_limit) {
      throw new Error(`Assistance limit is ${currentSettings.emergency_assistance_limit}`);
    }
    if (!memberQualifiesForEmergency(data.group_id, data.beneficiary_member_id, currentSettings)) {
      throw new Error('Beneficiary is not eligible for Emergency assistance');
    }
    const assistanceId = uuid('EA-');
    append('Emergency_Assistance', {
      assistance_id: assistanceId,
      group_id: data.group_id,
      beneficiary_member_id: data.beneficiary_member_id,
      reason: String(data.reason).trim(),
      amount,
      requested_date: requestedDate,
      approval_status: 'pending',
      approved_by: '',
      approved_at: '',
      rejection_reason: '',
      reference: data.reference || '',
      recorded_by: session.user_id,
      status: 'active'
    });
    Audit_append(session.user_id, data.group_id, 'ASSISTANCE_REQUEST', assistanceId);
    return { ok: true, assistance_id: assistanceId };
  });
}

function Assistance_approve(session, { group_id, assistance_id }) {
  assertGroup(session, group_id);
  const settings = groupFinancialSettings(group_id);
  if (!settings.emergency_approvers.includes(session.role)) {
    throw new Error('Your role cannot approve Emergency assistance');
  }
  return withLock(() => {
    const currentSettings = groupFinancialSettings(group_id);
    if (!currentSettings.emergency_approvers.includes(session.role)) {
      throw new Error('Your role cannot approve Emergency assistance');
    }
    const request = findRecord('Emergency_Assistance', 'assistance_id', assistance_id);
    if (!request || request.group_id !== group_id) throw new Error('Assistance request not found');
    if (!isActiveLedgerEntry(request) || request.approval_status !== 'pending') {
      throw new Error('Only pending assistance requests can be approved');
    }
    if (currentSettings.emergency_assistance_limit > 0 &&
        Number(request.amount) > currentSettings.emergency_assistance_limit) {
      throw new Error(`Assistance limit is ${currentSettings.emergency_assistance_limit}`);
    }
    if (!memberQualifiesForEmergency(group_id, request.beneficiary_member_id, currentSettings)) {
      throw new Error('Beneficiary is no longer eligible for Emergency assistance');
    }
    const balance = emergencyBalance(group_id);
    if (Number(request.amount) > balance) {
      throw new Error(`Insufficient Emergency Fund balance. Available: ${balance}`);
    }
    updateRow('Emergency_Assistance', 'assistance_id', assistance_id, {
      approval_status: 'approved',
      approved_by: session.user_id,
      approved_at: new Date().toISOString(),
      rejection_reason: ''
    });
    Audit_append(session.user_id, group_id, 'ASSISTANCE_APPROVE', assistance_id);
    return { ok: true };
  });
}

function Assistance_reject(session, { group_id, assistance_id, reason }) {
  assertGroup(session, group_id);
  if (!groupFinancialSettings(group_id).emergency_approvers.includes(session.role)) {
    throw new Error('Your role cannot reject Emergency assistance');
  }
  if (!String(reason || '').trim()) throw new Error('Rejection reason is required');
  return withLock(() => {
    if (!groupFinancialSettings(group_id).emergency_approvers.includes(session.role)) {
      throw new Error('Your role cannot reject Emergency assistance');
    }
    const request = findRecord('Emergency_Assistance', 'assistance_id', assistance_id);
    if (!request || request.group_id !== group_id) throw new Error('Assistance request not found');
    if (!isActiveLedgerEntry(request) || request.approval_status !== 'pending') {
      throw new Error('Only pending assistance requests can be rejected');
    }
    updateRow('Emergency_Assistance', 'assistance_id', assistance_id, {
      approval_status: 'rejected',
      approved_by: session.user_id,
      approved_at: new Date().toISOString(),
      rejection_reason: String(reason).trim()
    });
    Audit_append(session.user_id, group_id, 'ASSISTANCE_REJECT', assistance_id);
    return { ok: true };
  });
}

function Assistance_reverse(session, { group_id, assistance_id }) {
  requireRole(session, ['super_admin', 'group_admin']);
  assertGroup(session, group_id);
  return withLock(() => {
    const request = findRecord('Emergency_Assistance', 'assistance_id', assistance_id);
    if (!request || request.group_id !== group_id) throw new Error('Assistance request not found');
    if (!isActiveLedgerEntry(request) || request.approval_status !== 'approved') {
      throw new Error('Only approved assistance can be reversed');
    }
    updateRow('Emergency_Assistance', 'assistance_id', assistance_id, {
      status: 'reversed'
    });
    Audit_append(session.user_id, group_id, 'ASSISTANCE_REVERSE', assistance_id);
    return { ok: true };
  });
}
