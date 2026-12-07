function Loans_list(session, { group_id }) {
  assertGroup(session, group_id);
  const loans = rows('Loans').filter(l => l.group_id === group_id);
  return { ok: true, loans };
}

function Loans_issue(session, data) {
  requireRole(session, ['super_admin', 'group_admin', 'treasurer']);
  assertGroup(session, data.group_id);
  const principal = Number(data.principal);
  if (!principal || principal <= 0) throw new Error('Principal must be > 0');
  return withLock(() => {
    const shareValue = memberShareValue(data.group_id, data.member_id);
    const outstanding = outstandingPrincipal(data.group_id, data.member_id);
    const collateral = shareValue - outstanding;
    if (principal > collateral)
      throw new Error(`Insufficient collateral. Available: ${collateral}`);
    const total_due = principal * (1 + Number(data.interest_rate) / 100);
    const due = new Date();
    due.setMonth(due.getMonth() + Number(data.months));
    const id = uuid('L-');
    append('Loans', {
      loan_id: id, group_id: data.group_id, member_id: data.member_id,
      principal, interest_rate: Number(data.interest_rate),
      total_due,
      loan_date: new Date().toISOString().slice(0, 10),
      repayment_period: Number(data.months),
      due_date: due.toISOString().slice(0, 10),
      status: 'active', approved_by: session.user_id
    });
    Audit_append(session.user_id, data.group_id, 'LOAN_ISSUE', id);
    return { ok: true, loan_id: id, total_due };
  });
}

function outstandingPrincipal(group_id, member_id) {
  const borrowed = rows('Loans')
    .filter(l => l.group_id === group_id && l.member_id === member_id)
    .reduce((s, l) => s + Number(l.principal), 0);
  const repaid = rows('Loan_Repayments')
    .filter(r => r.group_id === group_id && r.member_id === member_id)
    .reduce((s, r) => s + Number(r.principal_paid), 0);
  return borrowed - repaid;
}