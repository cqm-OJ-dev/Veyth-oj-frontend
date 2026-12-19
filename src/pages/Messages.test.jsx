import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import Messages from './Messages';
import { LanguageProvider } from '../context/languageContext';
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
} from '../services/messageService';

jest.mock('../services/messageService', () => ({
  getUnreadMessageCount: jest.fn(),
  addGroupMember: jest.fn(),
  createGroup: jest.fn(),
  deleteGroup: jest.fn(),
  getGroup: jest.fn(),
  getUnreadGroupMessageCount: jest.fn(),
  leaveGroup: jest.fn(),
  listConversationMessages: jest.fn(),
  listConversations: jest.fn(),
  listGroupMessages: jest.fn(),
  listGroups: jest.fn(),
  markGroupRead: jest.fn(),
  markConversationRead: jest.fn(),
  removeGroupMember: jest.fn(),
  sendGroupMessage: jest.fn(),
  updateGroup: jest.fn(),
  sendPrivateMessage: jest.fn()
}));

describe('Messages', () => {
  beforeEach(() => {
    window.localStorage.setItem('veyth-language', 'zh');
    listConversations.mockResolvedValue({
      count: 1,
      results: [{
        id: 5,
        peer: { id: 8, username: 'bob', nickname: 'Bob', avatar: '' },
        latest_message: '你好',
        latest_message_at: '2026-12-01T10:00:00Z',
        unread_count: 1
      }]
    });
    listConversationMessages.mockResolvedValue({
      count: 1,
      next: null,
      results: [{
        id: 27,
        conversation_id: 5,
        sender_id: 8,
        sender_username: 'bob',
        sender_nickname: 'Bob',
        body: '你好',
        created_at: '2026-12-01T10:00:00Z',
        read_at: null
      }]
    });
    getUnreadMessageCount.mockResolvedValue({ unread_count: 1 });
    listGroups.mockResolvedValue({ results: [{
      id: 12,
      name: '周赛讨论群',
      description: '比赛交流',
      owner: 3,
      member_count: 2,
      members: [
        { id: 3, username: 'alice', nickname: 'Alice', role: 'owner' },
        { id: 8, username: 'bob', nickname: 'Bob', role: 'member' }
      ],
      unread_count: 2
    }] });
    getUnreadGroupMessageCount.mockResolvedValue({ unread_count: 2 });
    getGroup.mockResolvedValue({
      id: 12,
      name: '周赛讨论群',
      description: '比赛交流',
      owner: 3,
      member_count: 2,
      members: [
        { id: 3, username: 'alice', nickname: 'Alice', role: 'owner' },
        { id: 8, username: 'bob', nickname: 'Bob', role: 'member' }
      ]
    });
    listGroupMessages.mockResolvedValue({ next: null, results: [{
      id: 41,
      group: 12,
      sender_id: 8,
      sender_username: 'bob',
      sender_nickname: 'Bob',
      body: '群里好',
      created_at: '2026-12-01T10:00:00Z'
    }] });
    markGroupRead.mockResolvedValue({ marked_read_at: '2026-12-01T10:00:00Z' });
    createGroup.mockResolvedValue({ id: 13, name: '新群' });
    sendGroupMessage.mockResolvedValue({ id: 42, group: 12, body: '大家好' });
    markConversationRead.mockResolvedValue({ marked_read: 1 });
    sendPrivateMessage.mockResolvedValue({ id: 28, conversation_id: 5 });
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
    window.localStorage.removeItem('veyth-language');
  });

  const renderMessages = (currentUser = { id: 3, username: 'alice' }) => render(
    <LanguageProvider>
      <Messages currentUser={currentUser} />
    </LanguageProvider>
  );

  test('loads conversations, opens messages and marks the conversation read', async () => {
    renderMessages();
    expect(await screen.findByText('你好')).toBeInTheDocument();
    expect(document.querySelector('.messages-avatar svg')).toBeInTheDocument();
    expect(screen.getByText('未读 3 条')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Bob/ }));
    expect(await screen.findByText('你好', { selector: '.messages-bubble p' })).toBeInTheDocument();
    await waitFor(() => expect(markConversationRead).toHaveBeenCalledWith(5));
    expect(listConversationMessages).toHaveBeenCalledWith(5, { pageUrl: undefined });
  });

  test('shows profile photos instead of text initials in direct message avatars', async () => {
    listConversations.mockResolvedValueOnce({
      count: 1,
      results: [{
        id: 5,
        peer: { id: 8, username: 'bob', nickname: 'Bob', avatar: 'https://example.test/bob.png' },
        latest_message: '你好',
        unread_count: 0
      }]
    });
    renderMessages();
    fireEvent.click(await screen.findByRole('button', { name: /Bob/ }));

    await screen.findByText('你好', { selector: '.messages-bubble p' });
    expect(document.querySelector('.messages-avatar img')).toHaveAttribute('src', 'https://example.test/bob.png');
    expect(document.querySelector('.messages-mini-avatar img')).toHaveAttribute('src', 'https://example.test/bob.png');
  });

  test('quietly refreshes an open thread every 30 seconds without showing a loading screen', async () => {
    jest.useFakeTimers();
    renderMessages();
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    fireEvent.click(screen.getByRole('button', { name: /Bob/ }));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    listConversationMessages.mockClear();

    await act(async () => {
      jest.advanceTimersByTime(29999);
      await Promise.resolve();
    });
    expect(listConversationMessages).not.toHaveBeenCalled();

    await act(async () => {
      jest.advanceTimersByTime(1);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(listConversationMessages).toHaveBeenCalledWith(5, { pageUrl: undefined });
    expect(document.querySelector('.messages-thread-empty')).not.toBeInTheDocument();
  });

  test('starts a new conversation using recipient username and message body', async () => {
    renderMessages();
    fireEvent.click((await screen.findAllByRole('button', { name: '新建私信' }))[0]);
    fireEvent.change(screen.getByLabelText('收件人用户名'), { target: { value: 'bob' } });
    fireEvent.change(screen.getByLabelText('消息'), { target: { value: '你好，Bob' } });
    fireEvent.click(screen.getByRole('button', { name: '发送' }));

    await waitFor(() => expect(sendPrivateMessage).toHaveBeenCalledWith('bob', '你好，Bob', 'username'));
    await waitFor(() => expect(listConversationMessages).toHaveBeenCalledWith(5, { pageUrl: undefined }));
  });

  test('loads and sends messages in a group and marks it read', async () => {
    renderMessages();
    fireEvent.click(await screen.findByRole('tab', { name: /群组/ }));
    fireEvent.click(await screen.findByRole('button', { name: /周赛讨论群/ }));
    expect(await screen.findByText('群里好', { selector: '.messages-bubble p' })).toBeInTheDocument();
    expect(await screen.findByText('Bob', { selector: '.messages-group-sender' })).toBeInTheDocument();
    await waitFor(() => expect(markGroupRead).toHaveBeenCalledWith(12));

    fireEvent.change(screen.getByLabelText('消息'), { target: { value: '大家好' } });
    fireEvent.click(screen.getByRole('button', { name: '发送' }));
    await waitFor(() => expect(sendGroupMessage).toHaveBeenCalledWith(12, '大家好'));
  });

  test('creates a group with initial members by username', async () => {
    renderMessages();
    fireEvent.click(await screen.findByRole('tab', { name: /群组/ }));
    fireEvent.click(screen.getAllByRole('button', { name: '创建群组' })[0]);
    fireEvent.change(screen.getByLabelText('群组名称'), { target: { value: '新群' } });
    fireEvent.change(screen.getByLabelText('按用户名添加成员'), { target: { value: 'bob, charlie' } });
    fireEvent.click(screen.getAllByRole('button', { name: '创建群组' }).slice(-1)[0]);

    await waitFor(() => expect(createGroup).toHaveBeenCalledWith({
      name: '新群',
      description: '',
      member_usernames: ['bob', 'charlie']
    }));
    expect(await screen.findByText('周赛讨论群')).toBeInTheDocument();
  });

  test('lets the group owner add and remove members and edit group details', async () => {
    renderMessages();
    fireEvent.click(await screen.findByRole('tab', { name: /群组/ }));
    fireEvent.click(await screen.findByRole('button', { name: /周赛讨论群/ }));
    fireEvent.click(await screen.findByRole('button', { name: '群组设置' }));
    await screen.findByText('Bob', { selector: '.messages-settings-member-name' });

    fireEvent.change(screen.getByLabelText('群组名称'), { target: { value: '改名后的群' } });
    fireEvent.click(screen.getByRole('button', { name: '保存修改' }));
    await waitFor(() => expect(updateGroup).toHaveBeenCalledWith(12, {
      name: '改名后的群',
      description: '比赛交流'
    }));

    fireEvent.change(screen.getByLabelText('添加成员'), { target: { value: 'charlie' } });
    fireEvent.click(screen.getByRole('button', { name: '添加成员' }));
    await waitFor(() => expect(addGroupMember).toHaveBeenCalledWith(12, { username: 'charlie' }));
    fireEvent.click(screen.getByRole('button', { name: '移除 Bob' }));
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('确定将 Bob 移出「周赛讨论群」吗？');
    expect(removeGroupMember).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '确认移除' }));
    await waitFor(() => expect(removeGroupMember).toHaveBeenCalledWith(12, { user_id: 8 }));
  });

  test('requires an explicit confirmation before dissolving a group', async () => {
    renderMessages();
    fireEvent.click(await screen.findByRole('tab', { name: /群组/ }));
    fireEvent.click(await screen.findByRole('button', { name: /周赛讨论群/ }));
    fireEvent.click(await screen.findByRole('button', { name: '群组设置' }));
    fireEvent.click(screen.getByRole('button', { name: '解散群组' }));

    expect(await screen.findByRole('alertdialog')).toHaveTextContent('确认解散群组？');
    expect(deleteGroup).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '确认解散' }));
    await waitFor(() => expect(deleteGroup).toHaveBeenCalledWith(12));
  });

  test('does not make private-message requests for signed-out users', () => {
    renderMessages(null);
    expect(screen.getByText('登录后即可查看私信。')).toBeInTheDocument();
    expect(listConversations).not.toHaveBeenCalled();
    expect(getUnreadMessageCount).not.toHaveBeenCalled();
    expect(listGroups).not.toHaveBeenCalled();
    expect(getUnreadGroupMessageCount).not.toHaveBeenCalled();
  });
});
