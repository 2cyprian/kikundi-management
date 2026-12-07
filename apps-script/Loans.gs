function roundCurrency(amount) {
  return Math.round((Number(amount) + Number.EPSILON) * 100) / 100;
}

function calculateLoanTotal(principal, rate, months, method) {
  const amount = Number(principal);
  const annualRate = Number(rate) / 100;
  const term = Number(months);
  if (method === 'simple_annual') {
    return roundCurrency(amount * (1 + annualRate * term / 12));
  }
  return roundCurrency(amount * (1 + annualRate));
}

function loanDueDate(months) {
  const due = new Date();
  const day = due.getDate();
  const isMonthEnd = day === new Date(due.getFullYear(), due.getMonth() + 1, 0).getDate();
  due.setDate(1);
  due.setMonth(due.getMonth() + Number(months));
  const lastDay = new Date(due.getFullYear(), due.getMonth() + 1, 0).getDate();
  due.setDate(isMonthEnd ? lastDay : Math.min(day, lastDay));
  return localDateKey(due);
}

function loanPaymentTotals(loanId) {
  return rows('Loan_Repayments')
    .filter(repayment => repayment.loan_id === loanId && isActiveLedgerEntry(repayment))
    .reduce((totals, repayment) => ({
      principal: totals.principal + Number(repayment.principal_paid),
      interest: totals.interest + Number(repayment.interest_paid)
    }), { principal: 0, interest: 0 });
}

function loanOutstanding(loan) {
  const paid = loanPaymentTotals(loan.loan_id);
  return {
    principal: Math.max(0, roundCurrency(Number(loan.principal) - paid.principal)),
    interest: Math.max(0, roundCurrency(
      Number(loan.total_due) - Number(loan.principal) - paid.interest))
  };
}

function Loans_list(session, { group_id }) {
  assertGroup(session, group_id);
  const loans = rows('Loans').filter(loan => loan.group_id === group_id)
    .map(loan => {
      const outstanding = loanOutstanding(loan);
      return {
        ...loan,
        ...outstanding,
        status: loan.status === 'closed' &&
          (outstanding.principal > 0 || outstanding.interest > 0)
          ? 'active' : loan.status
      };
    });
  return { ok: true, loans };
}

function Loans_issue(session, data) {
  requireRole(session, ['super_admin', 'group_admin', 'treasurer']);
  assertGroup(session, data.group_id);
  const member = findRecord('Members', 'member_id', data.member_id);
  if (!member || member.group_id !== data.group_id || member.status !== 'active') {
    throw new Error('Select an active member in this group');
  }
  const principal = Number(data.principal);
  const months = Number(data.months);
  if (!Number.isFinite(principal) || principal <= 0) throw new Error('Principal must be greater than zero');
  if (!Number.isInteger(months) || months < 1) throw new Error('Period must be at least one month');
  return withLock(() => {
    const currentMember = findRecord('Members', 'member_id', data.member_id);
    if (!currentMember || currentMember.group_id !== data.group_id ||
        currentMember.status !== 'active') {
      throw new Error('Select an active member in this group');
    }
    const settings = groupFinancialSettings(data.group_id);
    const rate = Number(settings.loan_interest_rate);
    const method = settings.loan_interest_method;
    const totalDue = calculateLoanTotal(principal, rate, months, method);
    const maxLoan = memberShareValue(data.group_id, data.member_id) *
      Number(settings.loan_to_share_percent) / 100;
    const availableCollateral = Math.max(0,
      roundCurrency(maxLoan - outstandingPrincipal(data.group_id, data.member_id)));
    if (principal > availableCollateral) {
      throw new Error(`Insufficient share collateral. Available: ${availableCollateral}`);
    }
    const loanId = uuid('L-');
    append('Loans', {
      loan_id: loanId,
      group_id: data.group_id,
      member_id: data.member_id,
      principal,
      interest_rate: rate,
      total_due: totalDue,
      loan_date: '',
      repayment_period: months,
      due_date: loanDueDate(months),
      status: 'pending',
      approved_by: '',
      interest_method: method,
      requested_at: new Date().toISOString(),
      disbursed_at: '',
      rejected_by: '',
      rejection_reason: '',
      reference: data.reference || ''
    });
    Audit_append(session.user_id, data.group_id, 'LOAN_REQUEST', loanId);
    return { ok: true, loan_id: loanId, total_due: totalDue, status: 'pending' };
  });
}

function Loans_approve(session, { group_id, loan_id }) {
  assertGroup(session, group_id);
  const settings = groupFinancialSettings(group_id);
  if (!settings.loan_approvers.includes(session.role)) {
    throw new Error('Your role cannot approve loans');
  }
  return withLock(() => {
    const currentSettings = groupFinancialSettings(group_id);
    if (!currentSettings.loan_approvers.includes(session.role)) {
      throw new Error('Your role cannot approve loans');
    }
    const loan = findRecord('Loans', 'loan_id', loan_id);
    if (!loan || loan.group_id !== group_id) throw new Error('Loan not found');
    if (loan.status !== 'pending') throw new Error('Only pending loan requests can be approved');
    const member = findRecord('Members', 'member_id', loan.member_id);
    if (!member || member.group_id !== group_id || member.status !== 'active') {
      throw new Error('Loan member must be active in this group');
    }
    const maxLoan = memberShareValue(group_id, loan.member_id) *
      Number(groupFinancialSettings(group_id).loan_to_share_percent) / 100;
    const otherOutstanding = outstandingPrincipal(group_id, loan.member_id) -
      Number(loan.principal);
    if (Number(loan.principal) > Math.max(0, roundCurrency(maxLoan - otherOutstanding))) {
      throw new Error('Member no longer has sufficient share collateral');
    }
    const available = loanFundBreakdown(group_id).balance;
    if (Number(loan.principal) > available) {
      throw new Error(`Insufficient Loan Fund balance. Available: ${available}`);
    }
    const now = new Date().toISOString();
    updateRow('Loans', 'loan_id', loan_id, {
      status: 'active',
      loan_date: now.slice(0, 10),
      approved_by: session.user_id,
      disbursed_at: now,
      rejection_reason: ''
    });
    Audit_append(session.user_id, group_id, 'LOAN_APPROVE_DISBURSE', loan_id);
    return { ok: true };
  });
}

function Loans_reject(session, { group_id, loan_id, reason }) {
  assertGroup(session, group_id);
  if (!groupFinancialSettings(group_id).loan_approvers.includes(session.role)) {
    throw new Error('Your role cannot reject loan requests');
  }
  if (!String(reason || '').trim()) throw new Error('Rejection reason is required');
  return withLock(() => {
    if (!groupFinancialSettings(group_id).loan_approvers.includes(session.role)) {
      throw new Error('Your role cannot reject loan requests');
    }
    const loan = findRecord('Loans', 'loan_id', loan_id);
    if (!loan || loan.group_id !== group_id) throw new Error('Loan not found');
    if (loan.status !== 'pending') throw new Error('Only pending loan requests can be rejected');
    updateRow('Loans', 'loan_id', loan_id, {
      status: 'rejected',
      rejected_by: session.user_id,
      rejection_reason: String(reason).trim()
    });
    Audit_append(session.user_id, group_id, 'LOAN_REJECT', loan_id);
    return { ok: true };
  });
}

function Loans_update(session, data) {
  requireRole(session, ['super_admin', 'group_admin', 'treasurer']);
  assertGroup(session, data.group_id);
  const loan = findRecord('Loans', 'loan_id', data.loan_id);
  if (!loan || loan.group_id !== data.group_id) throw new Error('Loan not found');
  if (!data.due_date || isNaN(new Date(data.due_date).getTime())) throw new Error('Valid due date required');
  return withLock(() => {
    const current = findRecord('Loans', 'loan_id', data.loan_id);
    if (!current || current.group_id !== data.group_id) throw new Error('Loan not found');
    if (current.status !== 'active') throw new Error('Only active loans can be edited');
    if (rows('Loan_Repayments').some(repayment =>
        repayment.loan_id === data.loan_id && isActiveLedgerEntry(repayment))) {
      throw new Error('Loans with repayments cannot be edited');
    }
    updateRow('Loans', 'loan_id', data.loan_id, { due_date: data.due_date });
    Audit_append(session.user_id, data.group_id, 'LOAN_UPDATE', data.loan_id);
    return { ok: true };
  });
}

function Loans_cancel(session, { group_id, loan_id }) {
  requireRole(session, ['super_admin', 'group_admin']);
  assertGroup(session, group_id);
  return withLock(() => {
    const loan = findRecord('Loans', 'loan_id', loan_id);
    if (!loan || loan.group_id !== group_id) throw new Error('Loan not found');
    if (!['active', 'pending'].includes(loan.status)) {
      throw new Error('Only pending or active loans can be cancelled');
    }
    if (rows('Loan_Repayments').some(repayment =>
        repayment.loan_id === loan_id && isActiveLedgerEntry(repayment))) {
      throw new Error('Loans with repayments cannot be cancelled');
    }
    updateRow('Loans', 'loan_id', loan_id, { status: 'cancelled' });
    Audit_append(session.user_id, group_id, 'LOAN_CANCEL', loan_id);
    return { ok: true };
  });
}

function outstandingPrincipal(group_id, member_id) {
  return rows('Loans')
    .filter(loan => loan.group_id === group_id && loan.member_id === member_id &&
      ['pending', 'active'].includes(loan.status))
    .reduce((sum, loan) =>
      sum + loanOutstanding(loan).principal, 0);
}
