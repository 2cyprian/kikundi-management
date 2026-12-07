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
  const n = Number(shares);
  if (!n || n < 1) throw new Error('Shares must be >= 1');
  return withLock(() => {
    const id = uuid('SH-');
    append('Share_Transactions', {
      txn_id: id, group_id, member_id, shares: n,
      amount: n * CFG.SHARE_PRICE,
      date: new Date().toISOString().slice(0, 10),
      reference: reference || '', recorded_by: session.user_id
    });
    Audit_append(session.user_id, group_id, 'SHARE_PURCHASE', id);
    return { ok: true, txn_id: id, amount: n * CFG.SHARE_PRICE };
  });
}

function memberShareValue(group_id, member_id) {
  return rows('Share_Transactions')
    .filter(t => t.group_id === group_id && t.member_id === member_id)
    .reduce((s, t) => s + Number(t.amount), 0);
}