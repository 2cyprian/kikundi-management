function saveSession(token, user) {
  localStorage.setItem('kikundi_token', token);
  localStorage.setItem('kikundi_user', JSON.stringify(user));
}
function currentUser() {
  try { return JSON.parse(localStorage.getItem('kikundi_user') || 'null'); }
  catch { return null; }
}
function requireSession() {
  const u = currentUser();
  if (!u || !localStorage.getItem('kikundi_token')) {
    location.href = 'login.html';
    return null;
  }
  return u;
}
function logout() {
  localStorage.removeItem('kikundi_token');
  localStorage.removeItem('kikundi_user');
  location.href = 'login.html';
}