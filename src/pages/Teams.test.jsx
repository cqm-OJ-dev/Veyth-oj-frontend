import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import Teams from './Teams';
import { LanguageProvider } from '../context/languageContext';
import { createTeam, getTeam, listTeams } from '../services/teamService';

jest.mock('../services/teamService', () => ({
  listTeams: jest.fn(),
  createTeam: jest.fn(),
  getTeam: jest.fn(),
  updateTeam: jest.fn(),
  deleteTeam: jest.fn(),
  joinTeam: jest.fn(),
  leaveTeam: jest.fn(),
  joinTeamByInvite: jest.fn(),
  listTeamMembers: jest.fn(),
  addTeamMember: jest.fn(),
  batchAddTeamMembers: jest.fn(),
  removeTeamMember: jest.fn(),
  updateTeamMemberPermissions: jest.fn(),
  listTeamJoinRequests: jest.fn(),
  reviewTeamJoinRequest: jest.fn(),
  createTeamInvitation: jest.fn(),
  revokeTeamInvitation: jest.fn(),
  listTeamProblems: jest.fn(),
  addTeamProblem: jest.fn(),
  listTeamProblemLists: jest.fn(),
  createTeamProblemList: jest.fn(),
  getTeamProblemList: jest.fn(),
  updateTeamProblemList: jest.fn(),
  deleteTeamProblemList: jest.fn(),
  addTeamProblemListEntry: jest.fn(),
  removeTeamProblemListEntry: jest.fn(),
  listTeamAssignments: jest.fn(),
  createTeamAssignment: jest.fn(),
  submitTeamAssignment: jest.fn(),
  listTeamContests: jest.fn(),
  createTeamContest: jest.fn(),
  downloadTeamAssignmentCsv: jest.fn()
}));

jest.mock('../services/judgeService', () => ({
  addContestProblem: jest.fn(),
  createContestInvitation: jest.fn(),
  downloadContestStandingCsv: jest.fn(),
  registerForContest: jest.fn(),
  registerForContestByInvite: jest.fn()
}));

describe('Teams workspace', () => {
  const teamSummary = { id: 7, name: 'Algorithms', description: 'Practice together', is_public: true, is_member: true, join_policy: 'open', member_count: 2 };
  const teamDetail = { ...teamSummary, owner: 1 };

  beforeEach(() => {
    window.localStorage.setItem('veyth-language', 'zh');
    listTeams.mockResolvedValue({ results: [teamSummary] });
    getTeam.mockResolvedValue(teamDetail);
    require('../services/teamService').listTeamMembers.mockResolvedValue({
      results: [
        { id: 1, user_id: 1, username: 'owner', role: 'owner' },
        { id: 2, user_id: 2, username: 'alice', role: 'member' }
      ]
    });
    require('../services/teamService').listTeamProblems.mockResolvedValue({ results: [] });
    require('../services/teamService').listTeamProblemLists.mockResolvedValue({ results: [] });
    require('../services/teamService').listTeamAssignments.mockResolvedValue({ results: [] });
    require('../services/teamService').listTeamContests.mockResolvedValue({ results: [] });
    require('../services/teamService').listTeamJoinRequests.mockResolvedValue({ results: [] });
  });

  afterEach(() => {
    window.localStorage.removeItem('veyth-language');
    jest.clearAllMocks();
  });

  const renderTeams = (currentUser = { id: 2, username: 'alice' }) => render(
    <LanguageProvider>
      <Teams currentUser={currentUser} />
    </LanguageProvider>
  );

  test('shows a sign-in state without issuing API calls', () => {
    renderTeams(null);
    expect(screen.getByRole('heading', { name: '团队' })).toBeInTheDocument();
    expect(screen.getByText('登录后即可使用团队工作区。')).toBeInTheDocument();
    expect(listTeams).not.toHaveBeenCalled();
  });

  test('loads the team directory and creates a team', async () => {
    renderTeams();
    expect(await screen.findByText('Algorithms')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '创建团队' }));
    fireEvent.change(screen.getByLabelText('团队名称'), { target: { value: 'New team' } });
    createTeam.mockResolvedValueOnce({ id: 8, name: 'New team' });
    fireEvent.click(screen.getAllByRole('button', { name: '创建团队' })[1]);
    await waitFor(() => expect(createTeam).toHaveBeenCalledWith({
      name: 'New team',
      description: '',
      is_public: true,
      join_policy: 'open'
    }));
  });

  test('limits member controls to users with the manage-members permission', async () => {
    renderTeams();
    fireEvent.click(await screen.findByRole('button', { name: /打开工作区/ }));
    fireEvent.click(await screen.findByRole('button', { name: '成员与邀请' }));
    expect(await screen.findByText('管理团队成员与成员权限。')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /添加成员/ })).not.toBeInTheDocument();
    expect(require('../services/teamService').listTeamJoinRequests).not.toHaveBeenCalled();
  });
});
