const apiBase = process.env.REACT_APP_API_BASE_URL || '/api';

export async function api(path, options = {}) {
  const response = await fetch(`${apiBase}${path}`, {
    credentials: 'include',
    headers: options.body ? { 'Content-Type': 'application/json' } : undefined,
    ...options,
  });
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(data?.error?.message || 'Request failed. Please try again.');
    error.status = response.status;
    throw error;
  }
  return data;
}
