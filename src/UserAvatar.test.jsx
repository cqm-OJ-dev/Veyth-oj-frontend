import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import UserAvatar from './UserAvatar';
import { LanguageProvider } from './context/languageContext';

describe('Account menu actions', () => {
  beforeEach(() => {
    window.localStorage.setItem('veyth-language', 'zh');
  });

  afterEach(() => {
    window.localStorage.removeItem('veyth-language');
  });

  const renderMenu = (onLogout = jest.fn(), onOpenProfile = jest.fn(), onOpenSettings = jest.fn()) => render(
    <LanguageProvider>
      <UserAvatar
        user={{ username: 'alice', nickname: 'Alice' }}
        onLogout={onLogout}
        onOpenProfile={onOpenProfile}
        onOpenSettings={onOpenSettings}
      />
    </LanguageProvider>
  );

  test('opens profile and settings windows, logs out, and uses the favicon', async () => {
    const onLogout = jest.fn().mockResolvedValue(undefined);
    const onOpenProfile = jest.fn();
    const onOpenSettings = jest.fn();
    renderMenu(onLogout, onOpenProfile, onOpenSettings);
    fireEvent.click(screen.getByRole('button', { name: '打开账户菜单' }));

    expect(document.querySelector('.user-dropdown-brand-icon img')).toHaveAttribute('src', '/favicon.ico');
    expect(screen.getByText('Alice')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '管理账户' }));
    expect(onOpenProfile).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: '打开账户菜单' }));
    fireEvent.click(screen.getAllByRole('button', { name: '设置' })[0]);
    expect(onOpenSettings).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: '打开账户菜单' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /设置/ }));
    expect(onOpenSettings).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole('button', { name: '打开账户菜单' }));
    fireEvent.click(screen.getByRole('button', { name: '退出登录' }));
    await waitFor(() => expect(onLogout).toHaveBeenCalledTimes(1));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: '账户菜单' })).not.toBeInTheDocument();
    });
  });
});
