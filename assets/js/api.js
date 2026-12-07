const API_CONFIG_URL = new URL('./config.js', document.currentScript.src).href;
let apiConfigPromise;
let apiPendingRequests = 0;
let apiLoaderTimer = null;

function showApiLoader() {
  if (document.getElementById('api-loader')) return;
  const loader = document.createElement('dialog');
  loader.id = 'api-loader';
  loader.className = 'api-loader';
  loader.setAttribute('role', 'status');
  loader.setAttribute('aria-live', 'polite');
  loader.innerHTML = '<div class="api-loader-card"><span class="api-spinner" aria-hidden="true"></span><span>Loading...</span></div>';
  loader.addEventListener('cancel', event => event.preventDefault());
  document.body.appendChild(loader);
  loader.showModal();
}

function beginApiRequest() {
  apiPendingRequests++;
  if (apiPendingRequests === 1) {
    apiLoaderTimer = setTimeout(showApiLoader, 250);
  }
  let finished = false;
  return () => {
    if (finished) return;
    finished = true;
    apiPendingRequests = Math.max(0, apiPendingRequests - 1);
    if (apiPendingRequests === 0) {
      clearTimeout(apiLoaderTimer);
      apiLoaderTimer = null;
      const loader = document.getElementById('api-loader');
      if (loader) {
        if (loader.open) loader.close();
        loader.remove();
      }
    }
  };
}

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
  const finishLoading = beginApiRequest();
  try {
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
  } finally {
    finishLoading();
  }
}