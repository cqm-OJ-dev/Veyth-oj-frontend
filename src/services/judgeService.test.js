import { searchContent } from './judgeService';

jest.mock('./authService', () => ({
  API_BASE: 'https://api.example.com/',
  getCookie: () => JSON.stringify({ accessToken: 'access-token' })
}));

describe('judgeService search API', () => {
  beforeEach(() => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({
        query: 'A+B',
        contests: [],
        problems: [{ id: 1, title: 'A + B Problem' }],
        submissions: []
      })
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('queries the unified search endpoint with m and returns all result groups', async () => {
    const response = await searchContent('A+B');

    expect(global.fetch).toHaveBeenCalledWith(
      'https://api.example.com/search/?m=A%2BB',
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Token access-token' })
      })
    );
    expect(response.problems[0].title).toBe('A + B Problem');
    expect(response).toHaveProperty('contests');
    expect(response).toHaveProperty('submissions');
  });
});
