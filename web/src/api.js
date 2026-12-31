export async function api(method, url, body) {
  const form = body instanceof FormData;
  let res;
  try {
    res = await fetch(`/api${url}`, {
      method,
      headers: { 'X-App': 'iccc', ...(body && !form ? { 'Content-Type': 'application/json' } : {}) },
      body: form ? body : body && JSON.stringify(body),
    });
  } catch {
    throw new Error('The app cannot be reached. Check the connection and try again.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = new Error(data.error || 'Something went wrong. Please try again.');
    e.status = res.status;
    if (res.status === 401 && url !== '/login') window.dispatchEvent(new Event('signed-out'));
    throw e;
  }
  return data;
}
export const get = (url) => api('GET', url);

export const day = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
export const dayTime = (d) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
export const num = (n) => n.toLocaleString('en-IN', { maximumFractionDigits: 4 });
