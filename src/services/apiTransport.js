import { API_BASE } from './authService';

const MAX_MESSAGE_BYTES = 10 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 30000;
let socketPromise = null;
let activeSocket = null;
let requestSequence = 0;
const pendingRequests = new Map();

function websocketUrl() {
  const apiUrl = new URL(API_BASE);
  apiUrl.protocol = apiUrl.protocol === 'https:' ? 'wss:' : 'ws:';
  apiUrl.pathname = '/ws/api/';
  apiUrl.search = '';
  apiUrl.hash = '';
  return apiUrl.toString();
}

function encodedSize(value) {
  return new Blob([value]).size;
}

function base64FromBytes(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }
  return btoa(binary);
}

function readBlobBytes(blob) {
  if (typeof blob.arrayBuffer === 'function') return blob.arrayBuffer();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error('Could not read the uploaded file.'));
    reader.readAsArrayBuffer(blob);
  });
}

async function serializeBody(body, contentType = '') {
  if (body == null) return body;

  if (typeof FormData !== 'undefined' && body instanceof FormData) {
    const fields = {};
    for (const [name, value] of body.entries()) {
      if (typeof value === 'string') {
        fields[name] = value;
      } else {
        const bytes = new Uint8Array(await readBlobBytes(value));
        fields[name] = {
          filename: value.name || 'upload.bin',
          content_type: value.type || 'application/octet-stream',
          base64: base64FromBytes(bytes)
        };
      }
    }
    return fields;
  }

  if (typeof body === 'string' && contentType.toLowerCase().includes('application/json')) {
    try {
      return JSON.parse(body);
    } catch {
      return body;
    }
  }
  return body;
}

function rejectSocketRequests(socket, error) {
  pendingRequests.forEach((pending, id) => {
    if (pending.socket !== socket) return;
    clearTimeout(pending.timer);
    pendingRequests.delete(id);
    pending.reject(error);
  });
}

function createResponse(message) {
  const status = Number(message.status) || 200;
  const headers = new Headers(message.headers || {});
  let body;

  if (typeof message.body_base64 === 'string') {
    const binary = atob(message.body_base64);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    body = new Blob([bytes], { type: headers.get('content-type') || '' });
  } else if (typeof message.body === 'string') {
    body = message.body;
  } else if (message.body == null) {
    body = '';
  } else {
    body = JSON.stringify(message.body);
    if (!headers.has('content-type')) headers.set('content-type', 'application/json');
  }

  const responseBody = body;
  return {
    status,
    ok: status >= 200 && status < 300,
    headers,
    text: async () => (responseBody instanceof Blob ? responseBody.text() : responseBody),
    json: async () => JSON.parse(responseBody instanceof Blob ? await responseBody.text() : responseBody),
    blob: async () => (responseBody instanceof Blob
      ? responseBody
      : new Blob([responseBody], { type: headers.get('content-type') || '' }))
  };
}

function clearSocket(socket) {
  if (activeSocket === socket) {
    activeSocket = null;
    socketPromise = null;
  }
  if (socket && socket.readyState === WebSocket.OPEN) socket.close();
}

function connect() {
  if (typeof WebSocket === 'undefined') {
    return Promise.reject(Object.assign(new Error('WebSocket is unavailable'), { beforeSend: true }));
  }
  if (socketPromise) return socketPromise;

  socketPromise = new Promise((resolve, reject) => {
    let socket;
    let settled = false;
    let connectTimer;
    try {
      socket = new WebSocket(websocketUrl());
      activeSocket = socket;
    } catch (error) {
      socketPromise = null;
      reject(Object.assign(error, { beforeSend: true }));
      return;
    }

    connectTimer = setTimeout(() => {
      if (settled) return;
      settled = true;
      clearSocket(socket);
      reject(Object.assign(new Error('WebSocket connection timed out'), { beforeSend: true }));
    }, 8000);

    socket.onopen = () => {
      if (settled) return;
      settled = true;
      clearTimeout(connectTimer);
      resolve(socket);
    };
    socket.onmessage = (event) => {
      let message;
      try {
        message = JSON.parse(event.data);
      } catch {
        return;
      }
      const pending = pendingRequests.get(String(message.id));
      if (!pending) return;
      clearTimeout(pending.timer);
      pendingRequests.delete(String(message.id));
      pending.resolve(createResponse(message));
    };
    socket.onerror = () => {
      if (!settled) {
        settled = true;
        clearTimeout(connectTimer);
        if (activeSocket === socket) {
          activeSocket = null;
          socketPromise = null;
        }
        reject(Object.assign(new Error('WebSocket connection failed'), { beforeSend: true }));
      } else {
        if (activeSocket === socket) {
          activeSocket = null;
          socketPromise = null;
        }
        rejectSocketRequests(socket, new Error('WebSocket failed before the request completed'));
      }
    };
    socket.onclose = () => {
      if (!settled) {
        settled = true;
        clearTimeout(connectTimer);
        if (activeSocket === socket) {
          activeSocket = null;
          socketPromise = null;
        }
        reject(Object.assign(new Error('WebSocket connection closed before opening'), { beforeSend: true }));
      } else {
        if (activeSocket === socket) {
          activeSocket = null;
          socketPromise = null;
        }
        rejectSocketRequests(socket, new Error('WebSocket connection closed before the request completed'));
      }
    };
  });
  const pendingConnection = socketPromise;
  pendingConnection.catch(() => {
    if (socketPromise === pendingConnection) socketPromise = null;
  });
  return socketPromise;
}

function requestPath(url) {
  const parsed = new URL(url, API_BASE);
  const base = new URL(API_BASE);
  if (parsed.origin !== base.origin) throw new Error('API WebSocket requests must target the configured API host.');
  return `${parsed.pathname}${parsed.search}`;
}

async function requestOverSocket(url, options = {}) {
  const path = requestPath(url);
  const socket = await connect();
  const requestId = `web-${Date.now()}-${++requestSequence}`;
  const headers = new Headers(options.headers || {});
  const contentType = headers.get('content-type') || '';
  const body = await serializeBody(options.body, contentType);
  if (typeof FormData !== 'undefined' && options.body instanceof FormData) {
    headers.set('content-type', 'multipart/form-data');
  }
  const envelope = {
    id: requestId,
    method: String(options.method || 'GET').toUpperCase(),
    path: new URL(path, API_BASE).pathname,
    query: Object.fromEntries(new URLSearchParams(new URL(path, API_BASE).search)),
    headers: Object.fromEntries(headers.entries()),
    ...(body == null || body === '' ? {} : { body })
  };
  const serialized = JSON.stringify(envelope);
  if (encodedSize(serialized) > MAX_MESSAGE_BYTES) throw new Error('API request exceeds the 10 MiB WebSocket limit.');

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingRequests.delete(requestId);
      reject(new Error('WebSocket API request timed out; the server may have processed it.'));
    }, REQUEST_TIMEOUT_MS);
    pendingRequests.set(requestId, { resolve, reject, timer, socket });
    try {
      socket.send(serialized);
    } catch (error) {
      clearTimeout(timer);
      pendingRequests.delete(requestId);
      reject(error);
    }
  });
}

export async function apiFetch(url, options = {}) {
  try {
    return await requestOverSocket(url, options);
  } catch (error) {
    if (!error.beforeSend) throw error;
    return fetch(url, options);
  }
}

export function resetApiTransportForTests() {
  if (typeof WebSocket !== 'undefined' && socketPromise) {
    socketPromise.then((socket) => socket.close()).catch(() => {});
  }
  pendingRequests.forEach((pending) => {
    clearTimeout(pending.timer);
    pending.reject(new Error('API transport reset'));
  });
  pendingRequests.clear();
  socketPromise = null;
  activeSocket = null;
  requestSequence = 0;
}

export default apiFetch;
