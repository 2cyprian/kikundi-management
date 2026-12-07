const REPORT_COLUMNS = {
  share_capital: ['txn_id', 'group_id', 'member_id', 'shares', 'amount', 'date', 'reference', 'recorded_by', 'status'],
  weekly_collection: ['contribution_id', 'group_id', 'member_id', 'contribution_period', 'expected_amount', 'paid_amount', 'payment_date', 'status'],
  monthly_collection: ['contribution_id', 'group_id', 'member_id', 'contribution_period', 'expected_amount', 'paid_amount', 'payment_date', 'status'],
  emergency_fund: ['date', 'type', 'member', 'details', 'reference', 'amount_in', 'amount_out', 'status'],
  operations_fund: ['date', 'type', 'member', 'details', 'reference', 'amount_in', 'amount_out', 'status'],
  loan_outstanding: ['loan_id', 'group_id', 'member_id', 'principal', 'outstanding_principal', 'interest_rate', 'total_due', 'loan_date', 'due_date', 'status'],
  loan_repayment: ['repayment_id', 'loan_id', 'group_id', 'member_id', 'payment_date', 'principal_paid', 'interest_paid', 'payment_method', 'reference', 'status'],
  expenses: ['expense_id', 'group_id', 'fund_category', 'date', 'amount', 'description', 'approval', 'reference', 'status'],
  annual_financial: ['category', 'income', 'outflow', 'net']
};

function reportDateValue(row) {
  const raw = row.payment_date || row.date || row.loan_date || row.contribution_period;
  if (!raw) return null;
  if (typeof raw === 'string' && /^\d{4}-\d{2}$/.test(raw)) return new Date(raw + '-01').getTime();
  return new Date(raw).getTime();
}

function isWithinReportRange(row, from, to) {
  const timestamp = reportDateValue(row);
  if (timestamp === null) return !from && !to;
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

function fundContributions(groupId, fund, from, to) {
  const memberships = rows('Fund_Membership');
  const records = [];
  ['Weekly_Contributions', 'Monthly_Contributions'].forEach(sheetName => {
    rows(sheetName).forEach(record => {
      const membership = memberships.find(m => m.membership_id === record.membership_id);
      if (record.group_id === groupId && isActiveLedgerEntry(record) &&
          membership && membership.fund_type === fund &&
          Number(record.paid_amount) > 0 && isWithinReportRange(record, from, to)) {
        records.push(record);
      }
    });
  });
  return records;
}

function fundStatement(groupId, fund, from, to) {
  const memberships = rows('Fund_Membership');
  const members = rows('Members');
  const entries = fundContributions(groupId, fund, from, to).map(record => {
    const membership = memberships.find(m => m.membership_id === record.membership_id);
    const member = members.find(m => m.member_id === record.member_id);
    return {
      date: record.payment_date || record.contribution_period,
      type: 'Contribution',
      member: member ? member.full_name : record.member_id,
      details: `${membership.contributor_category} ${membership.contribution_frequency} contribution`,
      reference: record.reference || '',
      amount_in: Number(record.paid_amount),
      amount_out: 0,
      status: record.status || 'paid'
    };
  });
  rows('Expenses').filter(expense =>
    expense.group_id === groupId && expense.fund_category === fund &&
    isActiveLedgerEntry(expense) && isWithinReportRange(expense, from, to))
    .forEach(expense => entries.push({
      date: expense.date,
      type: 'Expense',
      member: '',
      details: expense.description || '',
      reference: expense.reference || '',
      amount_in: 0,
      amount_out: Number(expense.amount),
      status: 'active'
    }));
  return entries.sort((a, b) => String(a.date).localeCompare(String(b.date)));
}

function annualFinancialReport(groupId, from, to) {
  const year = new Date().getFullYear();
  const start = from || `${year}-01-01`;
  const end = to || `${year}-12-31`;
  const emergencyIn = fundContributions(groupId, 'emergency', start, end)
    .reduce((sum, record) => sum + Number(record.paid_amount), 0);
  const operationsIn = fundContributions(groupId, 'operations', start, end)
    .reduce((sum, record) => sum + Number(record.paid_amount), 0);
  const emergencyOut = filterDate('Expenses', groupId, start, end)
    .filter(record => record.fund_category === 'emergency')
    .reduce((sum, record) => sum + Number(record.amount), 0);
  const operationsOut = filterDate('Expenses', groupId, start, end)
    .filter(record => record.fund_category === 'operations')
    .reduce((sum, record) => sum + Number(record.amount), 0);
  const shareIncome = filterDate('Share_Transactions', groupId, start, end)
    .reduce((sum, record) => sum + Number(record.amount), 0);
  const loanOutflow = filterDate('Loans', groupId, start, end)
    .filter(record => record.status !== 'cancelled')
    .reduce((sum, record) => sum + Number(record.principal), 0);
  const repaymentIncome = filterDate('Loan_Repayments', groupId, start, end)
    .reduce((sum, record) => sum + Number(record.principal_paid) + Number(record.interest_paid), 0);

  return [
    { category: 'Emergency Fund', income: emergencyIn, outflow: emergencyOut, net: emergencyIn - emergencyOut },
    { category: 'Operations Fund', income: operationsIn, outflow: operationsOut, net: operationsIn - operationsOut },
    { category: 'Share capital', income: shareIncome, outflow: 0, net: shareIncome },
    { category: 'Loans issued', income: 0, outflow: loanOutflow, net: -loanOutflow },
    { category: 'Loan repayments', income: repaymentIncome, outflow: 0, net: repaymentIncome }
  ];
}

function outstandingLoanReport(groupId) {
  const repaidByLoan = {};
  rows('Loan_Repayments').filter(repayment =>
    repayment.group_id === groupId && isActiveLedgerEntry(repayment))
    .forEach(repayment => {
      repaidByLoan[repayment.loan_id] =
        (repaidByLoan[repayment.loan_id] || 0) + Number(repayment.principal_paid);
    });
  return rows('Loans').filter(loan =>
    loan.group_id === groupId && loan.status === 'active')
    .map(loan => ({
      ...loan,
      outstanding_principal: Math.max(0,
        Number(loan.principal) - (repaidByLoan[loan.loan_id] || 0))
    }));
}

const REPORT_DEFS = {
  share_capital: (groupId, from, to) => filterDate('Share_Transactions', groupId, from, to),
  weekly_collection: (groupId, from, to) => filterDate('Weekly_Contributions', groupId, from, to),
  monthly_collection: (groupId, from, to) => filterDate('Monthly_Contributions', groupId, from, to),
  emergency_fund: (groupId, from, to) => fundStatement(groupId, 'emergency', from, to),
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
