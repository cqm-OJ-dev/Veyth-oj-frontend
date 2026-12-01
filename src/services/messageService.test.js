import {
  getUnreadMessageCount,
  listConversationMessages,
  listConversations,
  markConversationRead,
  sendPrivateMessage
} from './messageService';

jest.mock('./authService', () => ({
  API_BASE: 'https://api.example.com/',
  getCookie: () => JSON.stringify({ accessToken: 'jwt-access-token' })
}));

describe('private message API client', () => {
  beforeEach(() => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ results: [] })
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('requests authenticated conversation and unread lists', async () => {
    await listConversations();
    expect(global.fetch).toHaveBeenLastCalledWith(
      'https://api.example.com/messages/',
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer jwt-access-token' })
      })
    );

    await getUnreadMessageCount();
    expect(global.fetch).toHaveBeenLastCalledWith(
      'https://api.example.com/messages/unread-count/',
      expect.any(Object)
    );
  });

  test('sends messages and marks conversations read on documented endpoints', async () => {
    await sendPrivateMessage(8, '你好');
    expect(global.fetch).toHaveBeenLastCalledWith(
      'https://api.example.com/messages/send/',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ recipient_id: 8, body: '你好' })
      })
    );

    await sendPrivateMessage('bob', '你好', 'username');
    expect(global.fetch).toHaveBeenLastCalledWith(
      'https://api.example.com/messages/send/',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ recipient_username: 'bob', body: '你好' })
      })
    );

    await listConversationMessages(5);
    expect(global.fetch).toHaveBeenLastCalledWith(
      'https://api.example.com/messages/conversations/5/',
      expect.any(Object)
    );

    await markConversationRead(5);
    expect(global.fetch).toHaveBeenLastCalledWith(
      'https://api.example.com/messages/conversations/5/read/',
      expect.objectContaining({ method: 'POST', body: '{}' })
    );
  });

  test('rejects pagination URLs outside the configured API origin', async () => {
    await expect(listConversations({ pageUrl: 'https://attacker.example/messages/' }))
      .rejects.toThrow('Invalid message pagination URL');
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
