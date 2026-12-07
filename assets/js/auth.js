const LOGIN_URL = new URL('../../modules/auth/login.html', document.currentScript.src).href;

function saveSession(token, user) {
  localStorage.setItem('kikundi_token', token);
  localStorage.setItem('kikundi_user', JSON.stringify(user));
}
function currentUser() {
  try { return JSON.parse(localStorage.getItem('kikundi_user') || 'null'); }
  catch { return null; }
}
function currentGroup() {
  const user = currentUser();
  return localStorage.getItem('kikundi_group') || (user && user.group_id) || '';
}
function setCurrentGroup(id) {
  localStorage.setItem('kikundi_group', id);
}
function requireSession() {
  const u = currentUser();
  if (!u || !localStorage.getItem('kikundi_token')) {
    location.href = LOGIN_URL;
    return null;
  }
  return u;
}
function logout() {
  localStorage.removeItem('kikundi_token');
  localStorage.removeItem('kikundi_user');
  location.href = LOGIN_URL;
}