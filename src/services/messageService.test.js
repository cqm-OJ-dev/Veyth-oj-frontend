import {
  getUnreadMessageCount,
  addGroupMember,
  createGroup,
  deleteGroup,
  getGroup,
  getUnreadGroupMessageCount,
  leaveGroup,
  listConversationMessages,
  listConversations,
  listGroupMessages,
  listGroups,
  markGroupRead,
  markConversationRead,
  removeGroupMember,
  sendGroupMessage,
  sendPrivateMessage,
  updateGroup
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

  test('uses the documented group endpoints and payloads', async () => {
    await listGroups();
    expect(global.fetch).toHaveBeenLastCalledWith('https://api.example.com/messages/groups/', expect.any(Object));

    await createGroup({
      name: '周赛讨论群',
      description: '比赛交流',
      member_usernames: ['bob']
    });
    expect(global.fetch).toHaveBeenLastCalledWith(
      'https://api.example.com/messages/groups/',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ name: '周赛讨论群', description: '比赛交流', member_usernames: ['bob'] })
      })
    );

    await getGroup(3);
    expect(global.fetch).toHaveBeenLastCalledWith('https://api.example.com/messages/groups/3/', expect.any(Object));
    await updateGroup(3, { name: '新名字' });
    expect(global.fetch).toHaveBeenLastCalledWith(
      'https://api.example.com/messages/groups/3/',
      expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ name: '新名字' }) })
    );
    await deleteGroup(3);
    expect(global.fetch).toHaveBeenLastCalledWith(
      'https://api.example.com/messages/groups/3/',
      expect.objectContaining({ method: 'DELETE' })
    );

    await addGroupMember(3, { username: 'bob' });
    expect(global.fetch).toHaveBeenLastCalledWith(
      'https://api.example.com/messages/groups/3/members/',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ username: 'bob' }) })
    );
    await removeGroupMember(3, { user_id: 8 });
    expect(global.fetch).toHaveBeenLastCalledWith(
      'https://api.example.com/messages/groups/3/members/',
      expect.objectContaining({ method: 'DELETE', body: JSON.stringify({ user_id: 8 }) })
    );
    await leaveGroup(3);
    expect(global.fetch).toHaveBeenLastCalledWith(
      'https://api.example.com/messages/groups/3/leave/',
      expect.objectContaining({ method: 'POST', body: '{}' })
    );
    await listGroupMessages(3);
    expect(global.fetch).toHaveBeenLastCalledWith('https://api.example.com/messages/groups/3/messages/', expect.any(Object));
    await sendGroupMessage(3, '大家好');
    expect(global.fetch).toHaveBeenLastCalledWith(
      'https://api.example.com/messages/groups/3/messages/',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ body: '大家好' }) })
    );
    await markGroupRead(3);
    expect(global.fetch).toHaveBeenLastCalledWith(
      'https://api.example.com/messages/groups/3/read/',
      expect.objectContaining({ method: 'POST', body: '{}' })
    );
    await getUnreadGroupMessageCount();
    expect(global.fetch).toHaveBeenLastCalledWith('https://api.example.com/messages/groups/unread-count/', expect.any(Object));
  });
});
