import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownLeft, ArrowLeft, ArrowUpLeft, MessageCircle, Plus, Send } from 'lucide-react';
import { useLanguage } from '../context/languageContext';
import {
  getUnreadMessageCount,
  listConversationMessages,
  listConversations,
  markConversationRead,
  sendPrivateMessage
} from '../services/messageService';
import './Messages.css';

const responseList = (response) => (
  Array.isArray(response?.results) ? response.results
    : Array.isArray(response?.conversations) ? response.conversations
      : Array.isArray(response?.messages) ? response.messages
        : Array.isArray(response) ? response : []
);

const conversationPeer = (conversation) => conversation?.peer || {};
const formatMessageDate = (value, language) => (
  value ? new Date(value).toLocaleString(language === 'zh' ? 'zh-CN' : 'en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }) : ''
);

export default function Messages({ currentUser, initialConversationId = null }) {
  const { t, language } = useLanguage();
  const [conversations, setConversations] = useState([]);
  const [selectedId, setSelectedId] = useState(initialConversationId);
  const [messages, setMessages] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [nextMessagesUrl, setNextMessagesUrl] = useState(null);
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [sending, setSending] = useState(false);
  const [newConversation, setNewConversation] = useState(false);
  const [recipientId, setRecipientId] = useState('');
  const [recipientType, setRecipientType] = useState('username');
  const [draft, setDraft] = useState('');
  const [listError, setListError] = useState('');
  const [messageError, setMessageError] = useState('');
  const [sendError, setSendError] = useState('');
  const [readError, setReadError] = useState('');
  const messageListRef = useRef(null);
  const requestIdRef = useRef(0);

  const selectedConversation = useMemo(
    () => conversations.find((item) => String(item.id) === String(selectedId)) || null,
    [conversations, selectedId]
  );

  const loadUnreadCount = useCallback(async () => {
    const response = await getUnreadMessageCount();
    setUnreadCount(Number(response?.unread_count) || 0);
  }, []);

  const loadConversations = useCallback(async ({ quiet = false } = {}) => {
    if (!currentUser) return;
    if (!quiet) setLoadingConversations(true);
    setListError('');
    try {
      const [conversationResult, unreadResult] = await Promise.allSettled([
        listConversations(),
        getUnreadMessageCount()
      ]);
      if (conversationResult.status === 'rejected') throw conversationResult.reason;
      setConversations(responseList(conversationResult.value));
      if (unreadResult.status === 'fulfilled') {
        setUnreadCount(Number(unreadResult.value?.unread_count) || 0);
      } else {
        setListError(unreadResult.reason?.message || t('messages.loadFailed'));
      }
    } catch (error) {
      setListError(error.message || t('messages.loadFailed'));
    } finally {
      if (!quiet) setLoadingConversations(false);
    }
  }, [currentUser, t]);

  const loadMessages = useCallback(async (conversationId, { pageUrl, append = false } = {}) => {
    const requestId = ++requestIdRef.current;
    setMessageError('');
    if (append) setLoadingOlder(true);
    else setLoadingMessages(true);
    try {
      const response = await listConversationMessages(conversationId, { pageUrl });
      if (requestId !== requestIdRef.current) return;
      const page = responseList(response);
      setMessages((current) => append
        ? [...page.reverse(), ...current]
        : page.reverse());
      setNextMessagesUrl(response?.next || null);
      if (!append) {
        try {
          await markConversationRead(conversationId);
          await loadUnreadCount();
          setReadError('');
          setConversations((current) => current.map((item) => (
            String(item.id) === String(conversationId) ? { ...item, unread_count: 0 } : item
          )));
        } catch (error) {
          setReadError(error.message || t('messages.readFailed'));
        }
      }
    } catch (error) {
      if (requestId === requestIdRef.current) {
        setMessageError(error.message || t('messages.loadFailed'));
      }
    } finally {
      if (requestId === requestIdRef.current) {
        if (append) setLoadingOlder(false);
        else setLoadingMessages(false);
      }
    }
  }, [loadUnreadCount, t]);

  useEffect(() => {
    if (!currentUser) {
      setConversations([]);
      setUnreadCount(0);
      setSelectedId(null);
      setMessages([]);
      return undefined;
    }
    loadConversations();
    const timer = window.setInterval(() => loadConversations({ quiet: true }), 20000);
    return () => window.clearInterval(timer);
  }, [currentUser, loadConversations]);

  useEffect(() => {
    if (!selectedId) {
      requestIdRef.current += 1;
      setMessages([]);
      setNextMessagesUrl(null);
      setReadError('');
      return undefined;
    }
    loadMessages(selectedId);
    return () => { requestIdRef.current += 1; };
  }, [loadMessages, selectedId]);

  useEffect(() => {
    if (!selectedId || newConversation) return undefined;
    const timer = window.setInterval(() => loadMessages(selectedId), 15000);
    return () => window.clearInterval(timer);
  }, [loadMessages, newConversation, selectedId]);

  useEffect(() => {
    const element = messageListRef.current;
    if (element && !loadingOlder) element.scrollTop = element.scrollHeight;
  }, [messages, loadingOlder]);

  const openConversation = (conversationId) => {
    setNewConversation(false);
    setSelectedId(conversationId);
    setMessageError('');
    setSendError('');
  };

  const startNewConversation = () => {
    setSelectedId(null);
    setMessages([]);
    setRecipientId('');
    setRecipientType('username');
    setNewConversation(true);
    setSendError('');
    setMessageError('');
  };

  const sendMessage = async (event) => {
    event.preventDefault();
    const body = draft.trim();
    const recipient = newConversation
      ? recipientType === 'username' ? recipientId.trim() : Number(recipientId)
      : conversationPeer(selectedConversation).id;
    if (!currentUser || !recipient || !body || body.length > 10000) return;
    setSending(true);
    setSendError('');
    try {
      const response = await sendPrivateMessage(
        recipient,
        body,
        newConversation ? recipientType : 'id'
      );
      setDraft('');
      await loadConversations({ quiet: true });
      const conversationId = response?.conversation_id ?? response?.conversation?.id ?? selectedId;
      if (newConversation && conversationId != null) {
        setNewConversation(false);
        setSelectedId(conversationId);
      } else if (conversationId != null) {
        await loadMessages(conversationId);
      }
    } catch (error) {
      setSendError(error.message || t('messages.sendFailed'));
    } finally {
      setSending(false);
    }
  };

  const loadOlderMessages = () => {
    if (selectedId && nextMessagesUrl && !loadingOlder) {
      loadMessages(selectedId, { pageUrl: nextMessagesUrl, append: true });
    }
  };

  if (!currentUser) {
    return (
      <div className="window-page-shell messages-shell">
        <header className="window-page-header messages-page-header">
          <div><p className="window-page-kicker">{t('messages.kicker')}</p><h2>{t('messages.title')}</h2></div>
        </header>
        <div className="messages-empty-state"><MessageCircle size={30} /><strong>{t('messages.loginRequired')}</strong></div>
      </div>
    );
  }

  return (
    <div className="window-page-shell messages-shell">
      <header className="window-page-header messages-page-header">
        <div>
          <p className="window-page-kicker">{t('messages.kicker')}</p>
          <h2>{t('messages.title')}</h2>
        </div>
        <div className="messages-header-actions">
          <span className="messages-unread-total">{t('messages.unreadCount', { count: unreadCount })}</span>
          <button type="button" className="messages-new-button" onClick={startNewConversation}>
            <Plus size={16} />{t('messages.newMessage')}
          </button>
        </div>
      </header>

      <div className={`messages-workspace ${selectedConversation || newConversation ? 'thread-active' : ''}`}>
        <aside className="messages-sidebar">
          <div className="messages-sidebar-heading">
            <strong>{t('messages.conversations')}</strong>
            <span>{conversations.length}</span>
          </div>
          {listError && <p className="messages-inline-error">{listError}</p>}
          {loadingConversations && !conversations.length
            ? <div className="messages-sidebar-empty">{t('common.loading')}</div>
            : !conversations.length
              ? <div className="messages-sidebar-empty">{t('messages.noConversations')}</div>
              : <div className="messages-conversation-list">
                {conversations.map((conversation) => {
                  const peer = conversationPeer(conversation);
                  const name = peer.nickname || peer.username || t('messages.unknownUser');
                  const unread = Number(conversation.unread_count) || 0;
                  return (
                    <button
                      type="button"
                      key={conversation.id}
                      className={`messages-conversation ${String(selectedId) === String(conversation.id) ? 'active' : ''}`}
                      onClick={() => openConversation(conversation.id)}
                    >
                      <span className="messages-avatar">
                        {peer.avatar
                          ? <img src={peer.avatar} alt="" />
                          : <span>{name.slice(0, 1).toUpperCase()}</span>}
                      </span>
                      <span className="messages-conversation-copy">
                        <strong>{name}</strong>
                        <small>{conversation.latest_message || t('messages.noMessages')}</small>
                      </span>
                      <span className="messages-conversation-meta">
                        <time>{formatMessageDate(conversation.latest_message_at, language)}</time>
                        {unread > 0 && <span className="messages-unread-badge">{unread}</span>}
                      </span>
                    </button>
                  );
                })}
              </div>}
        </aside>

        <section className="messages-thread">
          {newConversation ? (
            <>
              <div className="messages-thread-header">
                <button type="button" className="messages-back-button" onClick={() => setNewConversation(false)} aria-label={t('messages.back')}>
                  <ArrowLeft size={17} />
                </button>
                <div className="messages-thread-title"><strong>{t('messages.newMessage')}</strong><small>{t('messages.recipientHint')}</small></div>
              </div>
              <form className="messages-compose-new" onSubmit={sendMessage}>
                <label htmlFor="messages-recipient">{t(recipientType === 'username' ? 'messages.recipientUsername' : 'messages.recipientId')}</label>
                <div className="messages-recipient-mode" role="group" aria-label={t('messages.recipientMode')}>
                  <button
                    type="button"
                    className={recipientType === 'username' ? 'active' : ''}
                    onClick={() => { setRecipientType('username'); setRecipientId(''); }}
                  >
                    {t('messages.byUsername')}
                  </button>
                  <button
                    type="button"
                    className={recipientType === 'id' ? 'active' : ''}
                    onClick={() => { setRecipientType('id'); setRecipientId(''); }}
                  >
                    {t('messages.byId')}
                  </button>
                </div>
                <input
                  id="messages-recipient"
                  type={recipientType === 'id' ? 'number' : 'text'}
                  min={recipientType === 'id' ? '1' : undefined}
                  step={recipientType === 'id' ? '1' : undefined}
                  required
                  value={recipientId}
                  onChange={(event) => setRecipientId(event.target.value)}
                  placeholder={t(recipientType === 'username' ? 'messages.recipientUsernamePlaceholder' : 'messages.recipientPlaceholder')}
                />
                <label htmlFor="messages-new-body">{t('messages.message')}</label>
                <textarea
                  id="messages-new-body"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  maxLength={10000}
                  required
                  placeholder={t('messages.composePlaceholder')}
                />
                {sendError && <p className="messages-inline-error">{sendError}</p>}
                <div className="messages-compose-footer">
                  <span>{t('messages.characterCount', { count: draft.length })}</span>
                  <button type="submit" className="messages-send-button" disabled={sending || !recipientId || !draft.trim()}>
                    <Send size={15} />{sending ? t('messages.sending') : t('messages.send')}
                  </button>
                </div>
              </form>
            </>
          ) : selectedConversation ? (
            <>
              <div className="messages-thread-header">
                <button type="button" className="messages-back-button" onClick={() => setSelectedId(null)} aria-label={t('messages.back')}>
                  <ArrowLeft size={17} />
                </button>
                <span className="messages-avatar large">
                  {conversationPeer(selectedConversation).avatar
                    ? <img src={conversationPeer(selectedConversation).avatar} alt="" />
                    : <span>{(conversationPeer(selectedConversation).nickname || conversationPeer(selectedConversation).username || '?').slice(0, 1).toUpperCase()}</span>}
                </span>
                <div className="messages-thread-title">
                  <strong>{conversationPeer(selectedConversation).nickname || conversationPeer(selectedConversation).username || t('messages.unknownUser')}</strong>
                  <small>@{conversationPeer(selectedConversation).username || conversationPeer(selectedConversation).id || '—'}</small>
                </div>
              </div>
              {readError && <p className="messages-inline-error">{readError}</p>}
              <div className="messages-message-list" ref={messageListRef} aria-live="polite">
                {nextMessagesUrl && <button type="button" className="messages-older-button" onClick={loadOlderMessages} disabled={loadingOlder}>
                  <ArrowUpLeft size={14} />{loadingOlder ? t('messages.loadingOlder') : t('messages.loadOlder')}
                </button>}
                {loadingMessages ? <div className="messages-thread-empty">{t('common.loading')}</div>
                  : messageError ? <div className="messages-thread-empty error">{messageError}</div>
                    : !messages.length ? <div className="messages-thread-empty">{t('messages.noMessages')}</div>
                      : messages.map((message) => {
                        const ownMessage = message.sender_id != null && currentUser.id != null
                          ? String(message.sender_id) === String(currentUser.id)
                          : message.sender_username === currentUser.username;
                        return (
                          <article key={message.id} className={`messages-bubble-row ${ownMessage ? 'outgoing' : ''}`}>
                            {!ownMessage && <span className="messages-mini-avatar">
                              {(message.sender_nickname || message.sender_username || 'U').slice(0, 1).toUpperCase()}
                            </span>}
                            <div className="messages-bubble">
                              <p>{message.body}</p>
                              <time>{formatMessageDate(message.created_at, language)}</time>
                            </div>
                            {ownMessage && <ArrowDownLeft className="messages-own-mark" size={14} />}
                          </article>
                        );
                      })}
              </div>
              <form className="messages-composer" onSubmit={sendMessage}>
                {sendError && <p className="messages-inline-error">{sendError}</p>}
                <textarea
                  aria-label={t('messages.message')}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  maxLength={10000}
                  placeholder={t('messages.composePlaceholder')}
                  required
                />
                <div className="messages-compose-footer">
                  <span>{t('messages.characterCount', { count: draft.length })}</span>
                  <button type="submit" className="messages-send-button" disabled={sending || !draft.trim()}>
                    <Send size={15} />{sending ? t('messages.sending') : t('messages.send')}
                  </button>
                </div>
              </form>
            </>
          ) : (
            <div className="messages-empty-state">
              <span className="messages-empty-icon"><MessageCircle size={27} /></span>
              <strong>{t('messages.selectConversation')}</strong>
              <span>{t('messages.selectConversationHint')}</span>
              <button type="button" className="messages-new-button" onClick={startNewConversation}>
                <Plus size={16} />{t('messages.newMessage')}
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
