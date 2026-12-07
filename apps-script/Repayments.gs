function Repayments_list(session, { group_id }) {
  assertGroup(session, group_id);
  const repayments = rows('Loan_Repayments').filter(r => r.group_id === group_id);
  return { ok: true, repayments };
}

function Repayments_create(session, data) {
  requireRole(session, ['super_admin', 'group_admin', 'treasurer']);
  const loan = rows('Loans').find(l => l.loan_id === data.loan_id);
  if (!loan) throw new Error('Loan not found');
  assertGroup(session, loan.group_id);
  return withLock(() => {
    const id = uuid('R-');
    append('Loan_Repayments', {
      repayment_id: id, loan_id: data.loan_id, group_id: loan.group_id,
      member_id: loan.member_id,
      payment_date: new Date().toISOString().slice(0, 10),
      principal_paid: Number(data.principal_paid || 0),
      interest_paid: Number(data.interest_paid || 0),
      payment_method: data.method || 'cash',
      reference: data.reference || '',
      recorded_by: session.user_id
    });
    // close loan if fully paid
    const paidPrincipal = rows('Loan_Repayments')
      .filter(r => r.loan_id === data.loan_id)
      .reduce((s, r) => s + Number(r.principal_paid), 0);
    if (paidPrincipal >= Number(loan.principal)) {
      updateRow('Loans', 'loan_id', loan.loan_id, { status: 'closed' });
    }
    Audit_append(session.user_id, loan.group_id, 'REPAYMENT', id);
    return { ok: true, repayment_id: id };
  });
}