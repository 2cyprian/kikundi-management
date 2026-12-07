function contribSheet(kind) {
  if (!['weekly', 'monthly'].includes(kind)) throw new Error('Invalid contribution kind');
  return kind === 'weekly' ? 'Weekly_Contributions' : 'Monthly_Contributions';
}

function weekKey(date) {
  const d = new Date(date);
  const day = d.getDay() || 7;
  d.setDate(d.getDate() - day + 1); // Monday
  return localDateKey(d);
}
function monthKey(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function localDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
function normalizedDateKey(value) {
  if (value instanceof Date && !isNaN(value.getTime())) return localDateKey(value);
  const date = String(value || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : '';
}
function weekDueDate(period) {
  const date = new Date(period + 'T00:00:00');
  date.setDate(date.getDate() + 6);
  return localDateKey(date);
}
function monthDueDate(period) {
  const parts = period.split('-').map(Number);
  return localDateKey(new Date(parts[0], parts[1], 0));
}
function memberHadSharesByMonthEnd(groupId, memberId, period) {
  const parts = period.split('-').map(Number);
  const monthEnd = localDateKey(new Date(parts[0], parts[1], 0));
  return rows('Share_Transactions').some(transaction =>
    transaction.group_id === groupId && transaction.member_id === memberId &&
    isActiveLedgerEntry(transaction) &&
    normalizedDateKey(transaction.date) <= monthEnd &&
    normalizedDateKey(transaction.date) !== '');
}

function Contributions_list(session, { group_id, kind }) {
  assertGroup(session, group_id);
  const contributions = rows(contribSheet(kind))
    .filter(c => c.group_id === group_id)
    .filter(c => !(kind === 'monthly' && Number(c.paid_amount) === 0 &&
      memberHadSharesByMonthEnd(group_id, c.member_id, c.contribution_period)));
  return { ok: true, contributions };
}

function Contributions_generate(session, { group_id, kind }) {
  requireRole(session, ['super_admin', 'group_admin', 'treasurer']);
  assertGroup(session, group_id);
  contribSheet(kind);
  const period = kind === 'weekly' ? weekKey(new Date()) : monthKey(new Date());
  const targetSheet = contribSheet(kind);
  return withLock(() => {
    const existing = rows(targetSheet);
    const members = rows('Members').filter(member =>
      member.group_id === group_id && member.status === 'active');
    const settings = groupFinancialSettings(group_id);
    const schedules = kind === 'weekly'
      ? members.filter(member => memberShareValue(group_id, member.member_id) > 0)
        .map(member => ({
          member_id: member.member_id,
          membership_id: '',
          expected_amount: settings.weekly_total,
          allocation_mode: 'split',
          allocation_emergency_amount: settings.weekly_emergency_amount,
          allocation_total_amount: settings.weekly_total
        }))
      : rows('Fund_Membership').filter(m =>
        m.group_id === group_id && m.status === 'active' &&
        m.fund_type === 'emergency' && m.contributor_category === 'other' &&
        m.contribution_frequency === 'monthly' &&
        !memberHadSharesByMonthEnd(group_id, m.member_id, period))
        .map(m => ({
          member_id: m.member_id,
          membership_id: m.membership_id,
          expected_amount: Number(m.contribution_amount),
          allocation_mode: 'emergency',
          allocation_emergency_amount: 0,
          allocation_total_amount: 0
        }));
    let created = 0;
    schedules.forEach(schedule => {
      const already = existing.some(r =>
        r.group_id === group_id && r.contribution_period === period &&
        isActiveLedgerEntry(r) &&
        (kind === 'weekly'
          ? r.member_id === schedule.member_id
          : r.membership_id === schedule.membership_id));
      if (already) return;
      append(targetSheet, {
        contribution_id: uuid('C-'), group_id,
        member_id: schedule.member_id,
        membership_id: schedule.membership_id,
        contribution_period: period,
        expected_amount: Number(schedule.expected_amount),
        paid_amount: 0, status: 'unpaid',
        recorded_by: session.user_id,
        created_at: new Date().toISOString(),
        due_date: kind === 'weekly' ? weekDueDate(period) : monthDueDate(period),
        allocation_mode: schedule.allocation_mode,
        allocation_emergency_amount: schedule.allocation_emergency_amount,
        allocation_total_amount: schedule.allocation_total_amount
      });
      created++;
    });
    Audit_append(session.user_id, group_id, 'CONTRIB_GENERATE', kind + ':' + created);
    return { ok: true, created };
  });
}

function Contributions_pay(session, { contribution_id, paid_amount, method, reference, payment_date }) {
  requireRole(session, ['super_admin', 'group_admin', 'treasurer']);
  const amt = Number(paid_amount);
  if (!Number.isFinite(amt) || amt <= 0) throw new Error('Amount must be > 0');
  const paymentDate = payment_date || new Date().toISOString().slice(0, 10);
  if (isNaN(new Date(paymentDate).getTime())) throw new Error('Valid payment date required');
  // find contribution in either sheet
  let target = null;
  for (const name of ['Weekly_Contributions', 'Monthly_Contributions']) {
    const found = rows(name).find(r => r.contribution_id === contribution_id);
    if (found) { target = { name, row: found }; break; }
  }
  if (!target) throw new Error('Contribution not found');
  assertGroup(session, target.row.group_id);
  return withLock(() => {
    const current = findRecord(target.name, 'contribution_id', contribution_id);
    if (!current) throw new Error('Contribution not found');
    if (!isActiveLedgerEntry(current)) throw new Error('Voided or reversed contributions cannot receive payments');
    const membership = current.membership_id
      ? findRecord('Fund_Membership', 'membership_id', current.membership_id) : null;
    if (target.name === 'Monthly_Contributions' && membership &&
        membership.fund_type === 'emergency' &&
        membership.contributor_category === 'other' &&
        memberHadSharesByMonthEnd(current.group_id, current.member_id, current.contribution_period)) {
      throw new Error('Share members contribute to Emergency through their weekly payment, not a separate monthly schedule');
    }
    const newPaid = Number(current.paid_amount) + amt;
    const status = newPaid >= Number(current.expected_amount) ? 'paid'
                 : newPaid > 0 ? 'partial' : 'unpaid';
    const allocation = contributionAllocation(current, amt);
    const paymentId = uuid('CP-');
    append('Contribution_Payments', {
      payment_id: paymentId,
      group_id: current.group_id,
      contribution_id,
      member_id: current.member_id,
      amount_paid: amt,
      emergency_amount: allocation.emergency,
      operations_amount: allocation.operations,
      payment_date: paymentDate,
      payment_method: method || 'cash',
      reference: reference || '',
      status: 'active',
      recorded_by: session.user_id,
      created_at: new Date().toISOString()
    });
    const lastPayment = rows('Contribution_Payments')
      .filter(payment => payment.contribution_id === contribution_id &&
        isActiveLedgerEntry(payment))
      .sort((a, b) => String(b.payment_date).localeCompare(String(a.payment_date)))[0];
    updateRow(target.name, 'contribution_id', contribution_id, {
      paid_amount: newPaid,
      payment_date: lastPayment.payment_date,
      payment_method: lastPayment.payment_method,
      reference: lastPayment.reference || '',
      status,
      allocation_mode: current.allocation_mode || 'ledger'
    });
    Audit_append(session.user_id, target.row.group_id, 'CONTRIB_PAY', paymentId);
    return { ok: true, payment_id: paymentId, paid_amount: newPaid, status };
  });
}

function contributionAllocation(contribution, amount) {
  if (contribution.allocation_mode === 'split') {
    const settings = groupFinancialSettings(contribution.group_id);
    const total = Number(contribution.allocation_total_amount) || settings.weekly_total;
    const emergencyAmount = Number(contribution.allocation_emergency_amount);
    const configuredEmergency = Number.isFinite(emergencyAmount)
      ? emergencyAmount : settings.weekly_emergency_amount;
    const previousEmergency = rows('Contribution_Payments')
      .filter(payment => payment.contribution_id === contribution.contribution_id &&
        isActiveLedgerEntry(payment))
      .reduce((sum, payment) => sum + Number(payment.emergency_amount), 0);
    const targetEmergency = Math.round(
      (Number(contribution.paid_amount) + amount) *
      configuredEmergency / total * 100) / 100;
    const emergency = Math.round((targetEmergency - previousEmergency) * 100) / 100;
    return { emergency, operations: amount - emergency };
  }
  if (contribution.allocation_mode === 'emergency') {
    return { emergency: amount, operations: 0 };
  }
  const membership = findRecord('Fund_Membership', 'membership_id', contribution.membership_id);
  if (membership && membership.fund_type === 'emergency') {
    return { emergency: amount, operations: 0 };
  }
  if (membership && membership.fund_type === 'operations') {
    return { emergency: 0, operations: amount };
  }
  throw new Error('Contribution fund allocation could not be determined');
}

function Contributions_paymentsList(session, { group_id }) {
  assertGroup(session, group_id);
  const payments = rows('Contribution_Payments')
    .filter(payment => payment.group_id === group_id)
    .sort((a, b) => String(b.payment_date).localeCompare(String(a.payment_date)));
  return { ok: true, payments };
}

function Contributions_reversePayment(session, { group_id, payment_id }) {
  requireRole(session, ['super_admin', 'group_admin']);
  assertGroup(session, group_id);
  const payment = findRecord('Contribution_Payments', 'payment_id', payment_id);
  if (!payment || payment.group_id !== group_id) throw new Error('Payment not found');
  return withLock(() => {
    const currentPayment = findRecord('Contribution_Payments', 'payment_id', payment_id);
    if (!currentPayment || currentPayment.group_id !== group_id) throw new Error('Payment not found');
    if (!isActiveLedgerEntry(currentPayment)) throw new Error('Payment is already reversed');
    let target = null;
    for (const name of ['Weekly_Contributions', 'Monthly_Contributions']) {
      const schedule = findRecord(name, 'contribution_id', currentPayment.contribution_id);
      if (schedule) { target = { name, schedule }; break; }
    }
    if (!target || !isActiveLedgerEntry(target.schedule)) {
      throw new Error('The contribution schedule is no longer active');
    }
    updateRow('Contribution_Payments', 'payment_id', payment_id, { status: 'reversed' });
    const remaining = Math.max(0,
      Number(target.schedule.paid_amount) - Number(currentPayment.amount_paid));
    const status = remaining >= Number(target.schedule.expected_amount) ? 'paid'
      : remaining > 0 ? 'partial' : 'unpaid';
    const lastPayment = rows('Contribution_Payments')
      .filter(p => p.contribution_id === currentPayment.contribution_id &&
        isActiveLedgerEntry(p))
      .sort((a, b) => String(b.payment_date).localeCompare(String(a.payment_date)))[0];
    updateRow(target.name, 'contribution_id', currentPayment.contribution_id, {
      paid_amount: remaining,
      payment_date: lastPayment ? lastPayment.payment_date : '',
      payment_method: lastPayment ? lastPayment.payment_method : '',
      reference: lastPayment ? lastPayment.reference : '',
      status
    });
    Audit_append(session.user_id, group_id, 'CONTRIB_PAYMENT_REVERSE', payment_id);
    return { ok: true };
  });
}

function Contributions_update(session, { contribution_id, expected_amount }) {
  requireRole(session, ['super_admin', 'group_admin', 'treasurer']);
  const amount = Number(expected_amount);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('Expected amount must be greater than zero');
  let target = null;
  for (const name of ['Weekly_Contributions', 'Monthly_Contributions']) {
    const found = findRecord(name, 'contribution_id', contribution_id);
    if (found) { target = { name, row: found }; break; }
  }
  if (!target) throw new Error('Contribution not found');
  assertGroup(session, target.row.group_id);
  return withLock(() => {
    const current = findRecord(target.name, 'contribution_id', contribution_id);
    if (!current) throw new Error('Contribution not found');
    if (!isActiveLedgerEntry(current) || Number(current.paid_amount) > 0) {
      throw new Error('Only unpaid, active schedules can be edited');
    }
    updateRow(target.name, 'contribution_id', contribution_id, { expected_amount: amount });
    Audit_append(session.user_id, target.row.group_id, 'CONTRIB_UPDATE', contribution_id);
    return { ok: true };
  });
}

function Contributions_void(session, { contribution_id }) {
  requireRole(session, ['super_admin', 'group_admin']);
  let target = null;
  for (const name of ['Weekly_Contributions', 'Monthly_Contributions']) {
    const found = findRecord(name, 'contribution_id', contribution_id);
    if (found) { target = { name, row: found }; break; }
  }
  if (!target) throw new Error('Contribution not found');
  assertGroup(session, target.row.group_id);
  return withLock(() => {
    const current = findRecord(target.name, 'contribution_id', contribution_id);
    if (!current) throw new Error('Contribution not found');
    if (!isActiveLedgerEntry(current)) throw new Error('Contribution is already void or reversed');
    if (Number(current.paid_amount) > 0) throw new Error('Paid contributions cannot be voided');
    updateRow(target.name, 'contribution_id', contribution_id, { status: 'void' });
    Audit_append(session.user_id, target.row.group_id, 'CONTRIB_VOID', contribution_id);
    return { ok: true };
  });
}

function Contributions_reverse(session, { contribution_id }) {
  requireRole(session, ['super_admin', 'group_admin']);
  let target = null;
  for (const name of ['Weekly_Contributions', 'Monthly_Contributions']) {
    const found = findRecord(name, 'contribution_id', contribution_id);
    if (found) { target = { name, row: found }; break; }
  }
  if (!target) throw new Error('Contribution not found');
  assertGroup(session, target.row.group_id);
  return withLock(() => {
    const current = findRecord(target.name, 'contribution_id', contribution_id);
    if (!current) throw new Error('Contribution not found');
    if (!isActiveLedgerEntry(current)) throw new Error('Contribution is already void or reversed');
    if (Number(current.paid_amount) <= 0) throw new Error('Unpaid schedules should be voided instead');
    updateRow(target.name, 'contribution_id', contribution_id, { status: 'reversed' });
    rows('Contribution_Payments').filter(payment =>
      payment.contribution_id === contribution_id && isActiveLedgerEntry(payment))
      .forEach(payment => updateRow('Contribution_Payments', 'payment_id',
        payment.payment_id, { status: 'reversed' }));
    Audit_append(session.user_id, current.group_id, 'CONTRIB_REVERSE', contribution_id);
    return { ok: true };
  });
}

function expectedPeriod(group_id, kind, period) {
  return rows(contribSheet(kind))
    .filter(c => c.group_id === group_id && c.contribution_period === period &&
      isActiveLedgerEntry(c))
    .reduce((s, c) => s + Number(c.expected_amount), 0);
}
function collectedPeriod(group_id, kind, period) {
  return rows(contribSheet(kind))
    .filter(c => c.group_id === group_id && c.contribution_period === period &&
      isActiveLedgerEntry(c))
    .reduce((s, c) => s + Number(c.paid_amount), 0);
}