import { API_BASE, getCookie } from './authService';
import { apiFetch } from './apiTransport';

function authHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  const userCookie = getCookie('user');
  if (!userCookie) return headers;

  try {
    const user = JSON.parse(userCookie);
    if (user?.accessToken) headers.Authorization = `Bearer ${user.accessToken}`;
  } catch (error) {
    throw new Error('Could not read the current user credentials.');
  }
  return headers;
}

async function request(path, options = {}) {
  const apiRoot = API_BASE.replace(/\/+$/, '');
  const response = await apiFetch(`${apiRoot}${path}`, {
    ...options,
    headers: {
      ...authHeaders(),
      ...(options.headers || {})
    }
  });

  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!response.ok) {
    const message = data?.detail || data?.error || data?.message || `HTTP ${response.status}`;
    const error = new Error(typeof message === 'string' ? message : JSON.stringify(message));
    error.status = response.status;
    error.data = data;
    throw error;
  }
  return data;
}

export function getCurrentProfile() {
  return request('/api/me/profile/');
}

export function updateCurrentProfile(profile) {
  return request('/api/me/profile/', {
    method: 'PATCH',
    body: JSON.stringify(profile)
  });
}

export function getCurrentSettings() {
  return request('/api/me/settings/');
}

export function updateCurrentSettings(settings) {
  return request('/api/me/settings/', {
    method: 'PATCH',
    body: JSON.stringify(settings)
  });
}
