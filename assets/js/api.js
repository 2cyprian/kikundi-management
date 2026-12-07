const API_URL = `${process.env.GOOGLE_SCRIPT_URL}?deployment=${process.env.DEPLOYMENT_ID}`;

async function api(action, payload = {}) {
  const token = localStorage.getItem('kikundi_token');
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },   // avoids CORS preflight
    body: JSON.stringify({ action, payload, token })
  });
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || 'API error');
  return data;
}