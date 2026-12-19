import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownLeft, ArrowLeft, ArrowUpLeft, MessageCircle, Plus, RefreshCw, Send, Settings2, UserRound, Users, X } from 'lucide-react';
import { useLanguage } from '../context/languageContext';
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
import './Messages.css';

const responseList = (response) => (
  Array.isArray(response?.results) ? response.results
    : Array.isArray(response?.conversations) ? response.conversations
      : Array.isArray(response?.messages) ? response.messages
        : Array.isArray(response) ? response : []
);

const conversationPeer = (conversation) => conversation?.peer || {};
const groupMembers = (group) => Array.isArray(group?.members) ? group.members : [];
const avatarSource = (user) => user?.avatar || user?.avatar_url || user?.profile?.avatar || '';
const sameMessages = (previous, next) => previous.length === next.length
  && previous.every((message, index) => (
    String(message.id) === String(next[index]?.id)
    && message.body === next[index]?.body
    && message.read_at === next[index]?.read_at
  ));
const formatMessageDate = (value, language) => (
  value ? new Date(value).toLocaleString(language === 'zh' ? 'zh-CN' : 'en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }) : ''
);

function MessageAvatar({ src, className = '' }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [src]);
  return (
    <span className={className}>
      {src && !broken
        ? <img src={src} alt="" onError={() => setBroken(true)} />
        : <UserRound size={18} aria-hidden="true" />}
    </span>
  );
}

export default function Messages({ currentUser, initialConversationId = null, initialGroupId = null }) {
  const { t, language } = useLanguage();
  const [conversations, setConversations] = useState([]);
  const [groups, setGroups] = useState([]);
  const [section, setSection] = useState(initialGroupId == null ? 'direct' : 'groups');
  const [selectedId, setSelectedId] = useState(initialConversationId);
  const [selectedGroupId, setSelectedGroupId] = useState(initialGroupId);
  const [groupDetail, setGroupDetail] = useState(null);
  const [messages, setMessages] = useState([]);
  const [groupMessages, setGroupMessages] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [groupUnreadCount, setGroupUnreadCount] = useState(0);
  const [nextMessagesUrl, setNextMessagesUrl] = useState(null);
  const [nextGroupMessagesUrl, setNextGroupMessagesUrl] = useState(null);
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [sending, setSending] = useState(false);
  const [newConversation, setNewConversation] = useState(false);
  const [newGroup, setNewGroup] = useState(false);
  const [recipientId, setRecipientId] = useState('');
  const [recipientType, setRecipientType] = useState('username');
  const [groupName, setGroupName] = useState('');
  const [groupDescription, setGroupDescription] = useState('');
  const [groupMemberUsernames, setGroupMemberUsernames] = useState('');
  const [newGroupMember, setNewGroupMember] = useState('');
  const [groupSettingsOpen, setGroupSettingsOpen] = useState(false);
  const [confirmGroupAction, setConfirmGroupAction] = useState(null);
  const [confirmMemberRemoval, setConfirmMemberRemoval] = useState(null);
  const [groupSaving, setGroupSaving] = useState(false);
  const [groupError, setGroupError] = useState('');
  const [draft, setDraft] = useState('');
  const [listError, setListError] = useState('');
  const [messageError, setMessageError] = useState('');
  const [sendError, setSendError] = useState('');
  const [readError, setReadError] = useState('');
  const [groupMessageError, setGroupMessageError] = useState('');
  const messageListRef = useRef(null);
  const requestIdRef = useRef(0);
  const groupRequestIdRef = useRef(0);
  const messagesRef = useRef([]);
  const groupMessagesRef = useRef([]);

  const selectedConversation = useMemo(
    () => conversations.find((item) => String(item.id) === String(selectedId)) || null,
    [conversations, selectedId]
  );
  const selectedGroup = useMemo(
    () => (String(groupDetail?.id) === String(selectedGroupId) ? groupDetail : null)
      || groups.find((item) => String(item.id) === String(selectedGroupId))
      || null,
    [groupDetail, groups, selectedGroupId]
  );

  const loadUnreadCount = useCallback(async () => {
    const [directResult, groupResult] = await Promise.allSettled([
      getUnreadMessageCount(),
      getUnreadGroupMessageCount()
    ]);
    if (directResult.status === 'fulfilled') {
      setUnreadCount(Number(directResult.value?.unread_count) || 0);
    }
    if (groupResult.status === 'fulfilled') {
      setGroupUnreadCount(Number(groupResult.value?.unread_count) || 0);
    }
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

  const loadGroups = useCallback(async ({ quiet = false } = {}) => {
    if (!currentUser) return;
    try {
      const [groupsResult, unreadResult] = await Promise.allSettled([
        listGroups(),
        getUnreadGroupMessageCount()
      ]);
      if (groupsResult.status === 'rejected') throw groupsResult.reason;
      setGroups(responseList(groupsResult.value));
      if (unreadResult.status === 'fulfilled') {
        setGroupUnreadCount(Number(unreadResult.value?.unread_count) || 0);
      } else if (!quiet) {
        setGroupError(unreadResult.reason?.message || t('messages.loadFailed'));
      }
    } catch (error) {
      if (!quiet) setGroupError(error.message || t('messages.loadFailed'));
    }
  }, [currentUser, t]);

  const loadMessages = useCallback(async (conversationId, { pageUrl, append = false, quiet = false } = {}) => {
    const requestId = ++requestIdRef.current;
    if (!quiet) setMessageError('');
    if (append) setLoadingOlder(true);
    else if (!quiet) setLoadingMessages(true);
    try {
      const response = await listConversationMessages(conversationId, { pageUrl });
      if (requestId !== requestIdRef.current) return;
      const page = responseList(response);
      const orderedPage = page.reverse();
      const changed = append || !sameMessages(messagesRef.current, orderedPage);
      if (append) {
        messagesRef.current = [...orderedPage, ...messagesRef.current];
        setMessages(messagesRef.current);
      } else if (changed) {
        messagesRef.current = orderedPage;
        setMessages(orderedPage);
      }
      setNextMessagesUrl(response?.next || null);
      if (!append && (!quiet || changed)) {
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
        else if (!quiet) setLoadingMessages(false);
      }
    }
  }, [loadUnreadCount, t]);

  const loadGroupMessages = useCallback(async (groupId, { pageUrl, append = false, quiet = false } = {}) => {
    const requestId = ++groupRequestIdRef.current;
    if (!quiet) setGroupMessageError('');
    if (append) setLoadingOlder(true);
    else if (!quiet) setLoadingMessages(true);
    try {
      const messagesResult = await listGroupMessages(groupId, { pageUrl });
      if (requestId !== groupRequestIdRef.current) return;
      const page = responseList(messagesResult);
      const orderedPage = page.reverse();
      const changed = append || !sameMessages(groupMessagesRef.current, orderedPage);
      if (append) {
        groupMessagesRef.current = [...orderedPage, ...groupMessagesRef.current];
        setGroupMessages(groupMessagesRef.current);
      } else if (changed) {
        groupMessagesRef.current = orderedPage;
        setGroupMessages(orderedPage);
      }
      setNextGroupMessagesUrl(messagesResult?.next || null);
      if (!append && (!quiet || changed)) {
        try {
          await markGroupRead(groupId);
          await loadUnreadCount();
          setGroups((current) => current.map((group) => (
            String(group.id) === String(groupId) ? { ...group, unread_count: 0 } : group
          )));
        } catch (error) {
          setGroupMessageError(error.message || t('messages.readFailed'));
        }
      }
    } catch (error) {
      if (requestId === groupRequestIdRef.current) {
        setGroupMessageError(error.message || t('messages.loadFailed'));
      }
    } finally {
      if (requestId === groupRequestIdRef.current) {
        if (append) setLoadingOlder(false);
        else if (!quiet) setLoadingMessages(false);
      }
    }
  }, [loadUnreadCount, t]);

  useEffect(() => {
    if (!currentUser) {
      setConversations([]);
      setGroups([]);
      setUnreadCount(0);
      setGroupUnreadCount(0);
      setSelectedId(null);
      setSelectedGroupId(null);
      setMessages([]);
      setGroupMessages([]);
      messagesRef.current = [];
      groupMessagesRef.current = [];
      return undefined;
    }
    loadConversations();
    loadGroups();
    return undefined;
  }, [currentUser, loadConversations, loadGroups]);

  useEffect(() => {
    if (!selectedId) {
      requestIdRef.current += 1;
      setMessages([]);
      messagesRef.current = [];
      setNextMessagesUrl(null);
      setReadError('');
      return undefined;
    }
    loadMessages(selectedId);
    return () => { requestIdRef.current += 1; };
  }, [loadMessages, selectedId]);

  useEffect(() => {
    if (!selectedGroupId || newGroup) {
      groupRequestIdRef.current += 1;
      setGroupMessages([]);
      groupMessagesRef.current = [];
      setNextGroupMessagesUrl(null);
      return undefined;
    }
    let active = true;
    loadGroupMessages(selectedGroupId);
    getGroup(selectedGroupId).then((detail) => {
      if (active) setGroupDetail(detail);
    }).catch((error) => {
      if (active) setGroupError(error.message || t('messages.loadFailed'));
    });
    return () => {
      active = false;
      groupRequestIdRef.current += 1;
    };
  }, [loadGroupMessages, newGroup, selectedGroupId, t]);

  const refreshMessages = async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        loadConversations({ quiet: true }),
        loadGroups({ quiet: true }),
        ...(selectedId ? [loadMessages(selectedId, { quiet: true })] : []),
        ...(selectedGroupId ? [loadGroupMessages(selectedGroupId, { quiet: true })] : [])
      ]);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (!selectedId || newConversation) return undefined;
    const timer = window.setInterval(() => loadMessages(selectedId, { quiet: true }), 30000);
    return () => window.clearInterval(timer);
  }, [loadMessages, newConversation, selectedId]);

  useEffect(() => {
    if (!selectedGroupId || newGroup) return undefined;
    const timer = window.setInterval(() => loadGroupMessages(selectedGroupId, { quiet: true }), 30000);
    return () => window.clearInterval(timer);
  }, [loadGroupMessages, newGroup, selectedGroupId]);

  useEffect(() => {
    const element = messageListRef.current;
    if (element && !loadingOlder) element.scrollTop = element.scrollHeight;
  }, [groupMessages, messages, loadingOlder]);

  const openConversation = (conversationId) => {
    setSection('direct');
    setNewConversation(false);
    setNewGroup(false);
    setSelectedGroupId(null);
    setSelectedId(conversationId);
    setMessageError('');
    setSendError('');
  };

  const startNewConversation = () => {
    setSection('direct');
    setSelectedId(null);
    setSelectedGroupId(null);
    setNewGroup(false);
    setMessages([]);
    messagesRef.current = [];
    setRecipientId('');
    setRecipientType('username');
    setNewConversation(true);
    setSendError('');
    setMessageError('');
  };

  const openGroup = (groupId) => {
    setSection('groups');
    setSelectedId(null);
    setSelectedGroupId(groupId);
    setNewConversation(false);
    setNewGroup(false);
    setGroupSettingsOpen(false);
    setConfirmGroupAction(null);
    setConfirmMemberRemoval(null);
    setGroupDetail(null);
    setGroupError('');
    setGroupMessageError('');
  };

  const startNewGroup = () => {
    setSection('groups');
    setSelectedId(null);
    setSelectedGroupId(null);
    setNewConversation(false);
    setNewGroup(true);
    setGroupName('');
    setGroupDescription('');
    setGroupMemberUsernames('');
    setGroupError('');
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

  const createNewGroup = async (event) => {
    event.preventDefault();
    const name = groupName.trim();
    if (!name) return;
    const memberUsernames = groupMemberUsernames
      .split(/[,\s]+/)
      .map((username) => username.trim())
      .filter(Boolean);
    setGroupSaving(true);
    setGroupError('');
    try {
      const created = await createGroup({
        name,
        description: groupDescription.trim(),
        ...(memberUsernames.length ? { member_usernames: [...new Set(memberUsernames)] } : {})
      });
      await loadGroups();
      setNewGroup(false);
      if (created?.id != null) openGroup(created.id);
    } catch (error) {
      setGroupError(error.message || t('messages.groupCreateFailed'));
    } finally {
      setGroupSaving(false);
    }
  };

  const sendGroup = async (event) => {
    event.preventDefault();
    const body = draft.trim();
    if (!selectedGroupId || !body || body.length > 10000) return;
    setSending(true);
    setGroupError('');
    try {
      await sendGroupMessage(selectedGroupId, body);
      setDraft('');
      await loadGroupMessages(selectedGroupId);
      await loadGroups({ quiet: true });
    } catch (error) {
      setGroupError(error.message || t('messages.sendFailed'));
    } finally {
      setSending(false);
    }
  };

  const addMember = async (event) => {
    event.preventDefault();
    const username = newGroupMember.trim();
    if (!selectedGroupId || !username) return;
    setGroupSaving(true);
    setGroupError('');
    try {
      await addGroupMember(selectedGroupId, { username });
      setNewGroupMember('');
      setGroupDetail(await getGroup(selectedGroupId));
      await loadGroups({ quiet: true });
    } catch (error) {
      setGroupError(error.message || t('messages.groupMemberFailed'));
    } finally {
      setGroupSaving(false);
    }
  };

  const removeMember = async (member) => {
    if (!selectedGroupId || member.role === 'owner') return;
    setGroupSaving(true);
    setGroupError('');
    try {
      await removeGroupMember(selectedGroupId, { user_id: member.id });
      setGroupDetail(await getGroup(selectedGroupId));
      await loadGroups({ quiet: true });
    } catch (error) {
      setGroupError(error.message || t('messages.groupMemberFailed'));
    } finally {
      setGroupSaving(false);
    }
  };

  const saveGroupDetails = async (event) => {
    event.preventDefault();
    if (!selectedGroupId || !selectedGroup) return;
    setGroupSaving(true);
    setGroupError('');
    try {
      const updated = await updateGroup(selectedGroupId, {
        name: groupName.trim(),
        description: groupDescription.trim()
      });
      setGroupDetail(updated);
      await loadGroups({ quiet: true });
    } catch (error) {
      setGroupError(error.message || t('messages.groupUpdateFailed'));
    } finally {
      setGroupSaving(false);
    }
  };

  const leaveSelectedGroup = async () => {
    if (!selectedGroupId) return;
    setGroupSaving(true);
    setGroupError('');
    try {
      await leaveGroup(selectedGroupId);
      setSelectedGroupId(null);
      setGroupDetail(null);
      await loadGroups();
    } catch (error) {
      setGroupError(error.message || t('messages.groupLeaveFailed'));
    } finally {
      setGroupSaving(false);
    }
  };

  const dissolveSelectedGroup = async () => {
    if (!selectedGroupId) return;
    setGroupSaving(true);
    setGroupError('');
    try {
      await deleteGroup(selectedGroupId);
      setSelectedGroupId(null);
      setGroupDetail(null);
      await loadGroups();
    } catch (error) {
      setGroupError(error.message || t('messages.groupDeleteFailed'));
    } finally {
      setGroupSaving(false);
    }
  };

  const executeGroupAction = () => {
    const action = confirmGroupAction;
    setConfirmGroupAction(null);
    if (action === 'leave') leaveSelectedGroup();
    if (action === 'dissolve') dissolveSelectedGroup();
    if (confirmMemberRemoval) {
      removeMember(confirmMemberRemoval);
      setConfirmMemberRemoval(null);
    }
  };

  const loadOlderMessages = () => {
    if (selectedId && nextMessagesUrl && !loadingOlder) {
      loadMessages(selectedId, { pageUrl: nextMessagesUrl, append: true });
    }
  };

  const loadOlderGroupMessages = () => {
    if (selectedGroupId && nextGroupMessagesUrl && !loadingOlder) {
      loadGroupMessages(selectedGroupId, { pageUrl: nextGroupMessagesUrl, append: true });
    }
  };

  const isGroupOwner = Boolean(selectedGroup && (
    (currentUser.id != null && String(selectedGroup.owner) === String(currentUser.id))
    || groupMembers(selectedGroup).some((member) => (
      currentUser.id != null && String(member.id) === String(currentUser.id) && member.role === 'owner'
    ))
  ));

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
          <span className="messages-unread-total">{t('messages.unreadCount', { count: unreadCount + groupUnreadCount })}</span>
          <button type="button" className="messages-refresh-button" onClick={refreshMessages} disabled={refreshing} aria-label={t('messages.refresh')} title={t('messages.refresh')}>
            <RefreshCw size={15} className={refreshing ? 'spinning' : ''} />
          </button>
          <button type="button" className="messages-new-button" onClick={section === 'groups' ? startNewGroup : startNewConversation}>
            <Plus size={16} />{t(section === 'groups' ? 'messages.createGroup' : 'messages.newMessage')}
          </button>
        </div>
      </header>

      <div className={`messages-workspace ${selectedConversation || newConversation || selectedGroup || newGroup ? 'thread-active' : ''}`}>
        <aside className="messages-sidebar">
          <div className="messages-section-tabs" role="tablist" aria-label={t('messages.title')}>
            <button type="button" role="tab" aria-selected={section === 'direct'} className={section === 'direct' ? 'active' : ''} onClick={() => {
              setSection('direct'); setSelectedGroupId(null); setNewGroup(false);
            }}>
              <MessageCircle size={15} />{t('messages.directTab')}
              {unreadCount > 0 && <span>{unreadCount}</span>}
            </button>
            <button type="button" role="tab" aria-selected={section === 'groups'} className={section === 'groups' ? 'active' : ''} onClick={() => {
              setSection('groups'); setSelectedId(null); setNewConversation(false);
            }}>
              <Users size={15} />{t('messages.groupsTab')}
              {groupUnreadCount > 0 && <span>{groupUnreadCount}</span>}
            </button>
          </div>
          {section === 'direct' ? (
            <>
              <div className="messages-sidebar-heading">
                <strong>{t('messages.conversations')}</strong><span>{conversations.length}</span>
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
                          <MessageAvatar className="messages-avatar" src={avatarSource(peer)} />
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
            </>
          ) : (
            <>
              <div className="messages-sidebar-heading">
                <strong>{t('messages.groupsTab')}</strong><span>{groups.length}</span>
              </div>
              {groupError && !selectedGroup && <p className="messages-inline-error">{groupError}</p>}
              {!groups.length
                ? <div className="messages-sidebar-empty">{t('messages.noGroups')}</div>
                : <div className="messages-conversation-list">
                  {groups.map((group) => {
                    const unread = Number(group.unread_count) || 0;
                    return (
                      <button
                        type="button"
                        key={group.id}
                        className={`messages-conversation ${String(selectedGroupId) === String(group.id) ? 'active' : ''}`}
                        onClick={() => openGroup(group.id)}
                      >
                        <span className="messages-group-avatar"><Users size={18} /></span>
                        <span className="messages-conversation-copy">
                          <strong>{group.name}</strong>
                          <small>{group.latest_message || group.description || t('messages.groupMemberCount', { count: group.member_count || groupMembers(group).length })}</small>
                        </span>
                        <span className="messages-conversation-meta">
                          <time>{formatMessageDate(group.latest_message_at, language)}</time>
                          {unread > 0 && <span className="messages-unread-badge">{unread}</span>}
                        </span>
                      </button>
                    );
                  })}
                </div>}
            </>
          )}
        </aside>

        <section className="messages-thread">
          {newGroup ? (
            <>
              <div className="messages-thread-header">
                <button type="button" className="messages-back-button" onClick={() => setNewGroup(false)} aria-label={t('messages.back')}>
                  <ArrowLeft size={17} />
                </button>
                <span className="messages-group-avatar large"><Users size={20} /></span>
                <div className="messages-thread-title"><strong>{t('messages.createGroup')}</strong><small>{t('messages.groupCreateHint')}</small></div>
              </div>
              <form className="messages-compose-new" onSubmit={createNewGroup}>
                <label htmlFor="messages-group-name">{t('messages.groupName')}</label>
                <input id="messages-group-name" value={groupName} onChange={(event) => setGroupName(event.target.value)} maxLength={100} required />
                <label htmlFor="messages-group-description">{t('messages.groupDescription')}</label>
                <textarea id="messages-group-description" value={groupDescription} onChange={(event) => setGroupDescription(event.target.value)} maxLength={1000} />
                <label htmlFor="messages-group-members">{t('messages.initialMembers')}</label>
                <input
                  id="messages-group-members"
                  value={groupMemberUsernames}
                  onChange={(event) => setGroupMemberUsernames(event.target.value)}
                  placeholder={t('messages.memberUsernamesPlaceholder')}
                />
                {groupError && <p className="messages-inline-error">{groupError}</p>}
                <div className="messages-compose-footer">
                  <span>{t('messages.membersByUsername')}</span>
                  <button type="submit" className="messages-send-button" disabled={groupSaving || !groupName.trim()}>
                    <Users size={15} />{groupSaving ? t('messages.sending') : t('messages.createGroup')}
                  </button>
                </div>
              </form>
            </>
          ) : newConversation ? (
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
          ) : selectedGroup ? (
            <>
              <div className="messages-thread-header messages-group-thread-header">
                <button type="button" className="messages-back-button" onClick={() => setSelectedGroupId(null)} aria-label={t('messages.back')}>
                  <ArrowLeft size={17} />
                </button>
                <span className="messages-group-avatar large"><Users size={20} /></span>
                <div className="messages-thread-title">
                  <strong>{selectedGroup.name}</strong>
                  <small>{t('messages.groupMemberCount', { count: selectedGroup.member_count || groupMembers(selectedGroup).length })}</small>
                </div>
                <button
                  type="button"
                  className="messages-group-settings-button"
                  aria-label={t('messages.groupSettings')}
                  title={t('messages.groupSettings')}
                  onClick={() => {
                    setGroupName(selectedGroup.name || '');
                    setGroupDescription(selectedGroup.description || '');
                    setConfirmGroupAction(null);
                    setConfirmMemberRemoval(null);
                    setGroupSettingsOpen(true);
                  }}
                >
                  <Settings2 size={17} />
                </button>
              </div>
              {groupError && <p className="messages-inline-error">{groupError}</p>}
              <div className="messages-message-list" ref={messageListRef} aria-live="polite">
                {nextGroupMessagesUrl && <button type="button" className="messages-older-button" onClick={loadOlderGroupMessages} disabled={loadingOlder}>
                  <ArrowUpLeft size={14} />{loadingOlder ? t('messages.loadingOlder') : t('messages.loadOlder')}
                </button>}
                {loadingMessages ? <div className="messages-thread-empty">{t('common.loading')}</div>
                  : groupMessageError ? <div className="messages-thread-empty error">{groupMessageError}</div>
                    : !groupMessages.length ? <div className="messages-thread-empty">{t('messages.noMessages')}</div>
                      : groupMessages.map((message) => {
                        const ownMessage = message.sender_id != null && currentUser.id != null
                          ? String(message.sender_id) === String(currentUser.id)
                          : message.sender_username === currentUser.username;
                        return (
                          <article key={message.id} className={`messages-bubble-row ${ownMessage ? 'outgoing' : ''}`}>
                            {!ownMessage && <MessageAvatar
                              className="messages-mini-avatar"
                              src={avatarSource(groupMembers(selectedGroup).find((member) => (
                                String(member.id) === String(message.sender_id)
                                || member.username === message.sender_username
                              )))}
                            />}
                            <div className="messages-bubble">
                              {!ownMessage && <strong className="messages-group-sender">{message.sender_nickname || message.sender_username}</strong>}
                              <p>{message.body}</p>
                              <time>{formatMessageDate(message.created_at, language)}</time>
                            </div>
                            {ownMessage && <ArrowDownLeft className="messages-own-mark" size={14} />}
                          </article>
                        );
                      })}
              </div>
              <form className="messages-composer" onSubmit={sendGroup}>
                <textarea aria-label={t('messages.message')} value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={10000} placeholder={t('messages.composePlaceholder')} required />
                <div className="messages-compose-footer">
                  <span>{t('messages.characterCount', { count: draft.length })}</span>
                  <button type="submit" className="messages-send-button" disabled={sending || !draft.trim()}>
                    <Send size={15} />{sending ? t('messages.sending') : t('messages.send')}
                  </button>
                </div>
              </form>
              {groupSettingsOpen && (
                <div className="messages-settings-backdrop" onMouseDown={(event) => {
                  if (event.target === event.currentTarget) setGroupSettingsOpen(false);
                }}>
                  <section className="messages-settings-panel" role="dialog" aria-modal="true" aria-labelledby="messages-group-settings-title">
                    <header className="messages-settings-header">
                      <div>
                        <p>{t('messages.groupSettingsKicker')}</p>
                        <h3 id="messages-group-settings-title">{t('messages.groupSettings')}</h3>
                      </div>
                      <button type="button" aria-label={t('messages.closeSettings')} onClick={() => setGroupSettingsOpen(false)}>
                        <X size={17} />
                      </button>
                    </header>
                    <div className="messages-settings-body">
                      {isGroupOwner && (
                        <form className="messages-settings-section messages-settings-group-form" onSubmit={saveGroupDetails}>
                          <h4>{t('messages.groupInfo')}</h4>
                          <label htmlFor="messages-settings-group-name">{t('messages.groupName')}</label>
                          <input id="messages-settings-group-name" value={groupName} onChange={(event) => setGroupName(event.target.value)} maxLength={100} required />
                          <label htmlFor="messages-settings-group-description">{t('messages.groupDescription')}</label>
                          <textarea id="messages-settings-group-description" value={groupDescription} onChange={(event) => setGroupDescription(event.target.value)} maxLength={1000} />
                          <button type="submit" className="messages-send-button" disabled={groupSaving}>{t('messages.saveGroup')}</button>
                        </form>
                      )}
                      <div className="messages-settings-section messages-settings-members-section">
                        <div className="messages-group-members-heading">
                          <h4>{t('messages.groupMembers')}</h4>
                          <span>{groupMembers(selectedGroup).length}</span>
                        </div>
                        <div className="messages-settings-member-list">
                          {groupMembers(selectedGroup).map((member) => (
                            <div className="messages-settings-member" key={member.id}>
                              <MessageAvatar className="messages-settings-member-avatar" src={avatarSource(member)} />
                              <span className="messages-settings-member-name">{member.nickname || member.username}</span>
                              {member.role === 'owner'
                                ? <small className="messages-settings-owner">{t('messages.groupOwner')}</small>
                                : isGroupOwner && (
                                  <button
                                    type="button"
                                    className="messages-remove-member"
                                    aria-label={t('messages.removeMember', { user: member.nickname || member.username })}
                                    onClick={() => setConfirmMemberRemoval(member)}
                                    disabled={groupSaving}
                                  >
                                    <X size={15} />
                                  </button>
                                )}
                            </div>
                          ))}
                        </div>
                        {isGroupOwner && (
                          <form className="messages-add-member" onSubmit={addMember}>
                            <input aria-label={t('messages.addMember')} value={newGroupMember} onChange={(event) => setNewGroupMember(event.target.value)} placeholder={t('messages.memberUsernamePlaceholder')} />
                            <button type="submit" disabled={groupSaving || !newGroupMember.trim()}><Plus size={14} />{t('messages.addMember')}</button>
                          </form>
                        )}
                      </div>
                    </div>
                    {groupError && <p className="messages-inline-error messages-settings-error">{groupError}</p>}
                    <div className="messages-settings-danger-zone">
                      <div>
                        <strong>{t('messages.groupLeaveOrDissolve')}</strong>
                        <small>{t(isGroupOwner ? 'messages.dissolveGroupHint' : 'messages.leaveGroupHint')}</small>
                      </div>
                      <button
                        type="button"
                        className="messages-danger-button"
                        onClick={() => setConfirmGroupAction(isGroupOwner ? 'dissolve' : 'leave')}
                        disabled={groupSaving}
                      >
                        {t(isGroupOwner ? 'messages.dissolveGroup' : 'messages.leaveGroup')}
                      </button>
                    </div>
                  </section>
                </div>
              )}
              {(confirmGroupAction || confirmMemberRemoval) && (
                <div className="messages-settings-backdrop messages-confirm-backdrop">
                  <section className="messages-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="messages-confirm-title">
                    <span className="messages-confirm-icon"><Users size={20} /></span>
                    <h3 id="messages-confirm-title">{t(confirmMemberRemoval ? 'messages.confirmRemoveMemberTitle' : confirmGroupAction === 'dissolve' ? 'messages.confirmDissolveTitle' : 'messages.confirmLeaveTitle')}</h3>
                    <p>{t(confirmMemberRemoval ? 'messages.confirmRemoveMemberBody' : confirmGroupAction === 'dissolve' ? 'messages.confirmDissolveBody' : 'messages.confirmLeaveBody', {
                      group: selectedGroup.name,
                      user: confirmMemberRemoval?.nickname || confirmMemberRemoval?.username
                    })}</p>
                    <div>
                      <button type="button" onClick={() => {
                        setConfirmGroupAction(null);
                        setConfirmMemberRemoval(null);
                      }}>{t('messages.cancelEdit')}</button>
                      <button type="button" className="messages-danger-button" onClick={executeGroupAction} disabled={groupSaving}>
                        {t(confirmMemberRemoval ? 'messages.confirmRemoveMember' : confirmGroupAction === 'dissolve' ? 'messages.confirmDissolve' : 'messages.confirmLeave')}
                      </button>
                    </div>
                  </section>
                </div>
              )}
            </>
          ) : selectedConversation ? (
            <>
              <div className="messages-thread-header">
                <button type="button" className="messages-back-button" onClick={() => setSelectedId(null)} aria-label={t('messages.back')}>
                  <ArrowLeft size={17} />
                </button>
                <MessageAvatar className="messages-avatar large" src={avatarSource(conversationPeer(selectedConversation))} />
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
                            {!ownMessage && <MessageAvatar className="messages-mini-avatar" src={avatarSource(conversationPeer(selectedConversation))} />}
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
              <strong>{section === 'groups' ? t('messages.selectGroup') : t('messages.selectConversation')}</strong>
              <span>{section === 'groups' ? t('messages.selectGroupHint') : t('messages.selectConversationHint')}</span>
              <button type="button" className="messages-new-button" onClick={section === 'groups' ? startNewGroup : startNewConversation}>
                <Plus size={16} />{t(section === 'groups' ? 'messages.createGroup' : 'messages.newMessage')}
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
