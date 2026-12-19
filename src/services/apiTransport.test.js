import { waitFor } from '@testing-library/react';
import { apiFetch, resetApiTransportForTests } from './apiTransport';

jest.mock('./authService', () => ({
  API_BASE: 'https://api.example.com/',
  getCookie: () => JSON.stringify({ accessToken: 'api-token' })
}));

class MockWebSocket {
  static instances = [];

  constructor(url) {
    this.url = url;
    this.readyState = MockWebSocket.CONNECTING;
    this.sent = [];
    MockWebSocket.instances.push(this);
  }

  open() {
    this.readyState = MockWebSocket.OPEN;
    this.onopen?.();
  }

  send(value) {
    this.sent.push(value);
  }

  respond(message) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }

  close() {
    this.readyState = MockWebSocket.CLOSED;
    this.onclose?.();
  }
}
MockWebSocket.CONNECTING = 0;
MockWebSocket.OPEN = 1;
MockWebSocket.CLOSED = 3;

describe('shared WebSocket API transport', () => {
  let originalWebSocket;
  let originalFormData;

  beforeEach(() => {
    originalWebSocket = global.WebSocket;
    originalFormData = global.FormData;
    MockWebSocket.instances = [];
    global.WebSocket = MockWebSocket;
    global.fetch = jest.fn();
  });

  afterEach(() => {
    resetApiTransportForTests();
    global.WebSocket = originalWebSocket;
    global.FormData = originalFormData;
    jest.restoreAllMocks();
  });

  test('sends an authenticated request envelope and returns its HTTP response', async () => {
    const request = apiFetch('https://api.example.com/contest/?page=2&status=Running', {
      method: 'POST',
      headers: { Authorization: 'Bearer supplied-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Weekly', contest_format: 'OI' })
    });

    const socket = MockWebSocket.instances[0];
    expect(socket.url).toBe('wss://api.example.com/ws/api/');
    socket.open();
    await new Promise((resolve) => setTimeout(resolve, 0));
    const envelope = JSON.parse(socket.sent[0]);
    expect(envelope).toEqual(expect.objectContaining({
      method: 'POST',
      path: '/contest/',
      query: { page: '2', status: 'Running' },
      headers: expect.arrayContaining([
        ['authorization', 'Bearer supplied-token'],
        ['content-type', 'application/json']
      ]),
      body: { title: 'Weekly', contest_format: 'OI' }
    }));

    socket.respond({
      id: envelope.id,
      status: 201,
      headers: [['content-type', 'application/json'], ['x-request-id', 'req-4']],
      body: { id: 4 }
    });
    const response = await request;
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ id: 4 });
    expect(response.headers.get('x-request-id')).toBe('req-4');
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('preserves authenticated request headers and unauthorized response status', async () => {
    const request = apiFetch('https://api.example.com/messages/unread-count/', {
      headers: { Authorization: 'Bearer profile-token' }
    });
    const socket = MockWebSocket.instances[0];
    socket.open();
    await waitFor(() => expect(socket.sent).toHaveLength(1));
    const envelope = JSON.parse(socket.sent[0]);
    expect(envelope.headers).toContainEqual(['authorization', 'Bearer profile-token']);

    socket.respond({
      id: envelope.id,
      status: 401,
      headers: [['content-type', 'application/json']],
      body: { detail: 'Authentication credentials were not provided.' }
    });
    const response = await request;
    expect(response.status).toBe(401);
    expect(response.ok).toBe(false);
    expect(await response.json()).toEqual({ detail: 'Authentication credentials were not provided.' });
  });

  test('falls back to REST only when WebSocket is unavailable before sending', async () => {
    global.WebSocket = undefined;
    global.fetch.mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => '{"results":[]}'
    });

    const response = await apiFetch('https://api.example.com/teams/');
    expect(await response.text()).toBe('{"results":[]}');
    expect(global.fetch).toHaveBeenCalledWith('https://api.example.com/teams/', {});
  });

  test('does not retry a request through REST after it has been sent', async () => {
    const request = apiFetch('https://api.example.com/teams/', { method: 'POST', body: '{}' });
    const socket = MockWebSocket.instances[0];
    socket.open();
    await new Promise((resolve) => setTimeout(resolve, 0));
    socket.close();

    await expect(request).rejects.toThrow('WebSocket connection closed before the request completed');
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('encodes multipart files using the documented descriptor shape', async () => {
    class MockFormData {
      values = [];
      append(name, value) { this.values.push([name, value]); }
      entries() { return this.values[Symbol.iterator](); }
    }
    global.FormData = MockFormData;
    const file = new Blob(['zip-data'], { type: 'application/zip' });
    Object.defineProperty(file, 'name', { value: 'cases.zip' });
    const form = new MockFormData();
    form.append('title', 'ZIP problem');
    form.append('test_case_file', file);

    const request = apiFetch('https://api.example.com/teams/3/problems/add/', {
      method: 'POST',
      headers: { Authorization: 'Bearer supplied-token' },
      body: form
    });
    const socket = MockWebSocket.instances[0];
    socket.open();
    await waitFor(() => expect(socket.sent).toHaveLength(1));
    const envelope = JSON.parse(socket.sent[0]);

    expect(envelope.headers).toContainEqual(['content-type', 'multipart/form-data']);
    expect(envelope.body).toEqual({
      title: 'ZIP problem',
      test_case_file: {
        filename: 'cases.zip',
        content_type: 'application/zip',
        base64: 'emlwLWRhdGE='
      }
    });
    socket.respond({ id: envelope.id, status: 201, body: { id: 12 } });
    await expect(request).resolves.toMatchObject({ status: 201 });
  });
});
