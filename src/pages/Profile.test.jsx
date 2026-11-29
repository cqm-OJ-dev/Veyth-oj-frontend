import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import Profile from './Profile';
import { LanguageProvider } from '../context/languageContext';
import { getCurrentProfile, updateCurrentProfile } from '../services/userService';

jest.mock('react-router-dom', () => ({ useNavigate: () => jest.fn() }), { virtual: true });
jest.mock('../context/authContext', () => ({
  useAuthContext: () => ({
    currentUser: { id: 12, username: 'alice', email: 'alice@example.com' },
    logout: jest.fn(),
    updateCurrentUser: jest.fn()
  })
}));
jest.mock('../services/userService', () => ({
  getCurrentProfile: jest.fn(),
  updateCurrentProfile: jest.fn()
}));

describe('User profile', () => {
  beforeEach(() => {
    window.localStorage.setItem('veyth-language', 'zh');
    getCurrentProfile.mockResolvedValue({
      id: 12,
      username: 'alice',
      email: 'alice@example.com',
      nickname: 'Alice',
      avatar: '',
      bio: 'Hello',
      school: 'Example University',
      organization: 'OJ Club',
      country: 'CN'
    });
    updateCurrentProfile.mockResolvedValue({
      id: 12,
      username: 'alice',
      email: 'alice@example.com',
      nickname: 'New Alice',
      bio: 'Updated bio',
      school: 'Example University',
      organization: 'OJ Club',
      country: 'CN'
    });
  });

  afterEach(() => {
    window.localStorage.removeItem('veyth-language');
    jest.clearAllMocks();
  });

  test('loads the current profile and saves editable fields through the API', async () => {
    render(
      <LanguageProvider>
        <Profile />
      </LanguageProvider>
    );

    expect(await screen.findByDisplayValue('Alice')).toBeInTheDocument();
    expect(getCurrentProfile).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByLabelText('昵称'), { target: { value: 'New Alice' } });
    fireEvent.change(screen.getByLabelText('个人简介'), { target: { value: 'Updated bio' } });
    fireEvent.click(screen.getByRole('button', { name: '保存资料' }));

    await waitFor(() => expect(updateCurrentProfile).toHaveBeenCalledWith({
      nickname: 'New Alice',
      bio: 'Updated bio',
      school: 'Example University',
      organization: 'OJ Club',
      country: 'CN'
    }));
  });
});
