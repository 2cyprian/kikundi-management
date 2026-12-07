function Loans_list(session, { group_id }) {
  assertGroup(session, group_id);
  const loans = rows('Loans').filter(l => l.group_id === group_id);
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
  if (!principal || principal <= 0) throw new Error('Principal must be > 0');
  const interestRate = Number(data.interest_rate);
  const months = Number(data.months);
  if (!Number.isFinite(interestRate) || interestRate < 0) throw new Error('Interest rate cannot be negative');
  if (!Number.isInteger(months) || months < 1) throw new Error('Period must be at least one month');
  return withLock(() => {
    const currentMember = findRecord('Members', 'member_id', data.member_id);
    if (!currentMember || currentMember.group_id !== data.group_id ||
        currentMember.status !== 'active') {
      throw new Error('Select an active member in this group');
    }
    const shareValue = memberShareValue(data.group_id, data.member_id);
    const outstanding = outstandingPrincipal(data.group_id, data.member_id);
    const collateral = shareValue - outstanding;
    if (principal > collateral)
      throw new Error(`Insufficient collateral. Available: ${collateral}`);
    const total_due = principal * (1 + interestRate / 100);
    const due = new Date();
    due.setMonth(due.getMonth() + months);
    const id = uuid('L-');
    append('Loans', {
      loan_id: id, group_id: data.group_id, member_id: data.member_id,
      principal, interest_rate: interestRate,
      total_due,
      loan_date: new Date().toISOString().slice(0, 10),
      repayment_period: months,
      due_date: due.toISOString().slice(0, 10),
      status: 'active', approved_by: session.user_id
    });
    Audit_append(session.user_id, data.group_id, 'LOAN_ISSUE', id);
    return { ok: true, loan_id: id, total_due };
  });
}

function Loans_update(session, data) {
  requireRole(session, ['super_admin', 'group_admin', 'treasurer']);
  assertGroup(session, data.group_id);
  const loan = findRecord('Loans', 'loan_id', data.loan_id);
  if (!loan || loan.group_id !== data.group_id) throw new Error('Loan not found');
  const principal = Number(data.principal);
  const interestRate = Number(data.interest_rate);
  if (!Number.isFinite(principal) || principal <= 0) throw new Error('Principal must be greater than zero');
  if (!Number.isFinite(interestRate) || interestRate < 0) throw new Error('Interest rate cannot be negative');
  if (!data.due_date || isNaN(new Date(data.due_date).getTime())) throw new Error('Valid due date required');
  return withLock(() => {
    const current = findRecord('Loans', 'loan_id', data.loan_id);
    if (!current || current.group_id !== data.group_id) throw new Error('Loan not found');
    if (current.status !== 'active') throw new Error('Only active loans can be edited');
    if (rows('Loan_Repayments').some(r => r.loan_id === data.loan_id && isActiveLedgerEntry(r))) {
      throw new Error('Loans with repayments cannot be edited');
    }
    const otherLoans = outstandingPrincipal(data.group_id, current.member_id) - Number(current.principal);
    if (principal > memberShareValue(data.group_id, current.member_id) - otherLoans) {
      throw new Error('Insufficient share collateral for the updated principal');
    }
    updateRow('Loans', 'loan_id', data.loan_id, {
      principal,
      interest_rate: interestRate,
      total_due: principal * (1 + interestRate / 100),
      due_date: data.due_date
    });
    Audit_append(session.user_id, data.group_id, 'LOAN_UPDATE', data.loan_id);
    return { ok: true };
  });
}

function Loans_cancel(session, { group_id, loan_id }) {
  requireRole(session, ['super_admin', 'group_admin']);
  assertGroup(session, group_id);
  const loan = findRecord('Loans', 'loan_id', loan_id);
  if (!loan || loan.group_id !== group_id) throw new Error('Loan not found');
  return withLock(() => {
    const current = findRecord('Loans', 'loan_id', loan_id);
    if (!current || current.group_id !== group_id) throw new Error('Loan not found');
    if (current.status !== 'active') throw new Error('Only active loans can be cancelled');
    if (rows('Loan_Repayments').some(r => r.loan_id === loan_id && isActiveLedgerEntry(r))) {
      throw new Error('Loans with repayments cannot be cancelled');
    }
    updateRow('Loans', 'loan_id', loan_id, { status: 'cancelled' });
    Audit_append(session.user_id, group_id, 'LOAN_CANCEL', loan_id);
    return { ok: true };
  });
}

function outstandingPrincipal(group_id, member_id) {
  const borrowed = rows('Loans')
    .filter(l => l.group_id === group_id && l.member_id === member_id &&
      l.status !== 'cancelled')
    .reduce((s, l) => s + Number(l.principal), 0);
  const repaid = rows('Loan_Repayments')
    .filter(r => r.group_id === group_id && r.member_id === member_id &&
      isActiveLedgerEntry(r))
    .reduce((s, r) => s + Number(r.principal_paid), 0);
  return Math.max(0, borrowed - repaid);
}