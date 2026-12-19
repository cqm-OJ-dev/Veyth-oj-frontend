import { API_BASE, getCookie } from './authService';
import { apiFetch } from './apiTransport';

function authHeaders() {
  const headers = {};
  const cookie = getCookie('user');
  if (!cookie) return headers;
  try {
    const user = JSON.parse(cookie);
    if (user?.accessToken) headers.Authorization = `Bearer ${user.accessToken}`;
  } catch {
    throw new Error('Could not read the current user credentials.');
  }
  return headers;
}

async function request(path, options = {}) {
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...authHeaders(),
    ...(options.headers || {})
  };
  const response = await apiFetch(`${API_BASE.replace(/\/+$/, '')}${path}`, {
    ...options,
    headers
  });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!response.ok) {
    const message = data?.detail || data?.error || data?.message || `HTTP ${response.status}`;
    const error = new Error(typeof message === 'string' ? message : JSON.stringify(message));
    error.status = response.status;
    error.data = data;
    throw error;
  }
  return data;
}

const json = (method, body) => ({
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) })
});

export const listTeams = () => request('/teams/');
export const createTeam = (data) => request('/teams/', json('POST', data));
export const getTeam = (teamId) => request(`/teams/${teamId}/`);
export const updateTeam = (teamId, data) => request(`/teams/${teamId}/`, json('PATCH', data));
export const deleteTeam = (teamId) => request(`/teams/${teamId}/`, json('DELETE'));
export const joinTeam = (teamId) => request(`/teams/${teamId}/join/`, json('POST', {}));
export const leaveTeam = (teamId) => request(`/teams/${teamId}/leave/`, json('POST', {}));
export const joinTeamByInvite = (code) => request(`/teams/invites/${encodeURIComponent(code)}/join/`, json('POST', {}));
export const listTeamMembers = (teamId) => request(`/teams/${teamId}/members/`);
export const addTeamMember = (teamId, username) => request(`/teams/${teamId}/members/add/`, json('POST', { username }));
export const batchAddTeamMembers = (teamId, usernames) => request(`/teams/${teamId}/members/batch/`, json('POST', { usernames }));
export const removeTeamMember = (teamId, userId) => request(`/teams/${teamId}/members/${userId}/`, json('DELETE'));
export const updateTeamMemberPermissions = (teamId, userId, permissions) => (
  request(`/teams/${teamId}/members/${userId}/permissions/`, json('PATCH', permissions))
);
export const listTeamJoinRequests = (teamId) => request(`/teams/${teamId}/join-requests/`);
export const reviewTeamJoinRequest = (teamId, requestId, decision) => (
  request(`/teams/${teamId}/join-requests/${requestId}/review/`, json('POST', { decision }))
);
export const createTeamInvitation = (teamId, data = {}) => (
  request(`/teams/${teamId}/invitations/`, json('POST', data))
);
export const revokeTeamInvitation = (teamId, invitationId) => (
  request(`/teams/${teamId}/invitations/${invitationId}/`, json('DELETE'))
);
export const listTeamProblems = (teamId) => request(`/teams/${teamId}/problems/`);
export const addTeamProblem = (teamId, data) => request(
  `/teams/${teamId}/problems/add/`,
  typeof FormData !== 'undefined' && data instanceof FormData
    ? { method: 'POST', body: data }
    : json('POST', data)
);
export const listTeamProblemLists = (teamId) => request(`/teams/${teamId}/problem-lists/`);
export const createTeamProblemList = (teamId, data) => request(`/teams/${teamId}/problem-lists/`, json('POST', data));
export const getTeamProblemList = (teamId, listId) => request(`/teams/${teamId}/problem-lists/${listId}/`);
export const updateTeamProblemList = (teamId, listId, data) => (
  request(`/teams/${teamId}/problem-lists/${listId}/`, json('PATCH', data))
);
export const deleteTeamProblemList = (teamId, listId) => (
  request(`/teams/${teamId}/problem-lists/${listId}/`, json('DELETE'))
);
export const addTeamProblemListEntry = (teamId, listId, data) => (
  request(`/teams/${teamId}/problem-lists/${listId}/entries/`, json('POST', data))
);
export const removeTeamProblemListEntry = (teamId, listId, entryId) => (
  request(`/teams/${teamId}/problem-lists/${listId}/entries/${entryId}/`, json('DELETE'))
);
export const listTeamAssignments = (teamId) => request(`/teams/${teamId}/assignments/`);
export const createTeamAssignment = (teamId, data) => (
  request(`/teams/${teamId}/assignments/`, json('POST', data))
);
export const submitTeamAssignment = (teamId, assignmentId, data) => (
  request(`/teams/${teamId}/assignments/${assignmentId}/submit/`, json('POST', data))
);
export const listTeamContests = (teamId) => request(`/teams/${teamId}/contests/`);
export const createTeamContest = (teamId, data) => request(`/teams/${teamId}/contests/`, json('POST', data));

export async function downloadTeamAssignmentCsv(teamId, assignmentId) {
  const response = await apiFetch(
    `${API_BASE.replace(/\/+$/, '')}/teams/${teamId}/assignments/${assignmentId}/export.csv`,
    { headers: authHeaders() }
  );
  if (!response.ok) {
    const text = await response.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = null; }
    const message = data?.detail || data?.error || data?.message || `HTTP ${response.status}`;
    throw new Error(typeof message === 'string' ? message : JSON.stringify(message));
  }
  return response.blob();
}

const teamService = {
  listTeams,
  createTeam,
  getTeam,
  updateTeam,
  deleteTeam,
  joinTeam,
  leaveTeam,
  joinTeamByInvite,
  listTeamMembers,
  addTeamMember,
  batchAddTeamMembers,
  removeTeamMember,
  updateTeamMemberPermissions,
  listTeamJoinRequests,
  reviewTeamJoinRequest,
  createTeamInvitation,
  revokeTeamInvitation,
  listTeamProblems,
  addTeamProblem,
  listTeamProblemLists,
  createTeamProblemList,
  getTeamProblemList,
  updateTeamProblemList,
  deleteTeamProblemList,
  addTeamProblemListEntry,
  removeTeamProblemListEntry,
  listTeamAssignments,
  createTeamAssignment,
  submitTeamAssignment,
  listTeamContests,
  createTeamContest,
  downloadTeamAssignmentCsv
};

export default teamService;
