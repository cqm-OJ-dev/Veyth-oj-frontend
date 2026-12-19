import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { BookOpen, Trophy, ListChecks, Code2, MessagesSquare, ShieldCheck, Search, LayoutGrid, Power, X, Bell, UsersRound } from 'lucide-react';
import Window from './Window';
import './Desktop.css';
import Problems from '../pages/Problems';
import Contests from '../pages/Contests';
import Submissions from '../pages/Submissions';
import OnlineIDE from '../pages/online_ide';
import Admin from '../pages/Admin';
import ProblemDetail from '../pages/ProblemDetail';
import SubmissionDetail from '../pages/SubmissionDetail';
import Profile from '../pages/Profile';
import UserSettings from '../pages/Settings';
import Messages from '../pages/Messages';
import Teams from '../pages/Teams';
import UserAvatar from '../UserAvatar';
import NotificationCenter from './NotificationCenter';
import LanguageToggle from './LanguageToggle';
import { useLanguage } from '../context/languageContext';
import { normalizeSubmissionStatus, searchContent } from '../services/judgeService';
import { getUnreadNotificationCount } from '../services/notificationService';
import {
  getUnreadGroupMessageCount,
  getUnreadMessageCount,
  listConversations,
  listGroups
} from '../services/messageService';
import wallpaper from "../assets/wallpaper.jpg";

const APP_LIST = [
  { key: 'problems', i18n: 'apps.problems', icon: BookOpen, color: 'icon-blue', component: Problems },
  { key: 'contests', i18n: 'apps.contests', icon: Trophy, color: 'icon-amber', component: Contests },
  { key: 'submissions', i18n: 'apps.submissions', icon: ListChecks, color: 'icon-green', component: Submissions },
  { key: 'ide', i18n: 'apps.ide', icon: Code2, color: 'icon-purple', component: OnlineIDE },
  { key: 'messages', i18n: 'apps.messages', icon: MessagesSquare, color: 'icon-blue', component: Messages },
  { key: 'teams', i18n: 'apps.teams', icon: UsersRound, color: 'icon-teal', component: Teams },
];

const ADMIN_APP = { key: 'admin', i18n: 'apps.admin', icon: ShieldCheck, color: 'icon-teal' };
const AdminIcon = ADMIN_APP.icon;

const DEFAULT_POS = Object.freeze({ x: 120, y: 80 });
const DEFAULT_SIZE = Object.freeze({ w: 900, h: 560 });
const TASKBAR_HEIGHT = 70;

const normalizeList = (data, key) => (
  Array.isArray(data?.[key]) ? data[key]
    : Array.isArray(data?.results) ? data.results
    : Array.isArray(data) ? data : []
);

const APP_RESOLVERS = {
  'problem-detail': {
    title: (props) => `Problem #${props?.problemId ?? '—'}`,
    Component: (props) => {
      const Component = ProblemDetail;
      const { openSubmission, problemId, onOpenSubmission, ...rest } = props || {};
      return <Component problemId={problemId} onOpenSubmission={openSubmission || onOpenSubmission} {...rest} />;
    }
  },
  'submission-detail': {
    title: (props) => `Submission #${props?.submissionId ?? '—'}`,
    Component: (props) => {
      const Component = SubmissionDetail;
      const { openProblem, submissionId, onOpenProblem, ...rest } = props || {};
      return <Component submissionId={submissionId} onOpenProblem={openProblem || onOpenProblem} {...rest} />;
    }
  },
  profile: {
    title: (t) => t('profile.title'),
    Component: Profile
  },
  settings: {
    title: (t) => t('userSettings.title'),
    Component: UserSettings
  }
};

export default function Desktop({ currentUser, onLoginSuccess, onLogout }) {
  const { t, language } = useLanguage();
  const [windows, setWindows] = useState([]);
  const [zBase, setZBase] = useState(100);
  const [isStartOpen, setIsStartOpen] = useState(false);
  const [startSearch, setStartSearch] = useState('');
  const [searchResults, setSearchResults] = useState({ apps: [], problems: [], submissions: [], contests: [] });
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [searchCategory, setSearchCategory] = useState('all');
  const [selectedSearchResult, setSelectedSearchResult] = useState(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [notificationCountError, setNotificationCountError] = useState('');
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [messageToast, setMessageToast] = useState(null);
  const [messageCountError, setMessageCountError] = useState('');
  const [currentTime, setCurrentTime] = useState(new Date());
  const startMenuRef = useRef(null);
  const startButtonRef = useRef(null);
  const notificationButtonRef = useRef(null);
  const startSearchRef = useRef(null);
  const messageUnreadSnapshotRef = useRef(new Map());
  const hasMessageUnreadSnapshotRef = useRef(false);
  const groupUnreadCountRef = useRef(0);
  const isAuthenticated = Boolean(currentUser);

  const activeWindowId = windows.reduce((current, win) => {
    if (!current || win.z > current.z) return win;
    return current;
  }, null)?.id;

  const createWindow = useCallback(({ key, title, Component, props = {}, size = DEFAULT_SIZE }) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    const z = Math.max(zBase, ...windows.map((win) => win.z || 0)) + 1;
    setWindows(w => [...w, {
      id, key, title, Component, z, minimized: false, maximized: false, snapLayout: null,
      pos: { x: DEFAULT_POS.x + ((w.length * 24) % 180), y: DEFAULT_POS.y + ((w.length * 18) % 120) },
      size,
      props
    }]);
    setZBase(z => z + 1);
    return id;
    // DEFAULT_POS / DEFAULT_SIZE 为模块顶层 Object.freeze 常量，无需也不可放入依赖
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [windows, zBase]);

  const openProblem = (problemId) => {
    const resolver = APP_RESOLVERS['problem-detail'];
    createWindow({
      key: 'problem-detail',
      title: resolver.title({ problemId }),
      Component: resolver.Component,
      props: { problemId, onOpenSubmission: openSubmission }
    });
  };

  const openSubmission = (submissionId) => {
    const resolver = APP_RESOLVERS['submission-detail'];
    createWindow({
      key: 'submission-detail',
      title: resolver.title({ submissionId }),
      Component: resolver.Component,
      props: { submissionId, onOpenProblem: openProblem }
    });
  };

  const openApp = (appKey, props = {}) => {
    const app = APP_LIST.find(a => a.key === appKey);
    if (!app && appKey !== 'admin') return;
    const Component = app ? app.component : Admin;
    const title = app ? t(app.i18n) : t('apps.admin');
    let wrappedComponent = Component;
    if (appKey === 'problems') {
      wrappedComponent = (props) => <Component {...props} onOpenProblem={openProblem} />;
    } else if (appKey === 'submissions') {
      wrappedComponent = (props) => <Component {...props} onOpenSubmission={openSubmission} onOpenProblem={openProblem} />;
    } else if (appKey === 'messages') {
      wrappedComponent = (props) => <Component {...props} currentUser={currentUser} />;
    } else if (appKey === 'teams') {
      wrappedComponent = (props) => (
        <Component
          {...props}
          currentUser={currentUser}
          onOpenContest={(contestId) => openApp('contests', { initialContestId: contestId })}
        />
      );
    }
    createWindow({ key: appKey, title, Component: wrappedComponent, props });
  };

  const closeStartMenu = () => {
    setIsStartOpen(false);
    setStartSearch('');
  };

  const openAccountWindow = (key) => {
    const resolver = APP_RESOLVERS[key];
    if (!resolver) return;
    createWindow({
      key,
      title: resolver.title(t),
      Component: resolver.Component,
      size: key === 'profile' ? { w: 760, h: 620 } : { w: 720, h: 540 }
    });
    closeStartMenu();
  };

  const openSearchResult = (kind, item) => {
    closeStartMenu();
    if (kind === 'app') openApp(item.key);
    if (kind === 'problem') openProblem(item.id ?? item.problem_id);
    if (kind === 'submission') openSubmission(item.id ?? item.submission_id);
    if (kind === 'contest') openApp('contests', { initialContestId: item.id });
  };

  const searchEntries = [
    ...searchResults.apps.map((app) => ({
      kind: 'app',
      id: app.key,
      item: app,
      title: t(app.i18n),
      subtitle: t('desktop.appResultType'),
      description: t('desktop.appSearchDescription'),
      Icon: app.icon,
      color: app.color
    })),
    ...searchResults.problems.map((problem) => ({
      kind: 'problem',
      id: problem.id ?? problem.problem_id,
      item: problem,
      title: problem.title || `#${problem.id ?? problem.problem_id}`,
      subtitle: `#${problem.id ?? problem.problem_id} · ${problem.difficulty || t('common.unknown')}`,
      description: problem.description || '',
      Icon: BookOpen,
      color: 'icon-blue'
    })),
    ...searchResults.contests.map((contest) => ({
      kind: 'contest',
      id: contest.id,
      item: contest,
      title: contest.title,
      subtitle: `${contest.status ? (t(`contests.${String(contest.status).toLowerCase()}`) || contest.status) : ''}${contest.start_time ? ` · ${new Date(contest.start_time).toLocaleString(language === 'zh' ? 'zh-CN' : 'en-US')}` : ''}`,
      description: contest.description || '',
      Icon: Trophy,
      color: 'icon-amber'
    })),
    ...searchResults.submissions.map((submission) => {
      const status = normalizeSubmissionStatus(submission.status) || '';
      const translatedStatus = t(`status.${status}`);
      const problemId = submission.problem_id ?? submission.problem?.id ?? '—';
      return {
        kind: 'submission',
        id: submission.id ?? submission.submission_id,
        item: submission,
        title: submission.problem_title ?? submission.problem?.title ?? `#${problemId}`,
        subtitle: t('desktop.submissionResultMeta', {
          id: submission.id ?? submission.submission_id ?? '—',
          problemId,
          status: translatedStatus === `status.${status}` ? status : translatedStatus
        }),
        description: `${submission.language || ''}${submission.username ? ` · ${submission.username}` : ''}${submission.score != null ? ` · ${submission.score}` : ''}`,
        Icon: ListChecks,
        color: 'icon-green'
      };
    })
  ];
  const visibleSearchEntries = searchEntries.filter((entry) => (
    searchCategory === 'all' || entry.kind === searchCategory
  ));
  const selectedEntry = visibleSearchEntries.find((entry) => (
    selectedSearchResult?.kind === entry.kind && String(selectedSearchResult.id) === String(entry.id)
  )) || visibleSearchEntries[0] || null;
  const searchTabs = [
    { key: 'all', label: t('desktop.searchAll') },
    { key: 'app', label: t('desktop.appsResults') },
    { key: 'problem', label: t('desktop.problemsResults') },
    { key: 'submission', label: t('desktop.submissionsResults') },
    { key: 'contest', label: t('desktop.contestsResults') }
  ];

  const focusWindow = useCallback((id) => {
    const z = Math.max(zBase, ...windows.map((win) => win.z || 0)) + 1;
    setWindows((current) => current.map((win) => win.id === id ? { ...win, z, minimized: false } : win));
    setZBase(z + 1);
  }, [windows, zBase]);
  const closeWindow = (id) => setWindows(w => w.filter(win => win.id !== id));
  const toggleMinimizeWindow = (id) => setWindows(w => w.map(win => win.id === id ? { ...win, minimized: !win.minimized } : win));
  const toggleMaximizeWindow = (id) => setWindows(w => w.map(win => {
    if (win.id !== id) return win;
    const maximized = !win.maximized;
    return { ...win, maximized, snapLayout: maximized ? 'full' : null, minimized: false };
  }));
  const snapWindow = useCallback((id, snapLayout) => setWindows((current) => current.map((win) => (
    win.id === id
      ? { ...win, snapLayout, maximized: snapLayout === 'full', minimized: false }
      : win
  ))), []);

  const taskbarClick = (id) => {
    const win = windows.find(x => x.id === id);
    if (!win) return;
    if (win.minimized) {
      focusWindow(id);
    } else {
      const topZ = Math.max(...windows.map(x => x.z || 0), 0);
      if (win.z === topZ) {
        setWindows(w => w.map(x => x.id === id ? { ...x, minimized: true } : x));
      } else {
        focusWindow(id);
      }
    }
  };

  useEffect(() => {
    if (!isStartOpen) return undefined;
    const handler = (event) => {
      const target = event.target instanceof Element ? event.target : null;
      const isAccountMenu = target?.closest('[data-start-menu-portal="true"]');
      if (startMenuRef.current && !startMenuRef.current.contains(event.target)
        && !startButtonRef.current?.contains(event.target)
        && !isAccountMenu) {
        setIsStartOpen(false);
      }
    };
    window.addEventListener('mousedown', handler);
    return () => window.removeEventListener('mousedown', handler);
  }, [isStartOpen]);

  useEffect(() => {
    if (!isStartOpen) {
      setStartSearch('');
      setSearchResults({ apps: [], problems: [], submissions: [], contests: [] });
      setSearchLoading(false);
      setSearchError(false);
      setSearchCategory('all');
      setSelectedSearchResult(null);
      return undefined;
    }

    const focusTimer = window.setTimeout(() => startSearchRef.current?.focus(), 0);
    return () => window.clearTimeout(focusTimer);
  }, [isStartOpen]);

  useEffect(() => {
    const query = startSearch.trim().toLocaleLowerCase();
    if (!isStartOpen || !query) {
      setSearchResults({ apps: [], problems: [], submissions: [], contests: [] });
      setSearchLoading(false);
      setSearchError(false);
      setSearchCategory('all');
      setSelectedSearchResult(null);
      return undefined;
    }

    let active = true;
    setSearchLoading(true);
    setSearchError(false);
    const apps = [...APP_LIST, ...(currentUser?.is_staff ? [ADMIN_APP] : [])]
      .filter((app) => `${t(app.i18n)} ${app.key}`.toLocaleLowerCase().includes(query));
    setSearchResults({ apps, problems: [], submissions: [], contests: [] });
    setSelectedSearchResult(null);
    const timer = window.setTimeout(async () => {
      let contentResults;
      try {
        contentResults = await searchContent(startSearch.trim());
      } catch {
        if (!active) return;
        setSearchResults({ apps, problems: [], submissions: [], contests: [] });
        setSearchError(true);
        setSearchLoading(false);
        return;
      }
      if (!active) return;

      setSearchResults({
        apps,
        problems: normalizeList(contentResults, 'problems'),
        submissions: currentUser ? normalizeList(contentResults, 'submissions') : [],
        contests: normalizeList(contentResults, 'contests')
      });
      setSearchError(false);
      setSearchLoading(false);
    }, 250);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [currentUser, isStartOpen, startSearch, t]);

  useEffect(() => {
    const timer = window.setInterval(() => setCurrentTime(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const refreshUnreadNotifications = useCallback(async () => {
    if (!currentUser) {
      setUnreadNotifications(0);
      setNotificationCountError('');
      return;
    }
    try {
      const response = await getUnreadNotificationCount();
      setUnreadNotifications(Number(response?.unread_count) || 0);
      setNotificationCountError('');
    } catch (error) {
      setNotificationCountError(error.message || t('notifications.loadFailed'));
    }
  }, [currentUser, t]);

  const closeNotifications = useCallback(() => setNotificationsOpen(false), []);
  const updateNotificationBadge = useCallback((count) => {
    setUnreadNotifications(count);
    setNotificationCountError('');
  }, []);

  useEffect(() => {
    refreshUnreadNotifications();
    if (!currentUser) return undefined;
    const timer = window.setInterval(refreshUnreadNotifications, 5000);
    return () => window.clearInterval(timer);
  }, [currentUser, refreshUnreadNotifications]);

  useEffect(() => {
    let active = true;
    if (!isAuthenticated) {
      setUnreadMessages(0);
      setMessageToast(null);
      setMessageCountError('');
      messageUnreadSnapshotRef.current = new Map();
      hasMessageUnreadSnapshotRef.current = false;
      groupUnreadCountRef.current = 0;
      return undefined;
    }

    messageUnreadSnapshotRef.current = new Map();
    hasMessageUnreadSnapshotRef.current = false;
    groupUnreadCountRef.current = 0;

    const pollMessages = async () => {
      const [conversationsResult, unreadResult, groupsResult, groupUnreadResult] = await Promise.allSettled([
        listConversations(),
        getUnreadMessageCount(),
        listGroups(),
        getUnreadGroupMessageCount()
      ]);
      if (!active) return;

      const directUnread = unreadResult.status === 'fulfilled'
        ? Number(unreadResult.value?.unread_count) || 0
        : 0;
      const groupUnread = groupUnreadResult.status === 'fulfilled'
        ? Number(groupUnreadResult.value?.unread_count) || 0
        : 0;
      if (unreadResult.status === 'fulfilled' && groupUnreadResult.status === 'fulfilled') {
        setUnreadMessages(directUnread + groupUnread);
        setMessageCountError('');
      } else {
        const failed = unreadResult.status === 'rejected' ? unreadResult.reason : groupUnreadResult.reason;
        setMessageCountError(failed?.message || t('messages.loadFailed'));
      }

      const conversations = conversationsResult.status === 'fulfilled'
        ? normalizeList(conversationsResult.value, 'conversations') : [];
      const groups = groupsResult.status === 'fulfilled'
        ? normalizeList(groupsResult.value, 'groups') : [];
      if (conversationsResult.status === 'rejected' && groupsResult.status === 'rejected') {
        setMessageCountError(conversationsResult.reason?.message || t('messages.loadFailed'));
        return;
      }

      const nextSnapshot = new Map([
        ...conversations.map((conversation) => [
          `direct:${conversation.id}`,
          Number(conversation.unread_count) || 0
        ]),
        ...groups.map((group) => [
          `group:${group.id}`,
          Number(group.unread_count) || 0
        ])
      ]);
      if (hasMessageUnreadSnapshotRef.current) {
        const newlyUnreadDirect = conversations
          .filter((conversation) => (
            (Number(conversation.unread_count) || 0) > (messageUnreadSnapshotRef.current.get(`direct:${conversation.id}`) || 0)
          ))
          .sort((left, right) => (
            new Date(right.latest_message_at || 0) - new Date(left.latest_message_at || 0)
          ));
        const newlyUnreadGroups = groups
          .filter((group) => (
            (Number(group.unread_count) || 0) > (messageUnreadSnapshotRef.current.get(`group:${group.id}`) || 0)
          ))
          .sort((left, right) => (
            new Date(right.latest_message_at || 0) - new Date(left.latest_message_at || 0)
          ));
        if (newlyUnreadDirect.length) {
          const conversation = newlyUnreadDirect[0];
          const peer = conversation.peer || {};
          setMessageToast({
            conversationId: conversation.id,
            username: peer.nickname || peer.username || t('messages.unknownUser'),
            preview: conversation.latest_message || '',
            isGroup: false
          });
        } else if (newlyUnreadGroups.length || (
          groupUnreadResult.status === 'fulfilled' && groupUnread > groupUnreadCountRef.current && groups.length
        )) {
          const group = newlyUnreadGroups[0] || groups[0];
          setMessageToast({
            groupId: group.id,
            username: group.name || t('messages.groupsTab'),
            preview: group.latest_message || '',
            isGroup: true
          });
        }
      }
      messageUnreadSnapshotRef.current = nextSnapshot;
      if (groupUnreadResult.status === 'fulfilled') groupUnreadCountRef.current = groupUnread;
      hasMessageUnreadSnapshotRef.current = true;
    };

    pollMessages();
    const timer = window.setInterval(pollMessages, 30000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [currentUser?.id, currentUser?.username, isAuthenticated, t]);

  useEffect(() => {
    if (!messageToast) return undefined;
    const timer = window.setTimeout(() => setMessageToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [messageToast]);

  const openMessageToast = () => {
    const conversationId = messageToast?.conversationId;
    const groupId = messageToast?.groupId;
    setMessageToast(null);
    openApp('messages', {
      ...(conversationId == null ? {} : { initialConversationId: conversationId }),
      ...(groupId == null ? {} : { initialGroupId: groupId })
    });
  };

  const rendered = useMemo(() => windows.map(win => {
    const C = win.Component;
    return (
      <Window
        key={win.id}
        id={win.id}
        title={win.title}
        zIndex={win.z}
        minimized={win.minimized}
        maximized={win.maximized}
        snapLayout={win.snapLayout}
        taskbarHeight={TASKBAR_HEIGHT}
        initialPos={win.pos}
        initialSize={win.size}
        onFocus={focusWindow}
        onClose={closeWindow}
        onMinimize={toggleMinimizeWindow}
        onMaximize={toggleMaximizeWindow}
        onSnap={snapWindow}
      >
        <C
          language={language}
          onLoginSuccess={onLoginSuccess}
          currentUser={currentUser}
          {...(win.props || {})}
        />
      </Window>
    );
  }), [windows, language, onLoginSuccess, currentUser, focusWindow, snapWindow]);

  return (
    <div className="desktop-root">
      <div
        className="desktop-background"
        style={{
          backgroundImage:
            `linear-gradient(
                135deg,
                rgba(0,60,130,.45),
                rgba(0,0,0,.55)
            ),
            url(${wallpaper})`
        }}
      />

      <div className="desktop-icons">
        {APP_LIST.map(app => {
          const AppIcon = app.icon;
          return (
            <div key={app.key} className="desktop-icon" title={app.key === 'messages' ? messageCountError || undefined : undefined} onDoubleClick={() => openApp(app.key)}>
              <div className={`icon-visual ${app.color}`}>
                <AppIcon size={30} strokeWidth={2} />
              </div>
              <div className="icon-label">{t(app.i18n)}</div>
              {app.key === 'messages' && unreadMessages > 0 && (
                <span className="desktop-app-unread">{unreadMessages > 99 ? '99+' : unreadMessages}</span>
              )}
            </div>
          );
        })}
        {currentUser?.is_staff && (
          <div className="desktop-icon" onDoubleClick={() => openApp('admin')}>
            <div className={`icon-visual ${ADMIN_APP.color}`}>
              <AdminIcon size={30} strokeWidth={2} />
            </div>
            <div className="icon-label">{t(ADMIN_APP.i18n)}</div>
          </div>
        )}
        {messageToast && (
          <div className="message-toast" role="status">
            <button type="button" className="message-toast-content" onClick={openMessageToast}>
              <span className="message-toast-icon"><Bell size={18} /></span>
              <span className="message-toast-copy">
                <strong>{t(messageToast.isGroup ? 'messages.newGroupMessageToast' : 'messages.newMessageToast', { user: messageToast.username })}</strong>
                {messageToast.preview && <small>{messageToast.preview}</small>}
              </span>
            </button>
            <button
              type="button"
              className="message-toast-close"
              aria-label={t('messages.dismissMessage')}
              onClick={() => setMessageToast(null)}
            >
              <X size={15} />
            </button>
          </div>
        )}
      </div>

      {rendered}

      <div className="taskbar">
        <button ref={startButtonRef} type="button" className="start" aria-label={t('desktop.start')} aria-expanded={isStartOpen} onClick={() => setIsStartOpen(open => !open)}>
          <LayoutGrid className="start-icon" size={22} />
          <span className="start-label">{t('desktop.start')}</span>
        </button>
        <div className="taskbar-windows">
          {windows.map(w => (
            <div key={w.id} className={`taskbar-item${w.id === activeWindowId ? ' active' : ''}`} onClick={() => taskbarClick(w.id)}>{w.title}</div>
          ))}
        </div>
        <div className="tray-right">
          <LanguageToggle variant="glass" />
          <div className="tray">{currentTime.toLocaleTimeString()}</div>
          {currentUser && (
            <div className="notification-center-anchor">
              <button
                ref={notificationButtonRef}
                type="button"
                className="notification-bell-button"
                aria-label={t('notifications.title')}
                aria-expanded={notificationsOpen}
                title={notificationCountError || t('notifications.title')}
                onClick={() => {
                  setIsStartOpen(false);
                  setNotificationsOpen((open) => !open);
                  if (notificationsOpen) refreshUnreadNotifications();
                }}
              >
                <Bell size={19} />
                {unreadNotifications > 0 && (
                  <span className="notification-unread-dot" aria-hidden="true" />
                )}
                {unreadNotifications > 0 && (
                  <span className="notification-unread-badge">{unreadNotifications > 99 ? '99+' : unreadNotifications}</span>
                )}
              </button>
              {notificationsOpen && (
                <NotificationCenter
                  currentUser={currentUser}
                  onClose={closeNotifications}
                  onUnreadCountChange={updateNotificationBadge}
                  triggerRef={notificationButtonRef}
                />
              )}
            </div>
          )}
        </div>
      </div>
      {isStartOpen && (
        <div className="start-menu" ref={startMenuRef}>
          <div className="start-menu-search">
            <Search className="start-menu-search-icon" size={18} />
            <input
              ref={startSearchRef}
              type="text"
              placeholder={t('desktop.search')}
              value={startSearch}
              onChange={(event) => setStartSearch(event.target.value)}
              aria-label={t('desktop.search')}
            />
            {startSearch && (
              <button type="button" className="start-menu-clear" onClick={() => setStartSearch('')} aria-label={t('desktop.clearSearch')}>
                <X size={16} />
              </button>
            )}
          </div>
          <div className="start-menu-content">
            {!startSearch.trim() ? (
              <div className="start-menu-section">
                <div className="start-menu-section-title">{t('desktop.pinned')}</div>
                <div className="start-menu-grid">
                  {[...APP_LIST, ...(currentUser?.is_staff ? [ADMIN_APP] : [])].map((app) => {
                    const AppIcon = app.icon;
                    return (
                      <button key={app.key} className="start-menu-item" title={app.key === 'messages' ? messageCountError || undefined : undefined} onClick={() => openSearchResult('app', app)}>
                        <div className={`start-menu-icon ${app.color}`}>
                          <AppIcon size={22} strokeWidth={2} />
                        </div>
                        <span>{t(app.i18n)}</span>
                        {app.key === 'messages' && unreadMessages > 0 && (
                          <span className="start-menu-app-unread">{unreadMessages > 99 ? '99+' : unreadMessages}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="start-menu-search-page">
                <nav className="start-menu-search-tabs" aria-label={t('desktop.searchCategories')}>
                  {searchTabs.map((tab) => (
                    <button
                      type="button"
                      key={tab.key}
                      className={searchCategory === tab.key ? 'active' : ''}
                      onClick={() => setSearchCategory(tab.key)}
                    >
                      {tab.label}
                    </button>
                  ))}
                </nav>
                <div className="start-menu-results">
                  <section className="start-menu-results-list" aria-label={t('desktop.searchResults')}>
                    <h3>{t('desktop.bestMatch')}</h3>
                    {searchLoading && <div className="start-menu-hint">{t('desktop.searching')}</div>}
                    {searchError && <div className="start-menu-hint error">{t('desktop.searchPartialError')}</div>}
                    {!searchLoading && !visibleSearchEntries.length && (
                      <div className="start-menu-hint">{t('desktop.noSearchResults')}</div>
                    )}
                    {visibleSearchEntries.map((entry) => {
                      const EntryIcon = entry.Icon;
                      const isSelected = selectedEntry?.kind === entry.kind && String(selectedEntry.id) === String(entry.id);
                      return (
                        <button
                          type="button"
                          key={`${entry.kind}-${entry.id}`}
                          className={`start-menu-result${isSelected ? ' selected' : ''}`}
                          onClick={() => setSelectedSearchResult(entry)}
                        >
                          <span className={`start-menu-result-icon ${entry.color}`}><EntryIcon size={19} /></span>
                          <span className="start-menu-result-copy">
                            <strong>{entry.title}</strong>
                            <small>{entry.subtitle}</small>
                          </span>
                        </button>
                      );
                    })}
                  </section>
                  <section className="start-menu-result-detail" aria-live="polite">
                    {selectedEntry ? (
                      <>
                        <div className={`start-menu-detail-icon ${selectedEntry.color}`}>
                          <selectedEntry.Icon size={34} />
                        </div>
                        <h2>{selectedEntry.title}</h2>
                        <p className="start-menu-detail-subtitle">{selectedEntry.subtitle}</p>
                        <p className="start-menu-detail-description">
                          {selectedEntry.description || t('desktop.noDescription')}
                        </p>
                        <button
                          type="button"
                          className="start-menu-open-result"
                          onClick={() => openSearchResult(selectedEntry.kind, selectedEntry.item)}
                        >
                          {t('desktop.openResult')}
                        </button>
                      </>
                    ) : (
                      <div className="start-menu-detail-empty">
                        {searchLoading ? t('desktop.searching') : t('desktop.selectSearchResult')}
                      </div>
                    )}
                  </section>
                </div>
              </div>
            )}
          </div>
          <div className="start-menu-footer">
            <div className="start-menu-footer-account">
              <UserAvatar
                user={currentUser}
                onLogout={onLogout}
                onOpenProfile={() => openAccountWindow('profile')}
                onOpenSettings={() => openAccountWindow('settings')}
                className="start-menu-account"
              />
              {currentUser && <span className="start-menu-account-name">{currentUser.username}</span>}
            </div>
            <div className="start-menu-footer-actions">
              <LanguageToggle variant="light" />
              {currentUser && (
                <button className="start-signout" onClick={() => { onLogout?.(); closeStartMenu(); }}>
                  <Power size={16} />
                  <span>{t('desktop.signOut')}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}