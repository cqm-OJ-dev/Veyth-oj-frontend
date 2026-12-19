import { API_BASE, getCookie } from './authService';
import { apiFetch } from './apiTransport';

const API_ROOT = API_BASE.replace(/\/+$/, '');
const API_ORIGIN = new URL(API_ROOT).origin;

function authHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  const cookie = getCookie('user');
  if (!cookie) return headers;

  try {
    const user = JSON.parse(cookie);
    if (user?.accessToken) headers.Authorization = `Bearer ${user.accessToken}`;
  } catch {
    throw new Error('Could not read the current user credentials.');
  }
  return headers;
}

async function request(path, options = {}) {
  let url;
  try {
    const parsedUrl = new URL(path, `${API_ROOT}/`);
    if (parsedUrl.origin !== API_ORIGIN) throw new Error('Invalid message pagination URL');
    url = parsedUrl.toString();
  } catch (error) {
    if (error.message === 'Invalid message pagination URL') throw error;
    throw new Error('Invalid message API URL');
  }

  const response = await apiFetch(url, {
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

const jsonOptions = (method, body) => ({
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) })
});

export function listConversations({ pageUrl } = {}) {
  return request(pageUrl || '/messages/');
}

export function sendPrivateMessage(recipient, body, recipientType = 'id') {
  const recipientFields = recipientType === 'username'
    ? { recipient_username: String(recipient).trim() }
    : { recipient_id: Number(recipient) };
  return request('/messages/send/', jsonOptions('POST', {
    ...recipientFields,
    body
  }));
}

export function listConversationMessages(conversationId, { pageUrl } = {}) {
  return request(pageUrl || `/messages/conversations/${conversationId}/`);
}

export function markConversationRead(conversationId) {
  return request(`/messages/conversations/${conversationId}/read/`, jsonOptions('POST', {}));
}

export function getUnreadMessageCount() {
  return request('/messages/unread-count/');
}

export function listGroups({ pageUrl } = {}) {
  return request(pageUrl || '/messages/groups/');
}

export function getGroup(groupId) {
  return request(`/messages/groups/${groupId}/`);
}

export function createGroup(group) {
  return request('/messages/groups/', jsonOptions('POST', group));
}

export function updateGroup(groupId, updates) {
  return request(`/messages/groups/${groupId}/`, jsonOptions('PATCH', updates));
}

export function deleteGroup(groupId) {
  return request(`/messages/groups/${groupId}/`, jsonOptions('DELETE'));
}

export function addGroupMember(groupId, member) {
  return request(`/messages/groups/${groupId}/members/`, jsonOptions('POST', member));
}

export function removeGroupMember(groupId, member) {
  return request(`/messages/groups/${groupId}/members/`, jsonOptions('DELETE', member));
}

export function leaveGroup(groupId) {
  return request(`/messages/groups/${groupId}/leave/`, jsonOptions('POST', {}));
}

export function listGroupMessages(groupId, { pageUrl } = {}) {
  return request(pageUrl || `/messages/groups/${groupId}/messages/`);
}

export function sendGroupMessage(groupId, body) {
  return request(`/messages/groups/${groupId}/messages/`, jsonOptions('POST', { body }));
}

export function markGroupRead(groupId) {
  return request(`/messages/groups/${groupId}/read/`, jsonOptions('POST', {}));
}

export function getUnreadGroupMessageCount() {
  return request('/messages/groups/unread-count/');
}
