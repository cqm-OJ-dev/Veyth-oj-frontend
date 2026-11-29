import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import Settings from './Settings';
import { LanguageProvider } from '../context/languageContext';
import { getCurrentSettings, updateCurrentSettings } from '../services/userService';

jest.mock('react-router-dom', () => ({ useNavigate: () => jest.fn() }), { virtual: true });
jest.mock('../services/userService', () => ({
  getCurrentSettings: jest.fn(),
  updateCurrentSettings: jest.fn()
}));

describe('User settings', () => {
  beforeEach(() => {
    window.localStorage.setItem('veyth-language', 'zh');
    getCurrentSettings.mockResolvedValue({ theme: 'system', language: 'zh-hans' });
    updateCurrentSettings.mockResolvedValue({ theme: 'dark', language: 'en' });
  });

  afterEach(() => {
    window.localStorage.removeItem('veyth-language');
    delete document.documentElement.dataset.theme;
    jest.clearAllMocks();
  });

  test('loads and saves API preferences, applying theme and language', async () => {
    render(
      <LanguageProvider>
        <Settings />
      </LanguageProvider>
    );

    expect(await screen.findByRole('heading', { name: '设置' })).toBeInTheDocument();
    expect(getCurrentSettings).toHaveBeenCalledTimes(1);
    fireEvent.change(await screen.findByLabelText('主题'), { target: { value: 'dark' } });
    fireEvent.change(await screen.findByLabelText('语言'), { target: { value: 'en' } });
    fireEvent.click(screen.getByRole('button', { name: '保存设置' }));

    await waitFor(() => expect(updateCurrentSettings).toHaveBeenCalledWith({
      theme: 'dark',
      language: 'en'
    }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(await screen.findByText('Settings saved.')).toBeInTheDocument();
  });
});
