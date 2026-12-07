function Expenses_list(session, { group_id }) {
  assertGroup(session, group_id);
  const expenses = rows('Expenses').filter(e => e.group_id === group_id);
  return { ok: true, expenses };
}

function Expenses_create(session, data) {
  requireRole(session, ['super_admin', 'group_admin', 'treasurer']);
  assertGroup(session, data.group_id);
  const valid = ['emergency', 'operations', 'loan_fund', 'other'];
  if (!valid.includes(data.fund_category)) throw new Error('Invalid fund category');
  return withLock(() => {
    const id = uuid('E-');
    append('Expenses', {
      expense_id: id, group_id: data.group_id,
      fund_category: data.fund_category,
      date: data.date, amount: Number(data.amount),
      description: data.description || '',
      approval: data.approval || '',
      recorded_by: session.user_id,
      reference: data.reference || ''
    });
    Audit_append(session.user_id, data.group_id, 'EXPENSE_CREATE', id);
    return { ok: true, expense_id: id };
  });
}