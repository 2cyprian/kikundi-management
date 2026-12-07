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