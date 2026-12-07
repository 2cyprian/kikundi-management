function Audit_append(userId, groupId, action, details) {
  append('Audit_Logs', {
    log_id: uuid('LOG-'),
    timestamp: new Date().toISOString(),
    user_id: userId, group_id: groupId,
    action, details: typeof details === 'string' ? details : JSON.stringify(details)
  });
}

function Audit_list(session, { group_id }) {
  assertGroup(session, group_id);
  const logs = rows('Audit_Logs')
    .filter(l => l.group_id === group_id)
    .sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1))
    .slice(0, 500);
  return { ok: true, logs };
}