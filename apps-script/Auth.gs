function hashPassword(pw, salt) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, pw + salt)
    .map(b => ('0' + ((b) & 0xFF).toString(16)).slice(-2)).join('');
}

function hmac(data) {
  return Utilities.computeHmacSha256Signature(data, prop('SESSION_SECRET'))
    .map(b => ('0' + ((b) & 0xFF).toString(16)).slice(-2)).join('');
}

function createToken(payload) {
  const encoded = Utilities.base64EncodeWebSafe(JSON.stringify(payload));
  return encoded + '.' + hmac(encoded);
}

function Auth_verify(token) {
  if (!token) throw new Error('Not authenticated');
  const parts = token.split('.');
  if (parts.length !== 2) throw new Error('Invalid token');
  const [encoded, sig] = parts;
  if (hmac(encoded) !== sig) throw new Error('Invalid token');
  const payload = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(encoded)).getDataAsString());
  if (!payload.exp || payload.exp < Date.now()) throw new Error('Session expired');
  return payload;
}

function Auth_login({ email, password }) {
  if (!email || !password) throw new Error('Email and password required');
  const users = rows('Users');
  const u = users.find(x => x.email === email && x.status === 'active');
  if (!u) throw new Error('Invalid credentials');
  if (hashPassword(password, prop('SESSION_SECRET')) !== u.password_hash)
    throw new Error('Invalid credentials');
  const token = createToken({
    user_id: u.user_id, email: u.email, role: u.role, group_id: u.group_id,
    exp: Date.now() + CFG.TOKEN_TTL_MS
  });
  Audit_append(u.user_id, u.group_id, 'LOGIN', 'success');
  return { ok: true, token, user: {
    user_id: u.user_id, email: u.email, role: u.role, group_id: u.group_id
  }};
}

/* Permission helpers */
function requireRole(session, roles) {
  if (!roles.includes(session.role)) throw new Error('Forbidden');
}
function assertGroup(session, groupId) {
  if (session.role !== 'super_admin' && session.group_id !== groupId)
    throw new Error('Cross-group access denied');
}