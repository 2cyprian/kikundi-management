function Repayments_list(session, { group_id }) {
  assertGroup(session, group_id);
  const repayments = rows('Loan_Repayments').filter(repayment =>
    repayment.group_id === group_id);
  return { ok: true, repayments };
}

function Repayments_create(session, data) {
  requireRole(session, ['super_admin', 'group_admin', 'treasurer']);
  const loan = findRecord('Loans', 'loan_id', data.loan_id);
  if (!loan) throw new Error('Loan not found');
  assertGroup(session, loan.group_id);
  const principalPaid = Number(data.principal_paid || 0);
  const interestPaid = Number(data.interest_paid || 0);
  const paymentDate = data.payment_date || new Date().toISOString().slice(0, 10);
  if (isNaN(new Date(paymentDate).getTime())) throw new Error('Valid repayment date required');
  if (!Number.isFinite(principalPaid) || principalPaid < 0 ||
      !Number.isFinite(interestPaid) || interestPaid < 0 ||
      principalPaid + interestPaid <= 0) {
    throw new Error('Enter a valid principal or interest payment');
  }
  return withLock(() => {
    const currentLoan = findRecord('Loans', 'loan_id', data.loan_id);
    if (!currentLoan) {
      throw new Error('Repayments require an active loan');
    }
    const outstanding = loanOutstanding(currentLoan);
    if (currentLoan.status !== 'active' &&
        !(currentLoan.status === 'closed' &&
          (outstanding.principal > 0 || outstanding.interest > 0))) {
      throw new Error('Repayments require an active loan');
    }
    if (principalPaid > outstanding.principal) {
      throw new Error('Principal payment exceeds the outstanding principal');
    }
    if (interestPaid > outstanding.interest) {
      throw new Error('Interest payment exceeds the outstanding interest');
    }
    const repaymentId = uuid('R-');
    append('Loan_Repayments', {
      repayment_id: repaymentId,
      loan_id: currentLoan.loan_id,
      group_id: currentLoan.group_id,
      member_id: currentLoan.member_id,
      payment_date: paymentDate,
      principal_paid: principalPaid,
      interest_paid: interestPaid,
      payment_method: data.method || 'cash',
      reference: data.reference || '',
      recorded_by: session.user_id,
      status: 'active'
    });
    if (currentLoan.status === 'closed') {
      updateRow('Loans', 'loan_id', currentLoan.loan_id, { status: 'active' });
    }
    const remaining = loanOutstanding(currentLoan);
    if (remaining.principal <= 0 && remaining.interest <= 0) {
      updateRow('Loans', 'loan_id', currentLoan.loan_id, { status: 'closed' });
    }
    Audit_append(session.user_id, currentLoan.group_id, 'REPAYMENT', repaymentId);
    return { ok: true, repayment_id: repaymentId };
  });
}

function Repayments_reverse(session, { group_id, repayment_id }) {
  requireRole(session, ['super_admin', 'group_admin']);
  assertGroup(session, group_id);
  return withLock(() => {
    const repayment = findRecord('Loan_Repayments', 'repayment_id', repayment_id);
    if (!repayment || repayment.group_id !== group_id) throw new Error('Repayment not found');
    if (!isActiveLedgerEntry(repayment)) throw new Error('Repayment is already reversed');
    const loan = findRecord('Loans', 'loan_id', repayment.loan_id);
    if (!loan || loan.group_id !== group_id) throw new Error('Loan not found');
    if (loan.status === 'cancelled') throw new Error('Cancelled loan repayments cannot be reversed');
    updateRow('Loan_Repayments', 'repayment_id', repayment_id, { status: 'reversed' });
    const remaining = loanOutstanding(loan);
    updateRow('Loans', 'loan_id', loan.loan_id, {
      status: remaining.principal <= 0 && remaining.interest <= 0 ? 'closed' : 'active'
    });
    Audit_append(session.user_id, group_id, 'REPAYMENT_REVERSE', repayment_id);
    return { ok: true };
  });
}
