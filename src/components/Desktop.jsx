import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { BookOpen, Trophy, ListChecks, Code2, MessagesSquare, ShieldCheck, Search, LayoutGrid, Power, X, Bell, UsersRound, Folder, FileText } from 'lucide-react';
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
import wallpaperImg from "../assets/wallpaper.jpg";
import { desktopService } from '../services/desktopService';
import TextEditorWindow from './TextEditorWindow';
import FileExplorer from './FileExplorer';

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

// 内置壁纸：default 用项目自带图片，其余用 CSS 渐变（离线可用、零额外体积）
const WALLPAPERS = [
  { id: 'default', name: '默认', css: null },
  { id: 'dusk', name: '暮色', css: 'linear-gradient(135deg, #2b1055 0%, #7597de 100%)' },
  { id: 'ocean', name: '深海', css: 'linear-gradient(135deg, #0f2027 0%, #203a43 50%, #2c5364 100%)' },
  { id: 'forest', name: '森林', css: 'linear-gradient(135deg, #134e5e 0%, #71b280 100%)' },
  { id: 'sunset', name: '晚霞', css: 'linear-gradient(135deg, #ff7e5f 0%, #feb47b 100%)' },
  { id: 'aurora', name: '极光', css: 'linear-gradient(135deg, #0f0c29 0%, #302b63 50%, #24243e 100%)' },
];

const DEFAULT_POS = Object.freeze({ x: 120, y: 80 });
const DEFAULT_SIZE = Object.freeze({ w: 900, h: 560 });
const TASKBAR_HEIGHT = 70;
const ICON_GRID_COLUMN = 106;
const ICON_GRID_ROW = 112;
const appFoldersStorageKey = (user) => `veyth-desktop-app-folders:${user?.id ?? user?.username ?? 'guest'}`;

function readAppFolders(user) {
  if (!user) return {};
  try {
    const saved = window.localStorage.getItem(appFoldersStorageKey(user));
    const parsed = saved ? JSON.parse(saved) : {};
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function findFreeGridCell(startIndex, rowCount, columnCount, occupied) {
  const capacity = rowCount * columnCount;
  let index = Math.max(0, Math.min(capacity - 1, startIndex));
  while (occupied.has(index) && index < capacity - 1) index += 1;
  if (occupied.has(index)) {
    index = 0;
    while (occupied.has(index) && index < capacity - 1) index += 1;
  }
  occupied.add(index);
  return { row: index % rowCount, column: Math.floor(index / rowCount) };
}

function createDesktopGridLayout(items, savedPositions, rowCount, columnCount) {
  const occupied = new Set();
  const layout = {};
  items.forEach((item) => {
    const saved = savedPositions[item.key];
    if (!saved || !Number.isFinite(Number(saved.x)) || !Number.isFinite(Number(saved.y))) return;
    const row = Math.max(0, Math.min(rowCount - 1, Math.round(Number(saved.y) / ICON_GRID_ROW)));
    const column = Math.max(0, Math.min(columnCount - 1, Math.round(Number(saved.x) / ICON_GRID_COLUMN)));
    const startIndex = column * rowCount + row;
    layout[item.key] = findFreeGridCell(startIndex, rowCount, columnCount, occupied);
  });
  items.forEach((item) => {
    if (!layout[item.key]) layout[item.key] = findFreeGridCell(0, rowCount, columnCount, occupied);
  });
  return layout;
}

async function getFolderTreeItems(folderId) {
  const items = [];
  const visited = new Set([String(folderId)]);
  const visit = async (id) => {
    const children = await desktopService.listFiles(id);
    for (const child of children) {
      items.push(child);
      if (child.kind === 'folder' && !visited.has(String(child.id))) {
        visited.add(String(child.id));
        await visit(child.id);
      }
    }
  };
  await visit(folderId);
  return items;
}

async function getFolderTreeIds(folderId) {
  const items = await getFolderTreeItems(folderId);
  return new Set([String(folderId), ...items.filter((item) => item.kind === 'folder').map((item) => String(item.id))]);
}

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

export default function Desktop({ currentUser, onLoginSuccess, onLogout, adminEnabled = true }) {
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

  // ---- 桌面图标拖拽 / 右键菜单 / 虚拟文件 ----
  const [iconPositions, setIconPositions] = useState({});      // {key:{x,y}} 来自后端
  const [desktopFiles, setDesktopFiles] = useState([]);        // 桌面上的文件/文件夹
  const [desktopFilesError, setDesktopFilesError] = useState('');
  const [folderRefreshVersion, setFolderRefreshVersion] = useState(0);
  const [appFolders, setAppFolders] = useState(() => readAppFolders(currentUser));
  const [folderDeleteConfirmation, setFolderDeleteConfirmation] = useState(null);
  const [desktopGridRows, setDesktopGridRows] = useState(() => Math.max(1, Math.floor((window.innerHeight - 127) / ICON_GRID_ROW)));
  const [desktopGridColumns, setDesktopGridColumns] = useState(() => Math.max(1, Math.floor((window.innerWidth - 35) / ICON_GRID_COLUMN)));
  const [contextMenu, setContextMenu] = useState(null);        // {x,y,target:{type,key/id}}
  const [dragState, setDragState] = useState(null);            // {key,startX,startY,grabX,grabY,moved}
  const [dragPos, setDragPos] = useState(null);                // 拖拽中的实时位置 {x,y}
  const justDraggedRef = useRef(false);                        // 最近一次是否真的拖动过（供双击判断）
  const dragPendingRef = useRef(null);                         // mousedown 暂存的拖拽起点（不触发渲染）
  const dragPosRef = useRef(null);                             // 拖拽实时位置的 ref（供 mouseup 读取）
  const [editingFileId, setEditingFileId] = useState(null);    // 正在重命名的文件
  const [editName, setEditName] = useState('');
  const [wallpaper, setWallpaper] = useState(() => {
    try { return localStorage.getItem('veyth-wallpaper') || 'default'; } catch (_) { return 'default'; }
  });
  const [wallpaperPanel, setWallpaperPanel] = useState(false); // 壁纸选择面板
  const [customWallpaperUrl, setCustomWallpaperUrl] = useState('');
  const [customLoadingLogo, setCustomLoadingLogo] = useState(() => {
    try { return localStorage.getItem('veyth-loading-logo') || ''; } catch (_) { return ''; }
  }); // 自定义开机加载 Logo 链接
  const positionsRef = useRef(iconPositions);
  const appFoldersOwnerRef = useRef(appFoldersStorageKey(currentUser));
  const appFoldersLoadedRef = useRef(false);
  const GRID = 96;
  const desktopGridItems = useMemo(() => [
    ...APP_LIST.filter((app) => !appFolders[app.key]).map((app) => ({ key: app.key })),
    ...(currentUser?.is_staff && adminEnabled && !appFolders.admin ? [{ key: 'admin' }] : []),
    ...desktopFiles.map((file) => ({ key: `file-${file.id}` }))
  ], [appFolders, currentUser?.is_staff, adminEnabled, desktopFiles]);
  const desktopGridLayout = useMemo(
    () => createDesktopGridLayout(desktopGridItems, iconPositions, desktopGridRows, desktopGridColumns),
    [desktopGridItems, desktopGridColumns, desktopGridRows, iconPositions]
  );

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
    const apps = [...APP_LIST, ...(currentUser?.is_staff && adminEnabled ? [ADMIN_APP] : [])]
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

  // ---- 桌面图标：从后端加载位置与文件 ----
  const loadDesktop = useCallback(async () => {
    if (!currentUser) return;
    try {
      const [positions, files, pref] = await Promise.all([
        desktopService.getIcons().catch(() => ({})),
        desktopService.listFiles(),
        desktopService.getPreference(),
      ]);
      setIconPositions(positions || {});
      positionsRef.current = positions || {};
      setDesktopFiles(files);
      setDesktopFilesError('');
      if (pref?.wallpaper) setWallpaper(pref.wallpaper);
    } catch (error) {
      setDesktopFilesError(error.message || '无法读取桌面文件和文件夹。');
    }
  }, [currentUser]);

  useEffect(() => { loadDesktop(); }, [loadDesktop]);

  useEffect(() => {
    const updateGridSize = () => {
      setDesktopGridRows(Math.max(1, Math.floor((window.innerHeight - 127) / ICON_GRID_ROW)));
      setDesktopGridColumns(Math.max(1, Math.floor((window.innerWidth - 35) / ICON_GRID_COLUMN)));
    };
    window.addEventListener('resize', updateGridSize);
    return () => window.removeEventListener('resize', updateGridSize);
  }, []);

  // 位置变化同步到 ref（拖拽结束时据此落库）
  useEffect(() => { positionsRef.current = iconPositions; }, [iconPositions]);

  const moveExplorerItem = useCallback(async (item, targetFolderId) => {
    if (item.type === 'app') {
      setAppFolders((current) => {
        const next = { ...current };
        if (targetFolderId == null) delete next[item.key];
        else next[item.key] = targetFolderId;
        return next;
      });
      return;
    }
    if (item.kind === 'folder' && targetFolderId != null) {
      const descendants = await getFolderTreeIds(item.id);
      if (descendants.has(String(targetFolderId))) return;
    }
    const updated = await desktopService.updateFile(item.id, { parent: targetFolderId ?? null });
    setDesktopFiles((current) => {
      const remaining = current.filter((entry) => String(entry.id) !== String(item.id));
      return targetFolderId == null ? [...remaining, { ...updated, parent: null }] : remaining;
    });
    setFolderRefreshVersion((version) => version + 1);
  }, []);

  useEffect(() => {
    appFoldersOwnerRef.current = appFoldersStorageKey(currentUser);
    appFoldersLoadedRef.current = false;
    setAppFolders(readAppFolders(currentUser));
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser || appFoldersOwnerRef.current !== appFoldersStorageKey(currentUser)) return;
    if (!appFoldersLoadedRef.current) {
      appFoldersLoadedRef.current = true;
      return;
    }
    try {
      window.localStorage.setItem(appFoldersStorageKey(currentUser), JSON.stringify(appFolders));
    } catch (error) {
      console.error('Failed to save desktop app folders.', error);
    }
  }, [appFolders, currentUser]);

  // 拖拽：mousedown 只记起点不渲染；真正移动超过阈值才激活拖拽（fixed 跟随），松手吸附落库
  useEffect(() => {
    const onMove = (e) => {
      const pending = dragPendingRef.current;
      if (!pending) return;
      const dx = e.clientX - pending.startX;
      const dy = e.clientY - pending.startY;
      if (!pending.moved && Math.abs(dx) + Math.abs(dy) < 5) return;
      if (!pending.moved) {
        pending.moved = true;
        setDragState({ ...pending });
      }
      const desktop = document.querySelector('.desktop-icons');
      const rect = desktop ? desktop.getBoundingClientRect() : { left: 35, top: 35 };
      const x = Math.max(0, e.clientX - rect.left - pending.grabX);
      const y = Math.max(0, e.clientY - rect.top - pending.grabY);
      setDragPos({ x, y });
    };
    const onUp = (event) => {
      const pending = dragPendingRef.current;
      dragPendingRef.current = null;
      if (!pending || !pending.moved) return; // 没拖动过：交给 dblclick 正常处理
      justDraggedRef.current = true;
      setTimeout(() => { justDraggedRef.current = false; }, 300);
      const dropTarget = document.elementFromPoint?.(event.clientX, event.clientY)?.closest('[data-folder-id]');
      if (dropTarget && pending.item) {
        const targetFolderId = dropTarget.dataset.folderId;
        if (String(targetFolderId) !== String(pending.item.id)) {
          if (pending.item.kind === 'folder') {
            try {
              const path = JSON.parse(dropTarget.closest('.file-explorer')?.dataset.folderPath || '[]');
              if (path.some((id) => String(id) === String(pending.item.id))) {
                setDragState(null);
                setDragPos(null);
                return;
              }
            } catch {
              setDragState(null);
              setDragPos(null);
              return;
            }
          }
          setDragState(null);
          setDragPos(null);
          moveExplorerItem(pending.item, targetFolderId).catch((error) => {
            setDesktopFilesError(error.message || '无法将项目移入文件夹。');
          });
          return;
        }
      }
      setDragState(null);
      const desktop = document.querySelector('.desktop-icons');
      const rect = desktop?.getBoundingClientRect();
      const finalPos = rect ? {
        x: event.clientX - rect.left - pending.grabX,
        y: event.clientY - rect.top - pending.grabY
      } : dragPosRef.current;
      setDragPos(null);
      if (finalPos) {
        const row = Math.max(0, Math.min(desktopGridRows - 1, Math.round(finalPos.y / ICON_GRID_ROW)));
        const column = Math.max(0, Math.min(desktopGridColumns - 1, Math.round(finalPos.x / ICON_GRID_COLUMN)));
        const occupied = new Set(Object.entries(desktopGridLayout)
          .filter(([key]) => key !== pending.key)
          .map(([, cell]) => cell.column * desktopGridRows + cell.row));
        const cell = findFreeGridCell(
          column * desktopGridRows + row,
          desktopGridRows,
          desktopGridColumns,
          occupied
        );
        const next = {
          ...positionsRef.current,
          [pending.key]: { x: cell.column * ICON_GRID_COLUMN, y: cell.row * ICON_GRID_ROW }
        };
        setIconPositions(next);
        positionsRef.current = next;
        if (currentUser) {
          const icons = Object.entries(next).map(([k, p]) => ({ key: k, x: p.x, y: p.y }));
          desktopService.saveIcons(icons).catch((error) => {
            console.error('Failed to save desktop icon positions.', error);
          });
        }
      }
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [currentUser, desktopGridColumns, desktopGridLayout, desktopGridRows, moveExplorerItem]);

  // dragPos 同步到 ref，供 mouseup 读取最终位置
  useEffect(() => { dragPosRef.current = dragPos; }, [dragPos]);

  // 点击空白处关闭右键菜单
  useEffect(() => {
    if (!contextMenu) return undefined;
    const close = () => setContextMenu(null);
    window.addEventListener('mousedown', close);
    window.addEventListener('contextmenu', close);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('contextmenu', close);
    };
  }, [contextMenu]);

  const startDrag = (e, key, item) => {
    if (e.button !== 0) return;
    // 只在 ref 里记录起点，不触发 setState —— 保证单击/双击不引起重渲染
    const iconEl = e.currentTarget;
    const iconRect = iconEl.getBoundingClientRect();
    const grabX = e.clientX - iconRect.left;
    const grabY = e.clientY - iconRect.top;
    dragPendingRef.current = {
      key, startX: e.clientX, startY: e.clientY, grabX, grabY,
      item, moved: false,
    };
  };

  const iconProps = (key) => {
    const dragging = dragState?.key === key;
    const cell = desktopGridLayout[key] || { row: 0, column: 0 };
    const style = {
      gridRow: cell.row + 1,
      gridColumn: cell.column + 1
    };
    if (dragging && dragPos) {
      style.transform = `translate(${dragPos.x - cell.column * ICON_GRID_COLUMN}px, ${dragPos.y - cell.row * ICON_GRID_ROW}px)`;
    } else {
      style.transform = undefined;
    }
    return { className: `desktop-icon${dragging ? ' dragging' : ''}`, style };
  };

  const handleContextMenu = (e, target) => {
    e.preventDefault();
    e.stopPropagation();
    const x = Math.min(e.clientX, window.innerWidth - 200);
    const y = Math.min(e.clientY, window.innerHeight - 180);
    setContextMenu({ x, y, target });
  };

  const chooseWallpaper = async (id) => {
    setWallpaper(id);
    try { localStorage.setItem('veyth-wallpaper', id); } catch (_) {}
    setWallpaperPanel(false);
    if (currentUser) {
      try { await desktopService.savePreference(id); } catch (_) { /* 保存失败仅影响持久化 */ }
    }
  };

  const applyCustomWallpaper = async () => {
    const url = customWallpaperUrl.trim();
    if (!url) return;
    const value = `url:${url}`;
    setWallpaper(value);
    try { localStorage.setItem('veyth-wallpaper', value); } catch (_) {}
    setWallpaperPanel(false);
    if (currentUser) {
      try { await desktopService.savePreference(value); } catch (_) { /* 保存失败仅影响持久化 */ }
    }
  };

  // 自定义开机加载动画 Logo：本地即时生效，超级管理员同时保存到站点设置
  const applyLoadingLogo = async (url) => {
    const value = (url || '').trim();
    try {
      if (value) localStorage.setItem('veyth-loading-logo', value);
      else localStorage.removeItem('veyth-loading-logo');
    } catch (_) {}
    setCustomLoadingLogo(value);
    if (value && currentUser?.is_superuser) {
      try { await desktopService.saveSiteSettings({ loading_logo: value }); } catch (_) {}
    }
  };

  const handleDesktopDrop = async (event, targetFolderId = null) => {
    event.preventDefault();
    event.stopPropagation();
    const raw = event.dataTransfer.getData('application/x-veyth-desktop-item');
    if (!raw) return;
    try {
      const item = JSON.parse(raw);
      if (item.kind === 'folder' && String(item.id) === String(targetFolderId)) return;
      await moveExplorerItem(item, targetFolderId);
    } catch (error) {
      setDesktopFilesError(error.message || '无法移动桌面项目。');
    }
  };

  const createDesktopItem = async (kind) => {
    setContextMenu(null);
    if (!currentUser) return;
    const name = kind === 'folder' ? '新建文件夹' : '新建文本文档.txt';
    try {
      const file = await desktopService.createFile(name, kind, null, {
        x: 20, y: 20 + desktopFiles.length * GRID,
      });
      setDesktopFiles(prev => [...prev, file]);
      if (kind !== 'folder') openTextFile(file);
    } catch (error) {
      setDesktopFilesError(error.message || '无法创建桌面项目。');
    }
  };

  const openTextFile = (file) => {
    createWindow({
      key: `text-${file.id}`,
      title: file.name,
      Component: TextEditorWindow,
      props: {
        fileId: file.id, initialName: file.name, initialContent: file.content || '',
        onSave: async (name, content) => {
          const updated = await desktopService.updateFile(file.id, { name, content });
          setDesktopFiles(prev => prev.map(f => f.id === file.id ? { ...f, ...updated } : f));
          setFolderRefreshVersion((version) => version + 1);
        },
      },
    });
  };

  const openFolder = (folder) => {
    const apps = [
      ...APP_LIST.map((app) => ({
        kind: 'app',
        key: app.key,
        title: t(app.i18n),
        icon: app.icon
      })),
      ...(currentUser?.is_staff && adminEnabled ? [{
        kind: 'app',
        key: 'admin',
        title: t(ADMIN_APP.i18n),
        icon: ADMIN_APP.icon
      }] : [])
    ];
    createWindow({
      key: `folder-${folder.id}`,
      title: folder.name,
      Component: FileExplorer,
      props: {
        folder,
        apps,
        appFolders,
        refreshVersion: folderRefreshVersion,
        onOpenApp: (key) => openApp(key),
        onOpenFile: openTextFile,
        onMoveItem: moveExplorerItem,
        onCreateItem: async (kind, parent) => {
          const name = kind === 'folder' ? '新建文件夹' : '新建文本文档.txt';
          const file = await desktopService.createFile(name, kind, parent);
          if (parent == null) setDesktopFiles((current) => [...current, file]);
          setFolderRefreshVersion((version) => version + 1);
          return file;
        },
        onRenameItem: async (item, name) => {
          const updated = await desktopService.updateFile(item.id, { name });
          setDesktopFiles((current) => current.map((file) => (
            String(file.id) === String(item.id) ? { ...file, ...updated } : file
          )));
          if (item.kind === 'folder') {
            setWindows((current) => current.map((win) => (
              String(win.props?.folder?.id) === String(item.id)
                ? { ...win, title: updated.name, props: { ...win.props, folder: updated } }
                : win
            )));
          }
          setFolderRefreshVersion((version) => version + 1);
          return updated;
        },
        onDeleteFile: async (file) => {
          await desktopService.deleteFile(file.id);
          setDesktopFiles((current) => current.filter((entry) => String(entry.id) !== String(file.id)));
          setFolderRefreshVersion((version) => version + 1);
        },
        onDeleteFolder: async (target, deleteContents) => {
          const children = await getFolderTreeItems(target.id);
          const removedFolderIds = deleteContents
            ? await getFolderTreeIds(target.id)
            : new Set([String(target.id)]);
          if (!deleteContents) {
            for (const child of children) {
              await desktopService.updateFile(child.id, { parent: null });
            }
            setDesktopFiles((current) => [
              ...current.filter((entry) => String(entry.id) !== String(target.id)),
              ...children.map((child) => ({ ...child, parent: null }))
            ]);
          } else {
            setDesktopFiles((current) => current.filter((entry) => String(entry.id) !== String(target.id)));
          }
          await desktopService.deleteFile(target.id);
          setAppFolders((current) => Object.fromEntries(Object.entries(current).filter(
            ([, folderId]) => !removedFolderIds.has(String(folderId))
          )));
          setFolderRefreshVersion((version) => version + 1);
        }
      }
    });
  };

  const deleteDesktopItem = async (file) => {
    setContextMenu(null);
    if (!currentUser) return;
    if (file.kind === 'folder') {
      setFolderDeleteConfirmation(file);
      return;
    }
    try {
      await desktopService.deleteFile(file.id);
      setDesktopFiles(prev => prev.filter(f => String(f.id) !== String(file.id)));
      setFolderRefreshVersion((version) => version + 1);
    } catch (error) {
      console.error('Failed to delete a desktop file.', error);
    }
  };

  const confirmDeleteDesktopFolder = async (deleteContents) => {
    const folder = folderDeleteConfirmation;
    if (!folder) return;
    setFolderDeleteConfirmation(null);
    try {
      const children = await getFolderTreeItems(folder.id);
      const removedFolderIds = deleteContents
        ? await getFolderTreeIds(folder.id)
        : new Set([String(folder.id)]);
      if (!deleteContents) {
        for (const child of children) {
          await desktopService.updateFile(child.id, { parent: null });
        }
        setDesktopFiles((current) => [
          ...current.filter((entry) => String(entry.id) !== String(folder.id)),
          ...children.map((child) => ({ ...child, parent: null }))
        ]);
      } else {
        setDesktopFiles((current) => current.filter((entry) => String(entry.id) !== String(folder.id)));
      }
      await desktopService.deleteFile(folder.id);
      setAppFolders((current) => Object.fromEntries(
        Object.entries(current).filter(([, folderId]) => !removedFolderIds.has(String(folderId)))
      ));
      setFolderRefreshVersion((version) => version + 1);
    } catch (error) {
      console.error('Failed to delete a desktop folder.', error);
    }
  };

  const startRename = (file) => {
    setContextMenu(null);
    setEditingFileId(file.id);
    setEditName(file.name);
  };

  const commitRename = async (file) => {
    setEditingFileId(null);
    const name = editName.trim();
    if (!name || name === file.name) return;
    try {
      const updated = await desktopService.updateFile(file.id, { name });
      setDesktopFiles(prev => prev.map(f => f.id === file.id ? { ...f, ...updated } : f));
    } catch (_) { /* 忽略改名失败 */ }
  };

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
          {...(win.Component === FileExplorer ? { appFolders, refreshVersion: folderRefreshVersion } : {})}
        />
      </Window>
    );
  }), [windows, language, onLoginSuccess, currentUser, focusWindow, snapWindow, appFolders, folderRefreshVersion]);

  return (
    <div className="desktop-root">
      <div
        className="desktop-background"
        style={{
          backgroundImage: (() => {
            if (wallpaper.startsWith('url:')) {
              return `linear-gradient(135deg, rgba(0,60,130,.45), rgba(0,0,0,.55)), url(${wallpaper.slice(4)})`;
            }
            const wp = WALLPAPERS.find(w => w.id === wallpaper) || WALLPAPERS[0];
            if (wp.css) return wp.css;
            return `linear-gradient(135deg, rgba(0,60,130,.45), rgba(0,0,0,.55)), url(${wallpaperImg})`;
          })()
        }}
      />

      {desktopFilesError && (
        <div className="desktop-file-error" role="alert">
          <span>{desktopFilesError}</span>
          <button type="button" aria-label="关闭" onClick={() => setDesktopFilesError('')}>
            <X size={14} />
          </button>
        </div>
      )}

      <div
        className="desktop-icons"
        onDragOver={(event) => {
          if (event.dataTransfer.types.includes('application/x-veyth-desktop-item')) event.preventDefault();
        }}
        onDrop={(event) => handleDesktopDrop(event)}
        onContextMenu={(e) => handleContextMenu(e, { type: 'desktop' })}
      >
        {APP_LIST.filter((app) => !appFolders[app.key]).map((app) => {
          const AppIcon = app.icon;
          const ip = iconProps(app.key);
          return (
            <div
              key={app.key}
              className={ip.className}
              style={ip.style}
              data-app-key={app.key}
              title={app.key === 'messages' ? messageCountError || undefined : undefined}
              onMouseDown={(e) => startDrag(e, app.key, { type: 'app', kind: 'app', key: app.key })}
              onDoubleClick={() => { if (!justDraggedRef.current) openApp(app.key); }}
              onContextMenu={(e) => handleContextMenu(e, { type: 'app', key: app.key, name: t(app.i18n) })}
            >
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
        {currentUser?.is_staff && adminEnabled && !appFolders.admin && (() => {
          const ip = iconProps('admin');
          return (
          <div
            className={ip.className}
            style={ip.style}
            data-app-key="admin"
            onMouseDown={(e) => startDrag(e, 'admin', { type: 'app', kind: 'app', key: 'admin' })}
            onDoubleClick={() => { if (!justDraggedRef.current) openApp('admin'); }}
            onContextMenu={(e) => handleContextMenu(e, { type: 'app', key: 'admin', name: t(ADMIN_APP.i18n) })}
          >
            <div className={`icon-visual ${ADMIN_APP.color}`}>
              <AdminIcon size={30} strokeWidth={2} />
            </div>
            <div className="icon-label">{t(ADMIN_APP.i18n)}</div>
          </div>
          );
        })()}
        {desktopFiles.map((file) => {
          const fkey = `file-${file.id}`;
          const ip = iconProps(fkey);
          const FileIcon = file.kind === 'folder' ? Folder : FileText;
          return (
            <div
              key={file.id}
              className={ip.className}
              style={ip.style}
              data-folder-id={file.kind === 'folder' ? file.id : undefined}
              onDragOver={(event) => {
                if (file.kind === 'folder' && event.dataTransfer.types.includes('application/x-veyth-desktop-item')) event.preventDefault();
              }}
              onDrop={(event) => {
                if (file.kind === 'folder') handleDesktopDrop(event, file.id);
              }}
              onMouseDown={(e) => startDrag(e, fkey, { type: 'file', kind: file.kind, id: file.id })}
              onDoubleClick={() => {
                if (justDraggedRef.current) return;
                if (file.kind === 'folder') openFolder(file);
                else openTextFile(file);
              }}
              onContextMenu={(e) => handleContextMenu(e, { type: 'file', file })}
            >
              <div className={`icon-visual ${file.kind === 'folder' ? 'icon-amber' : 'icon-blue'}`}>
                <FileIcon size={30} strokeWidth={2} />
              </div>
              {editingFileId === file.id ? (
                <input
                  className="icon-rename-input"
                  value={editName}
                  autoFocus
                  onChange={(e) => setEditName(e.target.value)}
                  onBlur={() => commitRename(file)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.target.blur();
                    if (e.key === 'Escape') { setEditName(file.name); setEditingFileId(null); }
                  }}
                  onMouseDown={(e) => e.stopPropagation()}
                  onDoubleClick={(e) => e.stopPropagation()}
                />
              ) : (
                <div className="icon-label" title={file.name}>{file.name}</div>
              )}
            </div>
          );
        })}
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

      {folderDeleteConfirmation && (
        <div className="file-explorer-dialog-backdrop" role="presentation">
          <section className="file-explorer-delete-dialog" role="alertdialog" aria-modal="true" aria-labelledby="desktop-folder-delete-title">
            <h2 id="desktop-folder-delete-title">删除文件夹</h2>
            <p>是否一并删除文件夹内文件？</p>
            <strong>{folderDeleteConfirmation.name}</strong>
            <div className="file-explorer-dialog-actions">
              <button type="button" onClick={() => setFolderDeleteConfirmation(null)}>取消</button>
              <button type="button" onClick={() => confirmDeleteDesktopFolder(false)}>保留内容并移出</button>
              <button type="button" className="danger" onClick={() => confirmDeleteDesktopFolder(true)}>一并删除</button>
            </div>
          </section>
        </div>
      )}

      {contextMenu && (
        <div
          className="desktop-context-menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onMouseDown={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
        >
          {contextMenu.target.type === 'desktop' ? (
            <>
              <button type="button" onClick={() => createDesktopItem('file')}>新建文本文件</button>
              <button type="button" onClick={() => createDesktopItem('folder')}>新建文件夹</button>
              <button type="button" onClick={() => { setWallpaperPanel(true); setContextMenu(null); }}>更换壁纸</button>
            </>
          ) : contextMenu.target.type === 'file' ? (
            <>
              <button type="button" onClick={() => {
                if (contextMenu.target.file.kind === 'folder') openFolder(contextMenu.target.file);
                else openTextFile(contextMenu.target.file);
                setContextMenu(null);
              }}>
                {contextMenu.target.file.kind === 'folder' ? '打开' : '编辑'}
              </button>
              <button type="button" onClick={() => startRename(contextMenu.target.file)}>重命名</button>
              <button type="button" className="danger" onClick={() => deleteDesktopItem(contextMenu.target.file)}>删除</button>
            </>
          ) : (
            <div className="context-menu-disabled">{contextMenu.target.name}</div>
          )}
        </div>
      )}

      {wallpaperPanel && (
        <div
          className="wallpaper-panel"
          onMouseDown={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
        >
          <div className="wallpaper-panel-head">
            <h3>更换壁纸</h3>
            <button type="button" className="wallpaper-panel-close" onClick={() => setWallpaperPanel(false)} aria-label="关闭">
              <X size={18} />
            </button>
          </div>
          <div className="wallpaper-grid">
            {WALLPAPERS.map(wp => (
              <div key={wp.id} className={`wallpaper-item${wallpaper === wp.id ? ' active' : ''}`}>
                <div
                  style={{
                    width: '100%', height: '100%', borderRadius: 8,
                    backgroundImage: wp.css || `linear-gradient(135deg, rgba(0,60,130,.45), rgba(0,0,0,.55)), url(${wallpaperImg})`,
                    backgroundSize: 'cover', backgroundPosition: 'center',
                  }}
                  onClick={() => chooseWallpaper(wp.id)}
                  title={wp.name}
                />
                <div className="wallpaper-name">{wp.name}</div>
              </div>
            ))}
            <div className={`wallpaper-item${wallpaper.startsWith('url:') ? ' active' : ''}`}>
              <div
                className="wallpaper-custom-preview"
                onClick={() => document.getElementById('wallpaper-url-input')?.focus()}
                title="自定义链接"
              >
                <span>链接</span>
              </div>
              <div className="wallpaper-name">自定义</div>
            </div>
          </div>
          <div className="wallpaper-custom-row">
            <input
              id="wallpaper-url-input"
              type="text"
              placeholder="粘贴图片链接（http/https）"
              value={customWallpaperUrl}
              onChange={(e) => setCustomWallpaperUrl(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') applyCustomWallpaper(); }}
            />
            <button type="button" onClick={applyCustomWallpaper}>应用</button>
          </div>
          <div className="wallpaper-custom-row" style={{ marginTop: 10 }}>
            <input
              id="loading-logo-url-input"
              type="text"
              placeholder="开机加载 Logo 链接（留空用默认 OJ Logo）"
              value={customLoadingLogo}
              onChange={(e) => setCustomLoadingLogo(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') applyLoadingLogo(e.target.value); }}
            />
            <button type="button" onClick={() => applyLoadingLogo(customLoadingLogo)}>应用</button>
            <button type="button" onClick={() => applyLoadingLogo('')}>默认</button>
          </div>
        </div>
      )}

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
                  {[...APP_LIST, ...(currentUser?.is_staff && adminEnabled ? [ADMIN_APP] : [])].map((app) => {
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