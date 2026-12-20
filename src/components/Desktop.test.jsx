import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import Desktop from './Desktop';
import { LanguageProvider } from '../context/languageContext';
import { searchContent } from '../services/judgeService';
import { getUnreadNotificationCount } from '../services/notificationService';
import {
  getUnreadGroupMessageCount,
  getUnreadMessageCount,
  listConversations,
  listGroups
} from '../services/messageService';

jest.mock('react-router-dom', () => ({ useNavigate: () => jest.fn() }), { virtual: true });
jest.mock('./Window', () => {
  const ReactModule = require('react');
  return ({ children, title }) => ReactModule.createElement('section', { 'data-testid': 'desktop-window' }, title, children);
});
jest.mock('../pages/Problems', () => () => null);
jest.mock('../pages/Contests', () => ({ initialContestId }) => `Contest ${initialContestId || ''}`);
jest.mock('../pages/Submissions', () => () => null);
jest.mock('../pages/online_ide', () => () => null);
jest.mock('../pages/Messages', () => ({ initialConversationId, initialGroupId }) => `Messages window ${initialConversationId || initialGroupId || ''}`);
jest.mock('../pages/Teams', () => () => 'Teams window');
jest.mock('../pages/Admin', () => () => null);
jest.mock('../pages/ProblemDetail', () => ({ problemId }) => `Problem ${problemId}`);
jest.mock('../pages/SubmissionDetail', () => ({ submissionId }) => `Submission ${submissionId}`);
jest.mock('../pages/Profile', () => () => 'Profile window');
jest.mock('../pages/Settings', () => () => 'Settings window');
jest.mock('./NotificationCenter', () => () => null);
jest.mock('./LanguageToggle', () => () => null);
jest.mock('../services/judgeService', () => ({
  normalizeSubmissionStatus: (status) => status,
  searchContent: jest.fn()
}));
jest.mock('../services/notificationService', () => ({
  getUnreadNotificationCount: jest.fn().mockResolvedValue({ unread_count: 0 })
}));
jest.mock('../services/messageService', () => ({
  getUnreadGroupMessageCount: jest.fn(),
  getUnreadMessageCount: jest.fn(),
  listConversations: jest.fn(),
  listGroups: jest.fn()
}));

describe('Desktop search and account placement', () => {
  beforeEach(() => {
    window.localStorage.setItem('veyth-language', 'zh');
    searchContent.mockResolvedValue({
      query: 'sample',
      problems: [{ id: 12, title: 'Sample Problem', description: 'Find the sample answer', difficulty: 'Easy' }],
      submissions: [{ id: 23, problem_id: 12, problem_title: 'Sample Problem', status: 'Accepted' }],
      contests: [{ id: 34, title: 'Sample Contest', description: 'A sample contest', status: 'Upcoming' }]
    });
    listConversations.mockResolvedValue({ results: [] });
    listGroups.mockResolvedValue({ results: [] });
    getUnreadMessageCount.mockResolvedValue({ unread_count: 0 });
    getUnreadGroupMessageCount.mockResolvedValue({ unread_count: 0 });
  });

  afterEach(() => {
    jest.useRealTimers();
    window.localStorage.removeItem('veyth-language');
    jest.clearAllMocks();
  });

  const renderDesktop = () => render(
    <LanguageProvider>
      <Desktop currentUser={{ username: 'alice', email: 'alice@example.com' }} />
    </LanguageProvider>
  );

  test('shows search results in a selectable split view and opens selected results', async () => {
    renderDesktop();

    fireEvent.click(screen.getByRole('button', { name: '开始' }));
    fireEvent.change(screen.getByRole('textbox', { name: /搜索应用/ }), { target: { value: 'sample' } });

    expect(await screen.findByRole('heading', { name: 'Sample Problem' })).toBeInTheDocument();
    expect(screen.getByText('Find the sample answer')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sample Contest/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Sample Contest/ }));
    expect(screen.getByRole('heading', { name: 'Sample Contest' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '打开' }));
    expect(await screen.findByTestId('desktop-window')).toHaveTextContent('Contest 34');
  });

  test('places the avatar in the start menu instead of the taskbar tray', async () => {
    renderDesktop();
    fireEvent.click(screen.getByRole('button', { name: '开始' }));

    await waitFor(() => expect(getUnreadNotificationCount).toHaveBeenCalled());
    expect(document.querySelector('.start-menu-footer .avatar-button')).toBeInTheDocument();
    expect(document.querySelector('.tray-right .avatar-button')).not.toBeInTheDocument();
    jest.spyOn(document.querySelector('.start-menu-account'), 'getBoundingClientRect').mockReturnValue({
      left: 40,
      top: 650,
      right: 82,
      bottom: 692,
      width: 42,
      height: 42,
      x: 40,
      y: 650,
      toJSON: () => ({})
    });
    fireEvent.click(screen.getByRole('button', { name: '打开账户菜单' }));
    expect(screen.getByRole('dialog', { name: '账户菜单' })).toBeInTheDocument();
    expect(document.querySelector('.account-menu-popup').style.position).toBe('fixed');
    expect(document.querySelector('.account-menu-popup')).toHaveClass('user-dropdown');
    expect(document.querySelector('.account-menu-popup').style.width).toBe('380px');
    expect(document.querySelector('.account-menu-popup').style.bottom).toBe(`${window.innerHeight - 650 + 12}px`);
    expect(screen.getByText('alice@example.com')).toBeInTheDocument();
    expect(screen.getByText('我的账户')).toBeInTheDocument();
  });

  test('opens account pages as desktop windows from the account menu', async () => {
    renderDesktop();
    fireEvent.click(screen.getByRole('button', { name: '开始' }));
    fireEvent.click(screen.getByRole('button', { name: '打开账户菜单' }));
    const profileAction = screen.getByRole('menuitem', { name: /个人中心/ });
    fireEvent.mouseDown(profileAction);
    expect(screen.getByRole('dialog', { name: '账户菜单' })).toBeInTheDocument();
    fireEvent.click(profileAction);

    expect(screen.getByTestId('desktop-window')).toHaveTextContent('Profile window');
    expect(screen.getByTestId('desktop-window')).toHaveTextContent('个人资料');

    fireEvent.click(screen.getByRole('button', { name: '开始' }));
    fireEvent.click(screen.getByRole('button', { name: '打开账户菜单' }));
    const settingsAction = screen.getByRole('menuitem', { name: /设置/ });
    fireEvent.mouseDown(settingsAction);
    expect(screen.getByRole('dialog', { name: '账户菜单' })).toBeInTheDocument();
    fireEvent.click(settingsAction);
    const windows = await screen.findAllByTestId('desktop-window');
    expect(windows).toHaveLength(2);
    expect(windows[1]).toHaveTextContent('Settings window');
  });

  test('opens Messages from the desktop and places it before Admin in the Start menu', async () => {
    render(
      <LanguageProvider>
        <Desktop currentUser={{ id: 2, username: 'alice', is_staff: true }} />
      </LanguageProvider>
    );

    const desktopApps = Array.from(document.querySelectorAll('.desktop-icons .desktop-icon'))
      .map((item) => item.textContent.trim());
    expect(desktopApps.indexOf('私信')).toBeGreaterThanOrEqual(0);
    expect(desktopApps.indexOf('管理后台')).toBeGreaterThan(desktopApps.indexOf('私信'));

    fireEvent.click(screen.getByRole('button', { name: '开始' }));
    fireEvent.click(screen.getByRole('button', { name: '私信' }));
    expect(await screen.findByTestId('desktop-window')).toHaveTextContent('Messages window');

    fireEvent.click(screen.getByRole('button', { name: '开始' }));
    const appNames = Array.from(document.querySelectorAll('.start-menu-grid .start-menu-item'))
      .map((item) => item.textContent.trim());
    expect(appNames.indexOf('私信')).toBeGreaterThanOrEqual(0);
    expect(appNames.indexOf('管理后台')).toBeGreaterThan(appNames.indexOf('私信'));
  });

  test('opens Teams from desktop and Start menu before the admin app', async () => {
    render(
      <LanguageProvider>
        <Desktop currentUser={{ id: 2, username: 'alice', is_staff: true }} />
      </LanguageProvider>
    );

    const desktopApps = Array.from(document.querySelectorAll('.desktop-icons .desktop-icon'))
      .map((item) => item.textContent.trim());
    expect(desktopApps.indexOf('团队')).toBeGreaterThanOrEqual(0);
    expect(desktopApps.indexOf('管理后台')).toBeGreaterThan(desktopApps.indexOf('团队'));

    fireEvent.click(screen.getByRole('button', { name: '开始' }));
    fireEvent.click(screen.getByRole('button', { name: '团队' }));
    expect(await screen.findByTestId('desktop-window')).toHaveTextContent('Teams window');
  });

  test('opens a desktop folder and shows its child files', async () => {
    desktopService.listFiles.mockImplementation((parent = null) => Promise.resolve(
      parent == null
        ? [
          { id: 61, name: 'Documents', kind: 'folder', parent: null },
          { id: 62, name: 'notes.txt', kind: 'file', parent: null }
        ]
        : [{ id: 63, name: 'inside.txt', kind: 'file', parent: 61 }]
    ));
    render(
      <LanguageProvider>
        <Desktop currentUser={{ id: 9, username: 'alice' }} />
      </LanguageProvider>
    );

    fireEvent.doubleClick(await screen.findByText('Documents'));
    expect(await screen.findByRole('button', { name: 'inside.txt' })).toBeInTheDocument();
    expect(desktopService.listFiles).toHaveBeenLastCalledWith(61);

    const noteIcon = await screen.findByText('notes.txt');
    const explorer = document.querySelector('.file-explorer');
    const originalElementFromPoint = document.elementFromPoint;
    document.elementFromPoint = jest.fn(() => explorer);
    fireEvent.mouseDown(noteIcon.closest('.desktop-icon'), { button: 0, clientX: 5, clientY: 5 });
    fireEvent.mouseMove(window, { clientX: 25, clientY: 25 });
    fireEvent.mouseUp(window, { clientX: 25, clientY: 25 });
    await waitFor(() => expect(desktopService.updateFile).toHaveBeenCalledWith(62, { parent: '61' }));
    document.elementFromPoint = originalElementFromPoint;
  });

  test('moves an application into a desktop folder with mouse dragging', async () => {
    desktopService.listFiles.mockResolvedValue([
      { id: 71, name: 'Archive', kind: 'folder', parent: null }
    ]);
    render(
      <LanguageProvider>
        <Desktop currentUser={{ id: 9, username: 'alice' }} />
      </LanguageProvider>
    );

    const app = await waitFor(() => document.querySelector('[data-app-key="messages"]'));
    const folder = await screen.findByText('Archive');
    const folderIcon = folder.closest('[data-folder-id]');
    const originalElementFromPoint = document.elementFromPoint;
    document.elementFromPoint = jest.fn(() => folderIcon);

    fireEvent.mouseDown(app, { button: 0, clientX: 5, clientY: 5 });
    fireEvent.mouseMove(window, { clientX: 30, clientY: 30 });
    fireEvent.mouseUp(window, { clientX: 30, clientY: 30 });

    await waitFor(() => expect(document.querySelector('[data-app-key="messages"]')).not.toBeInTheDocument());
    expect(JSON.parse(window.localStorage.getItem('veyth-desktop-app-folders:9'))).toEqual({ messages: '71' });
    document.elementFromPoint = originalElementFromPoint;
  });

  test('polls for new private messages and opens the notified conversation', async () => {
    jest.useFakeTimers();
    listConversations.mockResolvedValueOnce({ results: [{
      id: 5,
      peer: { username: 'bob', nickname: 'Bob' },
      latest_message: '之前的消息',
      unread_count: 0,
      latest_message_at: '2026-12-01T10:00:00Z'
    }] });

    renderDesktop();

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    listConversations.mockResolvedValue({ results: [{
      id: 5,
      peer: { username: 'bob', nickname: 'Bob' },
      latest_message: '新消息来了',
      unread_count: 1,
      latest_message_at: '2026-12-01T10:01:00Z'
    }] });
    getUnreadMessageCount.mockResolvedValue({ unread_count: 1 });

    await act(async () => {
      jest.advanceTimersByTime(30000);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByRole('status')).toHaveTextContent('收到来自 Bob 的新私信');
    expect(screen.getByRole('status')).toHaveTextContent('新消息来了');
    fireEvent.click(screen.getByRole('status').querySelector('.message-toast-content'));
    expect(screen.getByTestId('desktop-window')).toHaveTextContent('Messages window 5');

    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    jest.useRealTimers();
  });

  test('polls group unread counts and opens the notified group', async () => {
    jest.useFakeTimers();
    listGroups.mockResolvedValueOnce({ results: [{
      id: 17,
      name: '周赛讨论群',
      latest_message: '旧消息',
      unread_count: 0
    }] });

    renderDesktop();

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    listGroups.mockResolvedValue({ results: [{
      id: 17,
      name: '周赛讨论群',
      latest_message: '群里有新消息',
      unread_count: 1
    }] });
    getUnreadGroupMessageCount.mockResolvedValue({ unread_count: 1 });

    await act(async () => {
      jest.advanceTimersByTime(30000);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByRole('status')).toHaveTextContent('周赛讨论群 有新群消息');
    fireEvent.click(screen.getByRole('status').querySelector('.message-toast-content'));
    expect(screen.getByTestId('desktop-window')).toHaveTextContent('Messages window 17');
    jest.useRealTimers();
  });
});
