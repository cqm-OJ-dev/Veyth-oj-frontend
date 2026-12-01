import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import Messages from './Messages';
import { LanguageProvider } from '../context/languageContext';
import {
  getUnreadMessageCount,
  listConversationMessages,
  listConversations,
  markConversationRead,
  sendPrivateMessage
} from '../services/messageService';

jest.mock('../services/messageService', () => ({
  getUnreadMessageCount: jest.fn(),
  listConversationMessages: jest.fn(),
  listConversations: jest.fn(),
  markConversationRead: jest.fn(),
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
    markConversationRead.mockResolvedValue({ marked_read: 1 });
    sendPrivateMessage.mockResolvedValue({ id: 28, conversation_id: 5 });
  });

  afterEach(() => {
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
    expect(screen.getByText('未读 1 条')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Bob/ }));
    expect(await screen.findByText('你好', { selector: '.messages-bubble p' })).toBeInTheDocument();
    await waitFor(() => expect(markConversationRead).toHaveBeenCalledWith(5));
    expect(listConversationMessages).toHaveBeenCalledWith(5, { pageUrl: undefined });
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

  test('does not make private-message requests for signed-out users', () => {
    renderMessages(null);
    expect(screen.getByText('登录后即可查看私信。')).toBeInTheDocument();
    expect(listConversations).not.toHaveBeenCalled();
    expect(getUnreadMessageCount).not.toHaveBeenCalled();
  });
});
