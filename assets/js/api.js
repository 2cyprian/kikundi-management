const API_CONFIG_URL = new URL('./config.js', document.currentScript.src).href;
let apiConfigPromise;

function loadApiConfig() {
  if (!apiConfigPromise) {
    apiConfigPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = API_CONFIG_URL;
      script.onload = () => resolve(window.KIKUNDI_CONFIG);
      script.onerror = () => reject(new Error('API config missing. Run npm run build:config before serving the app.'));
      document.head.appendChild(script);
    });
  }
  return apiConfigPromise;
}

async function api(action, payload = {}) {
  const config = await loadApiConfig();
  if (!config || !config.googleScriptUrl || !config.deploymentId) {
    throw new Error('API config must define GOOGLE_SCRIPT_URL and DEPLOYMENT_ID.');
  }
  const apiUrl = new URL(config.googleScriptUrl);
  apiUrl.searchParams.set('deployment', config.deploymentId);
  const token = localStorage.getItem('kikundi_token');
  const res = await fetch(apiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },   // avoids CORS preflight
    body: JSON.stringify({ action, payload, token })
  });
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || 'API error');
  return data;
}