function Repayments_list(session, { group_id }) {
  assertGroup(session, group_id);
  const repayments = rows('Loan_Repayments').filter(r => r.group_id === group_id);
  return { ok: true, repayments };
}

function Repayments_create(session, data) {
  requireRole(session, ['super_admin', 'group_admin', 'treasurer']);
  const loan = findRecord('Loans', 'loan_id', data.loan_id);
  if (!loan) throw new Error('Loan not found');
  assertGroup(session, loan.group_id);
  if (loan.status !== 'active') throw new Error('Repayments require an active loan');
  const principalPaid = Number(data.principal_paid || 0);
  const interestPaid = Number(data.interest_paid || 0);
  if (!Number.isFinite(principalPaid) || principalPaid < 0 ||
      !Number.isFinite(interestPaid) || interestPaid < 0 ||
      principalPaid + interestPaid <= 0) {
    throw new Error('Enter a valid principal or interest payment');
  }
  return withLock(() => {
    const currentLoan = findRecord('Loans', 'loan_id', data.loan_id);
    if (!currentLoan || currentLoan.status !== 'active') throw new Error('Repayments require an active loan');
    const alreadyPaid = rows('Loan_Repayments')
      .filter(r => r.loan_id === currentLoan.loan_id && isActiveLedgerEntry(r))
      .reduce((s, r) => s + Number(r.principal_paid), 0);
    if (principalPaid > Number(currentLoan.principal) - alreadyPaid) {
      throw new Error('Principal payment exceeds the outstanding principal');
    }
    const id = uuid('R-');
    append('Loan_Repayments', {
      repayment_id: id, loan_id: data.loan_id, group_id: currentLoan.group_id,
      member_id: currentLoan.member_id,
      payment_date: new Date().toISOString().slice(0, 10),
      principal_paid: principalPaid,
      interest_paid: interestPaid,
      payment_method: data.method || 'cash',
      reference: data.reference || '',
      recorded_by: session.user_id,
      status: 'active'
    });
    // close loan if fully paid
    const paidPrincipal = rows('Loan_Repayments')
      .filter(r => r.loan_id === data.loan_id && isActiveLedgerEntry(r))
      .reduce((s, r) => s + Number(r.principal_paid), 0);
    if (paidPrincipal >= Number(currentLoan.principal)) {
      updateRow('Loans', 'loan_id', currentLoan.loan_id, { status: 'closed' });
    }
    Audit_append(session.user_id, currentLoan.group_id, 'REPAYMENT', id);
    return { ok: true, repayment_id: id };
  });
}

function Repayments_reverse(session, { group_id, repayment_id }) {
  requireRole(session, ['super_admin', 'group_admin']);
  assertGroup(session, group_id);
  const repayment = findRecord('Loan_Repayments', 'repayment_id', repayment_id);
  if (!repayment || repayment.group_id !== group_id) throw new Error('Repayment not found');
  return withLock(() => {
    const current = findRecord('Loan_Repayments', 'repayment_id', repayment_id);
    if (!current || current.group_id !== group_id) throw new Error('Repayment not found');
    if (!isActiveLedgerEntry(current)) throw new Error('Repayment is already reversed');
    const loan = findRecord('Loans', 'loan_id', current.loan_id);
    if (!loan || loan.group_id !== group_id) throw new Error('Loan not found');
    updateRow('Loan_Repayments', 'repayment_id', repayment_id, { status: 'reversed' });
    const paidPrincipal = rows('Loan_Repayments')
      .filter(r => r.loan_id === current.loan_id && isActiveLedgerEntry(r))
      .reduce((sum, r) => sum + Number(r.principal_paid), 0);
    if (loan.status !== 'cancelled') {
      updateRow('Loans', 'loan_id', loan.loan_id, {
        status: paidPrincipal >= Number(loan.principal) ? 'closed' : 'active'
      });
    }
    Audit_append(session.user_id, group_id, 'REPAYMENT_REVERSE', repayment_id);
    return { ok: true };
  });
}