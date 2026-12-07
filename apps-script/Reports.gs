const REPORT_COLUMNS = {
  share_capital: ['txn_id', 'group_id', 'member_id', 'shares', 'amount', 'date', 'reference', 'recorded_by', 'status'],
  weekly_collection: ['contribution_id', 'group_id', 'member_id', 'contribution_period', 'expected_amount', 'paid_amount', 'payment_date', 'status'],
  monthly_collection: ['contribution_id', 'group_id', 'member_id', 'contribution_period', 'expected_amount', 'paid_amount', 'payment_date', 'status'],
  emergency_fund: ['date', 'type', 'member', 'details', 'reference', 'amount_in', 'amount_out', 'status'],
  emergency_assistance: ['requested_date', 'beneficiary', 'reason', 'amount', 'approval_status', 'approved_by', 'approved_at', 'reference', 'status'],
  operations_fund: ['date', 'type', 'member', 'details', 'reference', 'amount_in', 'amount_out', 'status'],
  loan_outstanding: ['loan_id', 'group_id', 'member_id', 'principal', 'outstanding_principal', 'outstanding_interest', 'interest_rate', 'interest_method', 'total_due', 'loan_date', 'due_date', 'status'],
  loan_repayment: ['repayment_id', 'loan_id', 'group_id', 'member_id', 'payment_date', 'principal_paid', 'interest_paid', 'payment_method', 'reference', 'status'],
  expenses: ['expense_id', 'group_id', 'fund_category', 'date', 'amount', 'description', 'approval_status', 'approved_by', 'reference', 'status'],
  annual_financial: ['category', 'income', 'outflow', 'net']
};

function reportDateValue(row) {
  const raw = row.report_date || row.payment_date || row.requested_date ||
    row.date || row.loan_date || row.contribution_period;
  if (!raw) return null;
  if (typeof raw === 'string' && /^\d{4}-\d{2}$/.test(raw)) {
    return new Date(raw + '-01T00:00:00').getTime();
  }
  return new Date(raw).getTime();
}

function isWithinReportRange(row, from, to) {
  const timestamp = reportDateValue(row);
  if (timestamp === null || isNaN(timestamp)) return !from && !to;
  const start = from ? new Date(from + 'T00:00:00').getTime() : -Infinity;
  const end = to ? new Date(to + 'T23:59:59.999').getTime() : Infinity;
  return timestamp >= start && timestamp <= end;
}

function filterDate(sheetName, groupId, from, to) {
  return rows(sheetName).filter(row =>
    row.group_id === groupId &&
    isActiveLedgerEntry(row) &&
    isWithinReportRange(row, from, to));
}

function fundContributionEntries(groupId, fund, from, to) {
  const memberships = rows('Fund_Membership');
  const members = rows('Members');
  const payments = rows('Contribution_Payments');
  const entries = [];
  ['Weekly_Contributions', 'Monthly_Contributions'].forEach(sheetName => {
    rows(sheetName).filter(record => record.group_id === groupId &&
      isActiveLedgerEntry(record)).forEach(record => {
      const linked = payments.filter(payment =>
        payment.contribution_id === record.contribution_id);
      if (linked.length) {
        const activePayments = linked.filter(isActiveLedgerEntry);
        activePayments.forEach(payment => {
          const amount = Number(fund === 'emergency'
            ? payment.emergency_amount : payment.operations_amount);
          if (amount <= 0 || !isWithinReportRange(payment, from, to)) return;
          const member = members.find(item => item.member_id === payment.member_id);
          entries.push({
            ...record,
            report_date: payment.payment_date,
            report_amount: amount,
            report_reference: payment.reference || '',
            report_member: member ? member.full_name : record.member_id
          });
        });
        const paidByLedger = activePayments.reduce((sum, payment) =>
          sum + Number(payment.amount_paid), 0);
        const remainder = Math.max(0, Number(record.paid_amount) - paidByLedger);
        const membership = memberships.find(item =>
          item.membership_id === record.membership_id);
        if (remainder > 0 && membership && membership.group_id === groupId &&
            membership.fund_type === fund && isWithinReportRange(record, from, to)) {
          const member = members.find(item => item.member_id === record.member_id);
          entries.push({
            ...record,
            report_date: record.payment_date || record.contribution_period,
            report_amount: remainder,
            report_reference: record.reference || '',
            report_member: member ? member.full_name : record.member_id
          });
        }
        return;
      }

      const membership = memberships.find(item =>
        item.membership_id === record.membership_id);
      if (!membership || membership.group_id !== groupId ||
          membership.fund_type !== fund || Number(record.paid_amount) <= 0 ||
          ['split', 'emergency', 'ledger'].includes(record.allocation_mode) ||
          !isWithinReportRange(record, from, to)) return;
      const member = members.find(item => item.member_id === record.member_id);
      entries.push({
        ...record,
        report_date: record.payment_date || record.contribution_period,
        report_amount: Number(record.paid_amount),
        report_reference: record.reference || '',
        report_member: member ? member.full_name : record.member_id
      });
    });
  });
  return entries;
}

function fundStatement(groupId, fund, from, to) {
  const entries = fundContributionEntries(groupId, fund, from, to).map(record => ({
    date: record.report_date,
    type: 'Contribution',
    member: record.report_member,
    details: fund === 'emergency'
      ? 'Emergency Fund contribution'
      : 'Office Operations contribution',
    reference: record.report_reference,
    amount_in: record.report_amount,
    amount_out: 0,
    status: record.status || 'paid'
  }));
  rows('Expenses').filter(expense =>
    expense.group_id === groupId && expense.fund_category === fund &&
    isApprovedExpense(expense) && isWithinReportRange(expense, from, to))
    .forEach(expense => entries.push({
      date: expense.date,
      type: 'Expense',
      member: '',
      details: expense.description || '',
      reference: expense.reference || '',
      amount_in: 0,
      amount_out: Number(expense.amount),
      status: 'approved'
    }));
  if (fund === 'emergency') {
    const members = rows('Members');
    rows('Emergency_Assistance').filter(request =>
      request.group_id === groupId && isApprovedAssistance(request) &&
      isWithinReportRange(request, from, to))
      .forEach(request => {
        const member = members.find(item =>
          item.member_id === request.beneficiary_member_id);
        entries.push({
          date: request.requested_date,
          type: 'Emergency assistance',
          member: member ? member.full_name : request.beneficiary_member_id,
          details: request.reason,
          reference: request.reference || '',
          amount_in: 0,
          amount_out: Number(request.amount),
          status: 'approved'
        });
      });
  }
  return entries.sort((a, b) => String(a.date).localeCompare(String(b.date)));
}

function annualFinancialReport(groupId, from, to) {
  const year = new Date().getFullYear();
  const start = from || `${year}-01-01`;
  const end = to || `${year}-12-31`;
  const inRange = (row) => isWithinReportRange(row, start, end);
  const emergencyIn = fundContributionEntries(groupId, 'emergency', start, end)
    .reduce((sum, record) => sum + Number(record.report_amount), 0);
  const operationsIn = fundContributionEntries(groupId, 'operations', start, end)
    .reduce((sum, record) => sum + Number(record.report_amount), 0);
  const emergencyExpenses = rows('Expenses').filter(expense =>
    expense.group_id === groupId && expense.fund_category === 'emergency' &&
    isApprovedExpense(expense) && inRange(expense))
    .reduce((sum, expense) => sum + Number(expense.amount), 0);
  const assistanceOut = rows('Emergency_Assistance').filter(request =>
    request.group_id === groupId && isApprovedAssistance(request) && inRange(request))
    .reduce((sum, request) => sum + Number(request.amount), 0);
  const operationsOut = rows('Expenses').filter(expense =>
    expense.group_id === groupId && expense.fund_category === 'operations' &&
    isApprovedExpense(expense) && inRange(expense))
    .reduce((sum, expense) => sum + Number(expense.amount), 0);
  const loanFundCapital = rows('Loan_Fund_Transactions').filter(transaction =>
    transaction.group_id === groupId && transaction.type === 'capital' &&
    isActiveLedgerEntry(transaction) && inRange(transaction))
    .reduce((sum, transaction) => sum + Number(transaction.amount), 0);
  const loanFundExpenses = rows('Expenses').filter(expense =>
    expense.group_id === groupId && expense.fund_category === 'loan_fund' &&
    isApprovedExpense(expense) && inRange(expense))
    .reduce((sum, expense) => sum + Number(expense.amount), 0);
  const shareIncome = filterDate('Share_Transactions', groupId, start, end)
    .reduce((sum, record) => sum + Number(record.amount), 0);
  const loanOutflow = rows('Loans').filter(loan =>
    loan.group_id === groupId && ['active', 'closed'].includes(loan.status) &&
    inRange({ ...loan, report_date: loan.disbursed_at || loan.loan_date }))
    .reduce((sum, loan) => sum + Number(loan.principal), 0);
  const repaymentIncome = filterDate('Loan_Repayments', groupId, start, end)
    .reduce((sum, repayment) =>
      sum + Number(repayment.principal_paid) + Number(repayment.interest_paid), 0);
  return [
    { category: 'Emergency Fund contributions', income: emergencyIn, outflow: emergencyExpenses + assistanceOut, net: emergencyIn - emergencyExpenses - assistanceOut },
    { category: 'Operations Fund', income: operationsIn, outflow: operationsOut, net: operationsIn - operationsOut },
    { category: 'Share capital', income: shareIncome, outflow: 0, net: shareIncome },
    { category: 'Loan Fund capital', income: loanFundCapital, outflow: loanFundExpenses, net: loanFundCapital - loanFundExpenses },
    { category: 'Loans issued', income: 0, outflow: loanOutflow, net: -loanOutflow },
    { category: 'Loan repayments', income: repaymentIncome, outflow: 0, net: repaymentIncome }
  ];
}

function outstandingLoanReport(groupId) {
  return rows('Loans').filter(loan => loan.group_id === groupId &&
      ['active', 'closed'].includes(loan.status))
    .map(loan => {
      const outstanding = loanOutstanding(loan);
      return { ...loan, ...outstanding };
    })
    .filter(loan => loan.outstanding_principal > 0 || loan.outstanding_interest > 0)
    .map(loan => ({ ...loan, status: 'active' }));
}

function emergencyAssistanceReport(groupId, from, to) {
  const members = rows('Members');
  return rows('Emergency_Assistance').filter(request =>
    request.group_id === groupId && isWithinReportRange(request, from, to))
    .map(request => {
      const member = members.find(item =>
        item.member_id === request.beneficiary_member_id);
      return {
        ...request,
        beneficiary: member ? member.full_name : request.beneficiary_member_id
      };
    });
}

const REPORT_DEFS = {
  share_capital: (groupId, from, to) => filterDate('Share_Transactions', groupId, from, to),
  weekly_collection: (groupId, from, to) => filterDate('Weekly_Contributions', groupId, from, to),
  monthly_collection: (groupId, from, to) => filterDate('Monthly_Contributions', groupId, from, to),
  emergency_fund: (groupId, from, to) => fundStatement(groupId, 'emergency', from, to),
  emergency_assistance: emergencyAssistanceReport,
  operations_fund: (groupId, from, to) => fundStatement(groupId, 'operations', from, to),
  loan_outstanding: outstandingLoanReport,
  loan_repayment: (groupId, from, to) => filterDate('Loan_Repayments', groupId, from, to),
  expenses: (groupId, from, to) => filterDate('Expenses', groupId, from, to),
  annual_financial: annualFinancialReport
};

function Reports_run(session, { group_id, type, from, to }) {
  assertGroup(session, group_id);
  const report = REPORT_DEFS[type];
  if (!report) throw new Error('Unknown report');
  const data = report(group_id, from, to);
  return {
    ok: true,
    rows: data,
    columns: REPORT_COLUMNS[type],
    from: type === 'annual_financial' && !from ? `${new Date().getFullYear()}-01-01` : from,
    to: type === 'annual_financial' && !to ? `${new Date().getFullYear()}-12-31` : to
  };
}
