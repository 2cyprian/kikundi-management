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
  const amount = Number(data.amount);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('Amount must be greater than zero');
  if (!data.date || isNaN(new Date(data.date).getTime())) throw new Error('Valid expense date required');
  return withLock(() => {
    const id = uuid('E-');
    append('Expenses', {
      expense_id: id, group_id: data.group_id,
      fund_category: data.fund_category,
      date: data.date, amount,
      description: data.description || '',
      approval: data.approval || '',
      recorded_by: session.user_id,
      reference: data.reference || '',
      status: 'active',
      approval_status: 'pending'
    });
    Audit_append(session.user_id, data.group_id, 'EXPENSE_CREATE', id);
    return { ok: true, expense_id: id };
  });
}

function expenseApproverRoles(groupId, fundCategory) {
  if (fundCategory === 'emergency') {
    return groupFinancialSettings(groupId).emergency_approvers;
  }
  return ['super_admin', 'group_admin', 'treasurer'];
}

function Expenses_approve(session, { group_id, expense_id }) {
  assertGroup(session, group_id);
  const expense = findRecord('Expenses', 'expense_id', expense_id);
  if (!expense || expense.group_id !== group_id) throw new Error('Expense not found');
  if (!expenseApproverRoles(group_id, expense.fund_category).includes(session.role)) {
    throw new Error('Your role cannot approve this expense');
  }
  return withLock(() => {
    if (!expenseApproverRoles(group_id, expense.fund_category).includes(session.role)) {
      throw new Error('Your role cannot approve this expense');
    }
    const current = findRecord('Expenses', 'expense_id', expense_id);
    if (!current || current.group_id !== group_id) throw new Error('Expense not found');
    if (!isActiveLedgerEntry(current) || current.approval_status !== 'pending') {
      throw new Error('Only pending expenses can be approved');
    }
    const available = current.fund_category === 'emergency' ? emergencyBalance(group_id)
      : current.fund_category === 'operations' ? operationsBalance(group_id)
      : current.fund_category === 'loan_fund' ? loanFundBreakdown(group_id).balance
      : Infinity;
    if (Number(current.amount) > available) {
      throw new Error(`Insufficient ${current.fund_category} balance. Available: ${available}`);
    }
    updateRow('Expenses', 'expense_id', expense_id, {
      approval_status: 'approved',
      approved_by: session.user_id,
      approved_at: new Date().toISOString(),
      rejection_reason: ''
    });
    Audit_append(session.user_id, group_id, 'EXPENSE_APPROVE', expense_id);
    return { ok: true };
  });
}

function Expenses_reject(session, { group_id, expense_id, reason }) {
  assertGroup(session, group_id);
  const expense = findRecord('Expenses', 'expense_id', expense_id);
  if (!expense || expense.group_id !== group_id) throw new Error('Expense not found');
  if (!expenseApproverRoles(group_id, expense.fund_category).includes(session.role)) {
    throw new Error('Your role cannot reject this expense');
  }
  if (!String(reason || '').trim()) throw new Error('Rejection reason is required');
  return withLock(() => {
    if (!expenseApproverRoles(group_id, expense.fund_category).includes(session.role)) {
      throw new Error('Your role cannot reject this expense');
    }
    const current = findRecord('Expenses', 'expense_id', expense_id);
    if (!current || current.group_id !== group_id) throw new Error('Expense not found');
    if (!isActiveLedgerEntry(current) || current.approval_status !== 'pending') {
      throw new Error('Only pending expenses can be rejected');
    }
    updateRow('Expenses', 'expense_id', expense_id, {
      approval_status: 'rejected',
      approved_by: session.user_id,
      approved_at: new Date().toISOString(),
      rejection_reason: String(reason).trim()
    });
    Audit_append(session.user_id, group_id, 'EXPENSE_REJECT', expense_id);
    return { ok: true };
  });
}

function Expenses_update(session, data) {
  requireRole(session, ['super_admin', 'group_admin', 'treasurer']);
  assertGroup(session, data.group_id);
  const expense = findRecord('Expenses', 'expense_id', data.expense_id);
  if (!expense || expense.group_id !== data.group_id) throw new Error('Expense not found');
  if (!String(data.description || '').trim()) throw new Error('Description required');
  return withLock(() => {
    const current = findRecord('Expenses', 'expense_id', data.expense_id);
    if (!current || current.group_id !== data.group_id) throw new Error('Expense not found');
    if (!isActiveLedgerEntry(current)) throw new Error('Voided expenses cannot be edited');
    updateRow('Expenses', 'expense_id', data.expense_id, {
      description: String(data.description).trim(),
      approval: data.approval || '',
      reference: data.reference || ''
    });
    Audit_append(session.user_id, data.group_id, 'EXPENSE_UPDATE', data.expense_id);
    return { ok: true };
  });
}

function Expenses_void(session, { group_id, expense_id }) {
  requireRole(session, ['super_admin', 'group_admin']);
  assertGroup(session, group_id);
  const expense = findRecord('Expenses', 'expense_id', expense_id);
  if (!expense || expense.group_id !== group_id) throw new Error('Expense not found');
  return withLock(() => {
    const current = findRecord('Expenses', 'expense_id', expense_id);
    if (!current || current.group_id !== group_id) throw new Error('Expense not found');
    if (!isActiveLedgerEntry(current)) throw new Error('Expense is already void');
    updateRow('Expenses', 'expense_id', expense_id, { status: 'void' });
    Audit_append(session.user_id, group_id, 'EXPENSE_VOID', expense_id);
    return { ok: true };
  });
}