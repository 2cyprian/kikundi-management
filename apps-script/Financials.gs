function emergencyBalance(group_id) {
  const weekly  = rows('Weekly_Contributions')
    .filter(c => c.group_id === group_id)
    .reduce((s, c) => s + Number(c.paid_amount), 0);
  const monthly = rows('Monthly_Contributions')
    .filter(c => c.group_id === group_id)
    .reduce((s, c) => s + Number(c.paid_amount), 0);
  const spent   = rows('Expenses')
    .filter(e => e.group_id === group_id && e.fund_category === 'emergency')
    .reduce((s, e) => s + Number(e.amount), 0);
  return (weekly + monthly) - spent;
}

function operationsBalance(group_id) {
  const memberships = rows('Fund_Membership');
  const collected = rows('Weekly_Contributions')
    .filter(c => {
      if (c.group_id !== group_id) return false;
      const m = memberships.find(x => x.membership_id === c.membership_id);
      return m && m.contributor_category === 'family' && m.fund_type === 'operations';
    })
    .reduce((s, c) => s + Number(c.paid_amount), 0);
  const spent = rows('Expenses')
    .filter(e => e.group_id === group_id && e.fund_category === 'operations')
    .reduce((s, e) => s + Number(e.amount), 0);
  return collected - spent;
}

function Funds_summary(session, { group_id, fund }) {
  assertGroup(session, group_id);
  const expenses = rows('Expenses')
    .filter(e => e.group_id === group_id && e.fund_category === fund);
  const spent = expenses.reduce((s, e) => s + Number(e.amount), 0);
  let collected = 0;
  if (fund === 'emergency') {
    collected =
      rows('Weekly_Contributions').filter(c => c.group_id === group_id)
        .reduce((s, c) => s + Number(c.paid_amount), 0) +
      rows('Monthly_Contributions').filter(c => c.group_id === group_id)
        .reduce((s, c) => s + Number(c.paid_amount), 0);
  } else if (fund === 'operations') {
    const memberships = rows('Fund_Membership');
    collected = rows('Weekly_Contributions')
      .filter(c => {
        const m = memberships.find(x => x.membership_id === c.membership_id);
        return c.group_id === group_id && m && m.fund_type === 'operations';
      })
      .reduce((s, c) => s + Number(c.paid_amount), 0);
  }
  return { ok: true, data: {
    collected, spent, balance: collected - spent, expenses
  }};
}