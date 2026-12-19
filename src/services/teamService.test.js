import {
  addTeamMember,
  addTeamProblem,
  addTeamProblemListEntry,
  batchAddTeamMembers,
  createTeam,
  createTeamAssignment,
  createTeamContest,
  createTeamInvitation,
  createTeamProblemList,
  deleteTeam,
  deleteTeamProblemList,
  downloadTeamAssignmentCsv,
  getTeam,
  getTeamProblemList,
  joinTeam,
  joinTeamByInvite,
  leaveTeam,
  listTeamAssignments,
  listTeamContests,
  listTeamJoinRequests,
  listTeamMembers,
  listTeamProblems,
  listTeamProblemLists,
  listTeams,
  removeTeamMember,
  removeTeamProblemListEntry,
  revokeTeamInvitation,
  reviewTeamJoinRequest,
  submitTeamAssignment,
  updateTeam,
  updateTeamMemberPermissions,
  updateTeamProblemList
} from './teamService';

jest.mock('./authService', () => ({
  API_BASE: 'https://api.example.com/',
  getCookie: () => JSON.stringify({ accessToken: 'jwt-token' })
}));

describe('team API client', () => {
  beforeEach(() => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => '{}'
    });
  });

  afterEach(() => jest.restoreAllMocks());

  const expectLast = (path, method = 'GET', body) => {
    const [url, options] = global.fetch.mock.calls[global.fetch.mock.calls.length - 1];
    expect(url).toBe(`https://api.example.com${path}`);
    expect(options.method || 'GET').toBe(method);
    expect(options.headers.Authorization).toBe('Bearer jwt-token');
    if (body !== undefined) expect(JSON.parse(options.body)).toEqual(body);
  };

  test('uses the documented team, membership, review, invitation, problem, list, assignment and contest routes', async () => {
    await listTeams(); expectLast('/teams/');
    await createTeam({ name: 'Team', join_policy: 'approval' }); expectLast('/teams/', 'POST', { name: 'Team', join_policy: 'approval' });
    await getTeam(4); expectLast('/teams/4/');
    await updateTeam(4, { name: 'New' }); expectLast('/teams/4/', 'PATCH', { name: 'New' });
    await deleteTeam(4); expectLast('/teams/4/', 'DELETE');
    await joinTeam(4); expectLast('/teams/4/join/', 'POST', {});
    await leaveTeam(4); expectLast('/teams/4/leave/', 'POST', {});
    await joinTeamByInvite('invite code'); expectLast('/teams/invites/invite%20code/join/', 'POST', {});
    await listTeamMembers(4); expectLast('/teams/4/members/');
    await addTeamMember(4, 'bob'); expectLast('/teams/4/members/add/', 'POST', { username: 'bob' });
    await batchAddTeamMembers(4, ['bob', 'eve']); expectLast('/teams/4/members/batch/', 'POST', { usernames: ['bob', 'eve'] });
    await removeTeamMember(4, 8); expectLast('/teams/4/members/8/', 'DELETE');
    await updateTeamMemberPermissions(4, 8, { manage_members: true }); expectLast('/teams/4/members/8/permissions/', 'PATCH', { manage_members: true });
    await listTeamJoinRequests(4); expectLast('/teams/4/join-requests/');
    await reviewTeamJoinRequest(4, 6, 'approved'); expectLast('/teams/4/join-requests/6/review/', 'POST', { decision: 'approved' });
    await createTeamInvitation(4, { max_uses: 2 }); expectLast('/teams/4/invitations/', 'POST', { max_uses: 2 });
    await revokeTeamInvitation(4, 7); expectLast('/teams/4/invitations/7/', 'DELETE');
    await listTeamProblems(4); expectLast('/teams/4/problems/');
    await addTeamProblem(4, { problem_id: 12 }); expectLast('/teams/4/problems/add/', 'POST', { problem_id: 12 });
    await listTeamProblemLists(4); expectLast('/teams/4/problem-lists/');
    await createTeamProblemList(4, { title: 'Basics' }); expectLast('/teams/4/problem-lists/', 'POST', { title: 'Basics' });
    await getTeamProblemList(4, 9); expectLast('/teams/4/problem-lists/9/');
    await updateTeamProblemList(4, 9, { title: 'Updated' }); expectLast('/teams/4/problem-lists/9/', 'PATCH', { title: 'Updated' });
    await deleteTeamProblemList(4, 9); expectLast('/teams/4/problem-lists/9/', 'DELETE');
    await addTeamProblemListEntry(4, 9, { team_problem_id: 3, order: 0 }); expectLast('/teams/4/problem-lists/9/entries/', 'POST', { team_problem_id: 3, order: 0 });
    await removeTeamProblemListEntry(4, 9, 10); expectLast('/teams/4/problem-lists/9/entries/10/', 'DELETE');
    await listTeamAssignments(4); expectLast('/teams/4/assignments/');
    await createTeamAssignment(4, { title: 'Practice' }); expectLast('/teams/4/assignments/', 'POST', { title: 'Practice' });
    await submitTeamAssignment(4, 5, { problem_id: 3, language: 'cpp', code: 'main()' }); expectLast('/teams/4/assignments/5/submit/', 'POST', { problem_id: 3, language: 'cpp', code: 'main()' });
    await listTeamContests(4); expectLast('/teams/4/contests/');
    await createTeamContest(4, { title: 'Weekly' }); expectLast('/teams/4/contests/', 'POST', { title: 'Weekly' });
  });

  test('downloads assignment exports with the authenticated request', async () => {
    const csv = new Blob(['username,problem,status']);
    global.fetch.mockResolvedValueOnce({ ok: true, blob: async () => csv });
    await expect(downloadTeamAssignmentCsv(4, 5)).resolves.toBe(csv);
    expect(global.fetch).toHaveBeenLastCalledWith(
      'https://api.example.com/teams/4/assignments/5/export.csv',
      { headers: expect.objectContaining({ Authorization: 'Bearer jwt-token' }) }
    );
  });

  test('uploads team-owned problem test cases as multipart form data without overriding its boundary', async () => {
    const formData = new FormData();
    const zip = new Blob(['zip-content'], { type: 'application/zip' });
    formData.append('title', 'Uploaded problem');
    formData.append('description', 'Description');
    formData.append('test_case_file', zip, 'cases.zip');
    formData.append('difficulty', 'Easy');
    formData.append('time_limit_ms', '1000');
    formData.append('memory_limit_mb', '256');

    await addTeamProblem(4, formData);

    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toBe('https://api.example.com/teams/4/problems/add/');
    expect(options.method).toBe('POST');
    expect(options.body).toBe(formData);
    expect(options.headers.Authorization).toBe('Bearer jwt-token');
    expect(options.headers['Content-Type']).toBeUndefined();
  });
});
