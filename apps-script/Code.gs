function doGet() {
  return json({ ok: true, ping: 'pong' });
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    const result = route(body);
    return json(result);
  } catch (err) {
    return json({ ok: false, error: err.message });
  }
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function route({ action, payload, token }) {
  if (action === 'login') return Auth_login(payload || {});
  const session = Auth_verify(token);
  return dispatch(action, payload || {}, session);
}

function dispatch(action, payload, session) {
  switch (action) {
    /* groups */
    case 'groups.list':     return Groups_list(session);
    case 'groups.create':   return Groups_create(session, payload);
    case 'dashboard':       return Dashboard_summary(session, payload);
    /* members */
    case 'members.list':    return Members_list(session, payload);
    case 'members.create':  return Members_create(session, payload);
    /* fund memberships & rules */
    case 'membership.list': return Membership_list(session, payload);
    case 'membership.create': return Membership_create(session, payload);
    case 'rules.list':      return Rules_list(session, payload);
    case 'rules.create':    return Rules_create(session, payload);
    /* shares */
    case 'shares.list':     return Shares_list(session, payload);
    case 'shares.purchase': return Shares_purchase(session, payload);
    /* contributions */
    case 'contributions.list':     return Contributions_list(session, payload);
    case 'contributions.generate': return Contributions_generate(session, payload);
    case 'contributions.pay':      return Contributions_pay(session, payload);
    /* fund overviews */
    case 'funds.summary':   return Funds_summary(session, payload);
    /* loans */
    case 'loans.list':      return Loans_list(session, payload);
    case 'loans.issue':     return Loans_issue(session, payload);
    case 'repayments.list': return Repayments_list(session, payload);
    case 'repayments.create': return Repayments_create(session, payload);
    /* expenses */
    case 'expenses.list':   return Expenses_list(session, payload);
    case 'expenses.create': return Expenses_create(session, payload);
    /* reports & audit */
    case 'reports.run':     return Reports_run(session, payload);
    case 'audit.list':      return Audit_list(session, payload);
    default: throw new Error('Unknown action: ' + action);
  }
}