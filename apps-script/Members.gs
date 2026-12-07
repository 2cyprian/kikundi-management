function Members_list(session, { group_id }) {
  assertGroup(session, group_id);
  const members = rows('Members').filter(m => m.group_id === group_id);
  return { ok: true, members };
}

function Members_create(session, data) {
  requireRole(session, ['super_admin', 'group_admin', 'treasurer']);
  assertGroup(session, data.group_id);
  if (!data.full_name) throw new Error('Full name required');
  if (!data.phone) throw new Error('Phone required');
  return withLock(() => {
    const id = uuid('M-');
    append('Members', {
      member_id: id, group_id: data.group_id,
      full_name: data.full_name, phone: data.phone,
      registration_date: data.registration_date || new Date().toISOString().slice(0, 10),
      status: 'active', notes: data.notes || ''
    });
    Audit_append(session.user_id, data.group_id, 'MEMBER_CREATE', id);
    return { ok: true, member_id: id };
  });
}

function Members_update(session, data) {
  requireRole(session, ['super_admin', 'group_admin', 'treasurer']);
  assertGroup(session, data.group_id);
  const member = findRecord('Members', 'member_id', data.member_id);
  if (!member || member.group_id !== data.group_id) throw new Error('Member not found');
  if (!String(data.full_name || '').trim()) throw new Error('Full name required');
  if (!String(data.phone || '').trim()) throw new Error('Phone required');
  return withLock(() => {
    updateRow('Members', 'member_id', data.member_id, {
      full_name: String(data.full_name).trim(),
      phone: String(data.phone).trim(),
      registration_date: data.registration_date || member.registration_date,
      notes: data.notes || ''
    });
    Audit_append(session.user_id, data.group_id, 'MEMBER_UPDATE', data.member_id);
    return { ok: true };
  });
}

function Members_deactivate(session, { group_id, member_id }) {
  requireRole(session, ['super_admin', 'group_admin']);
  assertGroup(session, group_id);
  const member = findRecord('Members', 'member_id', member_id);
  if (!member || member.group_id !== group_id) throw new Error('Member not found');
  if (member.status !== 'active') throw new Error('Member is not active');
  const endDate = new Date().toISOString().slice(0, 10);
  return withLock(() => {
    const current = findRecord('Members', 'member_id', member_id);
    if (!current || current.group_id !== group_id) throw new Error('Member not found');
    if (current.status !== 'active') throw new Error('Member is not active');
    updateRow('Members', 'member_id', member_id, { status: 'inactive' });
    rows('Fund_Membership')
      .filter(m => m.group_id === group_id && m.member_id === member_id && m.status === 'active')
      .forEach(m => updateRow('Fund_Membership', 'membership_id', m.membership_id, {
        status: 'ended', end_date: endDate
      }));
    Audit_append(session.user_id, group_id, 'MEMBER_DEACTIVATE', member_id);
    return { ok: true };
  });
}