import {
  getCurrentProfile,
  getCurrentSettings,
  updateCurrentProfile,
  updateCurrentSettings
} from './userService';

jest.mock('./authService', () => ({
  API_BASE: 'https://api.example.com/',
  getCookie: () => JSON.stringify({ accessToken: 'jwt-access-token' })
}));

describe('user API client', () => {
  beforeEach(() => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ id: 12, username: 'alice' })
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('gets and patches the current profile with JWT authentication', async () => {
    await getCurrentProfile();
    expect(global.fetch).toHaveBeenLastCalledWith(
      'https://api.example.com/api/me/profile/',
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer jwt-access-token' })
      })
    );

    const profilePatch = { nickname: 'Alice', school: 'Example University' };
    await updateCurrentProfile(profilePatch);
    expect(global.fetch).toHaveBeenLastCalledWith(
      'https://api.example.com/api/me/profile/',
      expect.objectContaining({ method: 'PATCH', body: JSON.stringify(profilePatch) })
    );
  });

  test('gets and patches the current preferences', async () => {
    await getCurrentSettings();
    expect(global.fetch).toHaveBeenLastCalledWith(
      'https://api.example.com/api/me/settings/',
      expect.any(Object)
    );

    const settingsPatch = { theme: 'dark', language: 'en' };
    await updateCurrentSettings(settingsPatch);
    expect(global.fetch).toHaveBeenLastCalledWith(
      'https://api.example.com/api/me/settings/',
      expect.objectContaining({ method: 'PATCH', body: JSON.stringify(settingsPatch) })
    );
  });

  test('surfaces API errors to the caller', async () => {
    global.fetch.mockResolvedValueOnce({
      ok: false,
      status: 401,
      text: async () => JSON.stringify({ detail: 'Authentication credentials were not provided.' })
    });

    await expect(getCurrentSettings()).rejects.toMatchObject({
      message: 'Authentication credentials were not provided.',
      status: 401
    });
  });
});
