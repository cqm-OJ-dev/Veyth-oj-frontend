import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import Contests from './Contests';
import { LanguageProvider } from '../context/languageContext';
import {
  addContestProblem,
  createContest,
  deleteContest,
  getContest,
  getContestStanding,
  getContestSubmission,
  getProblem,
  listMyContestRegistrations,
  listContestProblems,
  listContestSubmissions,
  listContests,
  registerForContest,
  removeContestProblem,
  submitContestCode,
  unregisterFromContest,
  updateContest
} from '../services/judgeService';

jest.mock('../components/CodeEditor', () => (props) => (
  require('react').createElement('textarea', {
    'aria-label': 'Code editor',
    value: props.value,
    onChange: (event) => props.onChange(event.target.value)
  })
));
jest.mock('./ProblemDetail', () => ({
  renderMarkdown: (value) => ({ __html: value })
}));
jest.mock('../services/judgeService', () => ({
  addContestProblem: jest.fn(),
  createContest: jest.fn(),
  deleteContest: jest.fn(),
  getContest: jest.fn(),
  getContestStanding: jest.fn(),
  getContestSubmission: jest.fn(),
  getProblem: jest.fn(),
  listMyContestRegistrations: jest.fn(),
  listContestProblems: jest.fn(),
  listContestSubmissions: jest.fn(),
  listContests: jest.fn(),
  registerForContest: jest.fn(),
  removeContestProblem: jest.fn(),
  submitContestCode: jest.fn(),
  unregisterFromContest: jest.fn(),
  updateContest: jest.fn(),
  isSubmissionPending: (status) => ['Pending', 'Running', 'Queued', 'Judging'].includes(status),
  normalizeSubmissionStatus: (status) => status
}));

describe('Contests', () => {
  beforeEach(() => {
    window.localStorage.setItem('veyth-language', 'zh');
    listContests.mockResolvedValue({ contests: [{
      id: 8,
      title: '周赛',
      status: 'Running',
      start_time: '2026-01-01T00:00:00Z',
      end_time: '2026-01-02T00:00:00Z'
    }] });
    listMyContestRegistrations.mockResolvedValue({ results: [] });
    getContest.mockResolvedValue({ contest: {
      id: 8,
      title: '周赛',
      status: 'Running',
      description: '比赛说明',
      start_time: '2026-01-01T00:00:00Z',
      end_time: '2026-01-02T00:00:00Z',
      require_registration: true,
      is_registered: false
    } });
    listContestProblems.mockResolvedValue({ problems: [{ problem_id: 123, label: 'A', problem: { id: 123, title: 'A + B' } }] });
    registerForContest.mockResolvedValue({ message: '报名成功', registered: true });
    getProblem.mockResolvedValue({ problem: { id: 123, title: 'A + B', description: '输入两个数', examples: [{ input_data: '1 2', output_data: '3' }] } });
    submitContestCode.mockResolvedValue({ submission: { id: 35, status: 'Accepted', case_results: [{ status: 'Accepted' }] } });
  });

  afterEach(() => {
    jest.clearAllMocks();
    window.localStorage.removeItem('veyth-language');
  });

  test('registers, opens a contest problem, and submits code to the contest endpoint', async () => {
    render(
      <LanguageProvider>
        <Contests currentUser={{ username: 'student' }} />
      </LanguageProvider>
    );

    fireEvent.click(await screen.findByRole('button', { name: /周赛/ }));
    fireEvent.click(await screen.findByRole('button', { name: '报名比赛' }));
    await waitFor(() => expect(registerForContest).toHaveBeenCalledWith(8));
    expect(await screen.findByRole('button', { name: '取消报名' })).toBeInTheDocument();
    expect(screen.getByText('已报名')).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: '比赛题目' }));
    fireEvent.click(await screen.findByRole('button', { name: /A \+ B/ }));
    expect(await screen.findByText('输入两个数')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Code editor'), { target: { value: 'int main() {}' } });
    fireEvent.click(screen.getByRole('button', { name: '提交代码' }));

    await waitFor(() => expect(submitContestCode).toHaveBeenCalledWith(8, {
      problem_id: 123,
      language: 'cpp',
      code: 'int main() {}'
    }));
    expect(await screen.findByText(/评测结果: Accepted/)).toBeInTheDocument();
  }, 15000);

  test('lets administrators create contests using the documented fields', async () => {
    render(
      <LanguageProvider>
        <Contests currentUser={{ username: 'admin', is_staff: true }} />
      </LanguageProvider>
    );

    fireEvent.click(await screen.findByRole('button', { name: '创建比赛' }));
    fireEvent.change(screen.getByLabelText('比赛名称'), { target: { value: '周末赛' } });
    fireEvent.change(screen.getByLabelText('比赛说明'), { target: { value: '新比赛' } });
    fireEvent.change(screen.getByLabelText('开始'), { target: { value: '2026-12-01T10:00' } });
    fireEvent.change(screen.getByLabelText('结束'), { target: { value: '2026-12-01T12:00' } });
    fireEvent.change(screen.getByLabelText('比赛赛制'), { target: { value: 'OI' } });
    fireEvent.submit(screen.getByLabelText('比赛名称').closest('form'));

    await waitFor(() => expect(createContest).toHaveBeenCalledWith(expect.objectContaining({
      title: '周末赛',
      description: '新比赛',
      access_type: 'public',
      contest_format: 'OI',
      is_public: true,
      require_registration: true
    })));
    const sentContest = createContest.mock.calls[0][0];
    expect(new Date(sentContest.start_time).toISOString()).toBe(sentContest.start_time);
    expect(new Date(sentContest.end_time).toISOString()).toBe(sentContest.end_time);
  });

  test('allows administrators to change the scoring format of an existing contest', async () => {
    render(
      <LanguageProvider>
        <Contests currentUser={{ username: 'admin', is_staff: true }} />
      </LanguageProvider>
    );

    fireEvent.click(await screen.findByRole('button', { name: /周赛/ }));
    fireEvent.click(await screen.findByRole('button', { name: '编辑' }));
    expect(screen.getByLabelText('比赛赛制')).toHaveValue('ICPC');
    fireEvent.change(screen.getByLabelText('比赛赛制'), { target: { value: 'LEDOU' } });
    fireEvent.submit(screen.getByLabelText('比赛名称').closest('form'));

    await waitFor(() => expect(updateContest).toHaveBeenCalledWith(8, expect.objectContaining({
      access_type: 'public',
      contest_format: 'LEDOU'
    })));
  });

  test('opens a contest directly when selected from search results', async () => {
    render(
      <LanguageProvider>
        <Contests currentUser={null} initialContestId={8} />
      </LanguageProvider>
    );

    expect(await screen.findByRole('heading', { name: '周赛' })).toBeInTheDocument();
    expect(getContest).toHaveBeenCalledWith(8);
    expect(listContestProblems).toHaveBeenCalledWith(8);
  });

  test('uses the current user registration list instead of stale contest detail flags', async () => {
    listMyContestRegistrations.mockResolvedValue({
      count: 1,
      results: [{
        id: 21,
        contest_id: 8,
        contest_title: '周赛',
        contest_status: 'Running',
        start_time: '2026-01-01T00:00:00Z',
        end_time: '2026-01-02T00:00:00Z',
        created_at: '2025-12-31T23:00:00Z'
      }]
    });

    render(
      <LanguageProvider>
        <Contests currentUser={{ id: 2, username: 'student' }} initialContestId={8} />
      </LanguageProvider>
    );

    expect(await screen.findByRole('button', { name: '取消报名' })).toBeInTheDocument();
    expect(screen.getByText('已报名')).toBeInTheDocument();
    expect(listMyContestRegistrations).toHaveBeenCalledTimes(1);
  });

  test('includes a users registered private contest in the contest list', async () => {
    listContests.mockResolvedValue({ contests: [] });
    listMyContestRegistrations.mockResolvedValue({
      count: 1,
      results: [{
        id: 22,
        contest_id: 12,
        contest_title: '邀请赛',
        contest_status: 'Upcoming',
        start_time: '2026-12-01T10:00:00Z',
        end_time: '2026-12-01T12:00:00Z',
        created_at: '2026-11-30T10:00:00Z'
      }]
    });

    render(
      <LanguageProvider>
        <Contests currentUser={{ id: 2, username: 'student' }} />
      </LanguageProvider>
    );

    expect(await screen.findByRole('button', { name: /邀请赛/ })).toBeInTheDocument();
    expect(screen.getByText('已报名')).toBeInTheDocument();
  });

  test('hides contest management actions from ordinary users', async () => {
    render(
      <LanguageProvider>
        <Contests currentUser={{ username: 'student' }} />
      </LanguageProvider>
    );

    fireEvent.click(await screen.findByRole('button', { name: /周赛/ }));
    expect(screen.queryByRole('button', { name: '创建比赛' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '编辑' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '删除' })).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: '比赛题目' }));
    expect(screen.queryByRole('button', { name: '添加题目' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '移除' })).not.toBeInTheDocument();
  });
});
