function Shares_list(session, { group_id }) {
  assertGroup(session, group_id);
  const transactions = rows('Share_Transactions')
    .filter(t => t.group_id === group_id)
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  return { ok: true, transactions };
}

function Shares_purchase(session, { group_id, member_id, shares, reference }) {
  requireRole(session, ['super_admin', 'group_admin', 'treasurer']);
  assertGroup(session, group_id);
  const member = findRecord('Members', 'member_id', member_id);
  if (!member || member.group_id !== group_id || member.status !== 'active') {
    throw new Error('Select an active member in this group');
  }
  const n = Number(shares);
  if (!Number.isInteger(n) || n < 1) throw new Error('Shares must be a positive whole number');
  return withLock(() => {
    const currentMember = findRecord('Members', 'member_id', member_id);
    if (!currentMember || currentMember.group_id !== group_id ||
        currentMember.status !== 'active') {
      throw new Error('Select an active member in this group');
    }
    const amount = n * groupFinancialSettings(group_id).share_price;
    const id = uuid('SH-');
    append('Share_Transactions', {
      txn_id: id, group_id, member_id, shares: n,
      amount,
      date: new Date().toISOString().slice(0, 10),
      reference: reference || '', recorded_by: session.user_id,
      status: 'active'
    });
    Audit_append(session.user_id, group_id, 'SHARE_PURCHASE', id);
    return { ok: true, txn_id: id, amount };
  });
}

function Shares_reverse(session, { group_id, txn_id }) {
  requireRole(session, ['super_admin', 'group_admin']);
  assertGroup(session, group_id);
  const transaction = findRecord('Share_Transactions', 'txn_id', txn_id);
  if (!transaction || transaction.group_id !== group_id) throw new Error('Share transaction not found');
  return withLock(() => {
    const current = findRecord('Share_Transactions', 'txn_id', txn_id);
    if (!current || current.group_id !== group_id) throw new Error('Share transaction not found');
    if (!isActiveLedgerEntry(current)) throw new Error('Share transaction is already reversed');
    const remainingShareValue = memberShareValue(group_id, current.member_id) -
      Number(current.amount);
    const collateralLimit = remainingShareValue *
      Number(groupFinancialSettings(group_id).loan_to_share_percent) / 100;
    if (collateralLimit < outstandingPrincipal(group_id, current.member_id)) {
      throw new Error('Cannot reverse shares that are securing an outstanding loan');
    }
    updateRow('Share_Transactions', 'txn_id', txn_id, { status: 'reversed' });
    Audit_append(session.user_id, group_id, 'SHARE_REVERSE', txn_id);
    return { ok: true };
  });
}

function memberShareValue(group_id, member_id) {
  return rows('Share_Transactions')
    .filter(t => t.group_id === group_id && t.member_id === member_id &&
      isActiveLedgerEntry(t))
    .reduce((s, t) => s + Number(t.amount), 0);
}