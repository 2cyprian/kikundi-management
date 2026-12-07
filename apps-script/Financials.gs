function isApprovedExpense(expense) {
  return isActiveLedgerEntry(expense) &&
    (expense.approval_status || 'approved') === 'approved';
}

function isApprovedAssistance(request) {
  return isActiveLedgerEntry(request) && request.approval_status === 'approved';
}

function allocatedContributionTotal(group_id, fund) {
  const paymentRows = rows('Contribution_Payments');
  const memberships = rows('Fund_Membership');
  const contributions = rows('Weekly_Contributions')
    .concat(rows('Monthly_Contributions'))
    .filter(c => c.group_id === group_id && isActiveLedgerEntry(c));
  return contributions.reduce((total, contribution) => {
    const linkedPayments = paymentRows.filter(payment =>
      payment.contribution_id === contribution.contribution_id);
    if (linkedPayments.length) {
      const activePayments = linkedPayments.filter(isActiveLedgerEntry);
      const allocated = activePayments.reduce((sum, payment) => sum + Number(
        fund === 'emergency' ? payment.emergency_amount : payment.operations_amount), 0);
      const recorded = activePayments.reduce((sum, payment) =>
        sum + Number(payment.amount_paid), 0);
      const legacyRemainder = Math.max(0, Number(contribution.paid_amount) - recorded);
      const membership = memberships.find(m =>
        m.membership_id === contribution.membership_id);
      return total + allocated + (membership && membership.group_id === group_id &&
        membership.fund_type === fund ? legacyRemainder : 0);
    }

    if (contribution.allocation_mode === 'split' ||
        contribution.allocation_mode === 'emergency' ||
        contribution.allocation_mode === 'ledger') return total;

    const membership = memberships.find(m =>
      m.membership_id === contribution.membership_id);
    if (membership && membership.group_id === group_id &&
        membership.fund_type === fund) {
      return total + Number(contribution.paid_amount);
    }
    return total;
  }, 0);
}

function emergencyBalance(group_id) {
  const collected = allocatedContributionTotal(group_id, 'emergency');
  const expenses = rows('Expenses')
    .filter(e => e.group_id === group_id && e.fund_category === 'emergency' &&
      isApprovedExpense(e))
    .reduce((sum, expense) => sum + Number(expense.amount), 0);
  const assistance = rows('Emergency_Assistance')
    .filter(request => request.group_id === group_id && isApprovedAssistance(request))
    .reduce((sum, request) => sum + Number(request.amount), 0);
  return collected - expenses - assistance;
}

function operationsBalance(group_id) {
  const collected = allocatedContributionTotal(group_id, 'operations');
  const spent = rows('Expenses')
    .filter(e => e.group_id === group_id && e.fund_category === 'operations' &&
      isApprovedExpense(e))
    .reduce((sum, expense) => sum + Number(expense.amount), 0);
  return collected - spent;
}

function loanFundBreakdown(group_id) {
  const settings = groupFinancialSettings(group_id);
  const opening = Number(settings.loan_fund_opening_balance || 0);
  const capital = rows('Loan_Fund_Transactions')
    .filter(transaction => transaction.group_id === group_id &&
      transaction.type === 'capital' && isActiveLedgerEntry(transaction))
    .reduce((sum, transaction) => sum + Number(transaction.amount), 0);
  const repayments = rows('Loan_Repayments')
    .filter(repayment => repayment.group_id === group_id && isActiveLedgerEntry(repayment))
    .reduce((sum, repayment) =>
      sum + Number(repayment.principal_paid) + Number(repayment.interest_paid), 0);
  const disbursed = rows('Loans')
    .filter(loan => loan.group_id === group_id &&
      ['active', 'closed'].includes(loan.status))
    .reduce((sum, loan) => sum + Number(loan.principal), 0);
  const expenses = rows('Expenses')
    .filter(expense => expense.group_id === group_id &&
      expense.fund_category === 'loan_fund' && isApprovedExpense(expense))
    .reduce((sum, expense) => sum + Number(expense.amount), 0);
  return {
    opening,
    capital,
    repayments,
    disbursed,
    expenses,
    balance: opening + capital + repayments - disbursed - expenses
  };
}

function LoanFund_summary(session, { group_id }) {
  assertGroup(session, group_id);
  const transactions = rows('Loan_Fund_Transactions')
    .filter(transaction => transaction.group_id === group_id)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return { ok: true, data: {
    ...loanFundBreakdown(group_id),
    transactions
  }};
}

function LoanFund_addCapital(session, data) {
  requireRole(session, ['super_admin', 'group_admin', 'treasurer']);
  assertGroup(session, data.group_id);
  const amount = Number(data.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Capital amount must be greater than zero');
  }
  if (!String(data.source || '').trim()) throw new Error('Capital source is required');
  if (!data.date || isNaN(new Date(data.date).getTime())) {
    throw new Error('Valid capital date required');
  }
  return withLock(() => {
    const transactionId = uuid('LF-');
    append('Loan_Fund_Transactions', {
      transaction_id: transactionId,
      group_id: data.group_id,
      type: 'capital',
      amount,
      date: data.date,
      source: String(data.source).trim(),
      reference: data.reference || '',
      recorded_by: session.user_id,
      status: 'active',
      created_at: new Date().toISOString()
    });
    Audit_append(session.user_id, data.group_id, 'LOAN_FUND_CAPITAL', transactionId);
    return { ok: true, transaction_id: transactionId };
  });
}

function LoanFund_reverseCapital(session, { group_id, transaction_id }) {
  requireRole(session, ['super_admin', 'group_admin']);
  assertGroup(session, group_id);
  return withLock(() => {
    const transaction = findRecord('Loan_Fund_Transactions', 'transaction_id', transaction_id);
    if (!transaction || transaction.group_id !== group_id) {
      throw new Error('Loan Fund transaction not found');
    }
    if (transaction.type !== 'capital' || !isActiveLedgerEntry(transaction)) {
      throw new Error('Only active capital transactions can be reversed');
    }
    if (loanFundBreakdown(group_id).balance - Number(transaction.amount) < 0) {
      throw new Error('Capital has already been used and cannot be reversed');
    }
    updateRow('Loan_Fund_Transactions', 'transaction_id', transaction_id, {
      status: 'reversed'
    });
    Audit_append(session.user_id, group_id, 'LOAN_FUND_CAPITAL_REVERSE', transaction_id);
    return { ok: true };
  });
}

function Funds_summary(session, { group_id, fund }) {
  assertGroup(session, group_id);
  if (!['emergency', 'operations', 'loan_fund'].includes(fund)) {
    throw new Error('Invalid fund');
  }
  const expenses = rows('Expenses')
    .filter(e => e.group_id === group_id && e.fund_category === fund &&
      isActiveLedgerEntry(e));
  const approvedExpenses = expenses.filter(isApprovedExpense);
  const expenseSpent = approvedExpenses.reduce((sum, expense) =>
    sum + Number(expense.amount), 0);
  let collected = 0;
  let assistance = [];
  let assistanceDisbursed = 0;
  let balance;
  if (fund === 'emergency') {
    collected = allocatedContributionTotal(group_id, 'emergency');
    assistance = rows('Emergency_Assistance')
      .filter(request => request.group_id === group_id);
    assistanceDisbursed = assistance.filter(isApprovedAssistance)
      .reduce((sum, request) => sum + Number(request.amount), 0);
    balance = collected - expenseSpent - assistanceDisbursed;
  } else if (fund === 'operations') {
    collected = allocatedContributionTotal(group_id, 'operations');
    balance = collected - expenseSpent;
  } else {
    const breakdown = loanFundBreakdown(group_id);
    collected = breakdown.opening + breakdown.capital + breakdown.repayments;
    balance = breakdown.balance;
  }
  return { ok: true, data: {
    collected,
    spent: expenseSpent + assistanceDisbursed,
    expense_spent: expenseSpent,
    assistance_disbursed: assistanceDisbursed,
    balance,
    expenses,
    assistance
  }};
}
