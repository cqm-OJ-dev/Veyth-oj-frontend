import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Check,
  ClipboardList,
  Download,
  FileStack,
  Link2,
  LockKeyhole,
  MailPlus,
  Plus,
  Shield,
  Trash2,
  UsersRound,
  X
} from 'lucide-react';
import { useLanguage } from '../context/languageContext';
import {
  addContestProblem,
  createContestInvitation,
  downloadContestStandingCsv,
  registerForContest,
  registerForContestByInvite
} from '../services/judgeService';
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
} from '../services/teamService';
import './Teams.css';

const AREAS = [
  { key: 'members', icon: UsersRound },
  { key: 'problems', icon: BookOpen },
  { key: 'lists', icon: FileStack },
  { key: 'assignments', icon: ClipboardList },
  { key: 'contests', icon: CalendarDays },
  { key: 'access', icon: Shield }
];
const PERMISSIONS = ['manage_members', 'manage_problems', 'manage_problem_sets', 'manage_assignments', 'manage_contests'];
const LANGUAGES = ['cpp', 'c', 'python', 'java', 'javascript', 'go', 'rust'];

const asList = (value, names = []) => {
  if (Array.isArray(value)) return value;
  for (const name of names) if (Array.isArray(value?.[name])) return value[name];
  return Array.isArray(value?.results) ? value.results : [];
};
const entityId = (entity) => entity?.id ?? entity?.team_id ?? entity?.team_problem_id ?? entity?.problem_id;
const userId = (member) => member?.user_id ?? member?.user?.id ?? member?.id;
const downloadBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
};

function Field({ label, children, className = '' }) {
  return <label className={`team-field ${className}`}><span>{label}</span>{children}</label>;
}

export default function Teams({ currentUser, onOpenContest }) {
  const { t } = useLanguage();
  const [teams, setTeams] = useState([]);
  const [teamId, setTeamId] = useState(null);
  const [team, setTeam] = useState(null);
  const [members, setMembers] = useState([]);
  const [joinRequests, setJoinRequests] = useState([]);
  const [problems, setProblems] = useState([]);
  const [problemLists, setProblemLists] = useState([]);
  const [selectedList, setSelectedList] = useState(null);
  const [assignments, setAssignments] = useState([]);
  const [contests, setContests] = useState([]);
  const [tab, setTab] = useState('overview');
  const [loadingTeams, setLoadingTeams] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [creating, setCreating] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null);
  const [inviteCode, setInviteCode] = useState('');
  const [createdInvite, setCreatedInvite] = useState(null);
  const [selectedAssignment, setSelectedAssignment] = useState(null);
  const [createdContestInvite, setCreatedContestInvite] = useState(null);
  const [contestInviteCode, setContestInviteCode] = useState('');
  const [form, setForm] = useState({});

  const selectedMember = useMemo(() => members.find((member) => (
    String(userId(member)) === String(currentUser?.id)
  )), [currentUser?.id, members]);
  const isOwner = Boolean(team && currentUser?.id != null && (
    String(typeof team.owner === 'object' ? team.owner?.id : team.owner) === String(currentUser.id)
    || selectedMember?.role === 'owner'
  ));
  const can = (flag) => isOwner || Boolean(selectedMember?.[flag]);
  const canManageMembers = can('manage_members');

  const refreshTeams = useCallback(async () => {
    const response = await listTeams();
    setTeams(asList(response, ['teams']));
    return response;
  }, []);

  const loadTeamContent = useCallback(async (id, teamData) => {
    if (!teamData?.is_member) {
      setMembers([]);
      setJoinRequests([]);
      setProblems([]);
      setProblemLists([]);
      setAssignments([]);
      setContests([]);
      return;
    }
    const memberResult = await listTeamMembers(id);
    const memberItems = asList(memberResult, ['members']);
    setMembers(memberItems);
    const ownMembership = memberItems.find((member) => String(userId(member)) === String(currentUser?.id));
    const owner = currentUser?.id != null && String(typeof teamData.owner === 'object' ? teamData.owner?.id : teamData.owner) === String(currentUser.id);
    const permissions = (flag) => owner || Boolean(ownMembership?.[flag]);
    const requests = permissions('manage_members') ? listTeamJoinRequests(id) : Promise.resolve([]);
    const results = await Promise.allSettled([
      requests,
      listTeamProblems(id),
      listTeamProblemLists(id),
      listTeamAssignments(id),
      listTeamContests(id)
    ]);
    setJoinRequests(results[0].status === 'fulfilled' ? asList(results[0].value, ['requests']) : []);
    setProblems(results[1].status === 'fulfilled' ? asList(results[1].value, ['problems']) : []);
    setProblemLists(results[2].status === 'fulfilled' ? asList(results[2].value, ['problem_lists', 'lists']) : []);
    setAssignments(results[3].status === 'fulfilled' ? asList(results[3].value, ['assignments']) : []);
    setContests(results[4].status === 'fulfilled' ? asList(results[4].value, ['contests']) : []);
    const firstError = results.find((result) => result.status === 'rejected');
    if (firstError) setError(firstError.reason?.message || t('teams.loadFailed'));
  }, [currentUser?.id, t]);

  const reloadSelectedTeam = useCallback(async (id = teamId) => {
    if (id == null) return;
    setLoadingDetail(true);
    setError('');
    try {
      const detail = await getTeam(id);
      setTeam(detail);
      await loadTeamContent(id, detail);
    } catch (requestError) {
      setError(requestError.message || t('teams.loadFailed'));
    } finally {
      setLoadingDetail(false);
    }
  }, [loadTeamContent, t, teamId]);

  useEffect(() => {
    let active = true;
    if (!currentUser) {
      setTeams([]);
      setTeamId(null);
      setTeam(null);
      setLoadingTeams(false);
      return undefined;
    }
    setLoadingTeams(true);
    listTeams().then((response) => {
      if (active) setTeams(asList(response, ['teams']));
    }).catch((requestError) => {
      if (active) setError(requestError.message || t('teams.loadFailed'));
    }).finally(() => {
      if (active) setLoadingTeams(false);
    });
    return () => { active = false; };
  }, [currentUser, t]);

  useEffect(() => {
    if (teamId == null) {
      setTeam(null);
      return undefined;
    }
    let active = true;
    setLoadingDetail(true);
    setError('');
    getTeam(teamId).then(async (detail) => {
      if (!active) return;
      setTeam(detail);
      await loadTeamContent(teamId, detail);
    }).catch((requestError) => {
      if (active) setError(requestError.message || t('teams.loadFailed'));
    }).finally(() => {
      if (active) setLoadingDetail(false);
    });
    return () => { active = false; };
  }, [teamId, loadTeamContent, t]);

  const run = async (action, successKey, reload = true) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await action();
      if (successKey) setNotice(t(successKey));
      if (reload) {
        await refreshTeams();
        if (teamId != null) await reloadSelectedTeam(teamId);
      }
      return result == null ? true : result;
    } catch (requestError) {
      setError(requestError.message || t('teams.actionFailed'));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const submitCreateTeam = async (event) => {
    event.preventDefault();
    const result = await run(() => createTeam({
      name: form.name?.trim(),
      description: form.description?.trim() || '',
      is_public: form.is_public !== false,
      join_policy: form.join_policy || 'open'
    }), 'teams.teamCreated', false);
    if (result) {
      setCreating(false);
      try {
        await refreshTeams();
      } catch (requestError) {
        setError(requestError.message || t('teams.loadFailed'));
      }
      const newId = entityId(result);
      if (newId != null) {
        setTeamId(newId);
        setTab('overview');
      }
    }
  };

  const actJoinTeam = async (candidate) => {
    const result = await run(() => joinTeam(entityId(candidate)), 'teams.joinSent');
    if (result?.joined) setTeamId(entityId(candidate));
  };

  const actJoinInvite = async (event) => {
    event.preventDefault();
    const result = await run(() => joinTeamByInvite(inviteCode.trim()), 'teams.inviteJoined');
    if (result?.team_id != null) {
      setInviteCode('');
      setTeamId(result.team_id);
    }
  };

  const actSaveTeam = async (event) => {
    event.preventDefault();
    const result = await run(() => updateTeam(teamId, {
      name: form.name?.trim(),
      description: form.description?.trim() || '',
      is_public: form.is_public !== false,
      join_policy: form.join_policy || 'open'
    }), 'teams.teamUpdated');
    if (result) setForm({});
  };

  const performConfirmedAction = async () => {
    const action = confirmAction;
    setConfirmAction(null);
    if (action === 'leave') {
      const result = await run(() => leaveTeam(teamId), 'teams.leftTeam', false);
      if (result) {
        setTeamId(null);
        try { await refreshTeams(); } catch (requestError) { setError(requestError.message || t('teams.loadFailed')); }
      }
    }
    if (action === 'delete') {
      const result = await run(() => deleteTeam(teamId), 'teams.deletedTeam', false);
      if (result) {
        setTeamId(null);
        try { await refreshTeams(); } catch (requestError) { setError(requestError.message || t('teams.loadFailed')); }
      }
    }
    if (action?.type === 'remove-member') {
      await run(() => removeTeamMember(teamId, action.member.user_id ?? action.member.id), 'teams.memberRemoved');
    }
    if (action?.type === 'remove-invite') {
      const result = await run(() => revokeTeamInvitation(teamId, action.invitation.id), 'teams.invitationRevoked');
      if (result) setCreatedInvite(null);
    }
    if (action?.type === 'delete-list') {
      const result = await run(() => deleteTeamProblemList(teamId, action.list.id), 'teams.listDeleted');
      if (result && String(selectedList?.id) === String(action.list.id)) setSelectedList(null);
    }
  };

  const submitMember = async (event) => {
    event.preventDefault();
    const usernames = form.batchUsernames?.split(/[,\s]+/).map((value) => value.trim()).filter(Boolean) || [];
    if (form.batchMode) {
      const result = await run(() => batchAddTeamMembers(teamId, [...new Set(usernames)]), 'teams.membersAdded');
      if (result) setForm((current) => ({ ...current, batchUsernames: '' }));
    } else {
      const result = await run(() => addTeamMember(teamId, form.username?.trim()), 'teams.memberAdded');
      if (result) setForm((current) => ({ ...current, username: '' }));
    }
  };

  const savePermissions = async (member, flag, value) => {
    await run(() => updateTeamMemberPermissions(teamId, member.user_id ?? member.id, { [flag]: value }), 'teams.permissionsSaved');
  };

  const submitInvitation = async (event) => {
    event.preventDefault();
    const result = await run(() => createTeamInvitation(teamId, {
      max_uses: Number(form.maxUses) || 1,
      ...(form.expiresAt ? { expires_at: new Date(form.expiresAt).toISOString() } : {})
    }), 'teams.invitationCreated');
    if (result) {
      setCreatedInvite(result);
      setForm((current) => ({ ...current, maxUses: '1', expiresAt: '' }));
    }
  };

  const submitProblem = async (event) => {
    event.preventDefault();
    let payload;
    if (form.problemSource === 'existing') {
      payload = { problem_id: Number(form.sourceProblemId) };
    } else {
      if (!form.testCaseFile) {
        setError(t('teams.testCaseFileRequired'));
        return;
      }
      payload = new FormData();
      payload.append('title', form.problemTitle?.trim() || '');
      payload.append('description', form.problemDescription?.trim() || '');
      payload.append('test_case_file', form.testCaseFile);
      if (form.difficulty) payload.append('difficulty', form.difficulty);
      payload.append('time_limit_ms', String(Number(form.timeLimit) || 1000));
      payload.append('memory_limit_mb', String(Number(form.memoryLimit) || 256));
    }
    const result = await run(() => addTeamProblem(teamId, payload), 'teams.problemAdded');
    if (result) setForm((current) => ({
      ...current,
      sourceProblemId: '',
      problemTitle: '',
      problemDescription: '',
      testCaseFile: null,
      testCaseInputKey: (current.testCaseInputKey || 0) + 1
    }));
  };

  const submitList = async (event) => {
    event.preventDefault();
    const result = await run(() => createTeamProblemList(teamId, {
      title: form.listTitle?.trim(),
      description: form.listDescription?.trim() || ''
    }), 'teams.listCreated');
    if (result) setForm((current) => ({ ...current, listTitle: '', listDescription: '' }));
  };

  const submitListEntry = async (event) => {
    event.preventDefault();
    const result = await run(() => addTeamProblemListEntry(teamId, selectedList.id, {
      team_problem_id: Number(form.listProblemId),
      order: Number(form.listProblemOrder) || 0
    }), 'teams.listEntryAdded');
    if (result) {
      try {
        const detail = await getTeamProblemList(teamId, selectedList.id);
        setSelectedList(detail);
      } catch (requestError) {
        setError(requestError.message || t('teams.loadFailed'));
      }
      setForm((current) => ({ ...current, listProblemId: '', listProblemOrder: '' }));
    }
  };

  const submitAssignment = async (event) => {
    event.preventDefault();
    const problemIds = (form.assignmentProblems || '').split(/[,\s]+/).map(Number).filter(Number.isFinite);
    const result = await run(() => createTeamAssignment(teamId, {
      title: form.assignmentTitle?.trim(),
      description: form.assignmentDescription?.trim() || '',
      ...(form.assignmentStarts ? { starts_at: new Date(form.assignmentStarts).toISOString() } : {}),
      ...(form.assignmentDue ? { due_at: new Date(form.assignmentDue).toISOString() } : {}),
      ...(problemIds.length ? { problem_ids: [...new Set(problemIds)] } : {})
    }), 'teams.assignmentCreated');
    if (result) setForm((current) => ({ ...current, assignmentTitle: '', assignmentDescription: '', assignmentProblems: '', assignmentStarts: '', assignmentDue: '' }));
  };

  const submitAssignmentCode = async (event) => {
    event.preventDefault();
    const result = await run(() => submitTeamAssignment(teamId, selectedAssignment.id, {
      problem_id: Number(form.assignmentProblemId),
      language: form.assignmentLanguage || 'cpp',
      code: form.assignmentCode || ''
    }), 'teams.assignmentSubmitted', false);
    if (result) setForm((current) => ({ ...current, assignmentCode: '' }));
  };

  const submitContest = async (event) => {
    event.preventDefault();
    const result = await run(() => createTeamContest(teamId, {
      title: form.contestTitle?.trim(),
      description: form.contestDescription?.trim() || '',
      start_time: new Date(form.contestStarts).toISOString(),
      end_time: new Date(form.contestEnds).toISOString(),
      contest_format: form.contestFormat || 'ICPC',
      access_type: form.contestAccess || 'team_invite',
      require_registration: form.contestRegistration !== false
    }), 'teams.contestCreated');
    if (result) setForm((current) => ({ ...current, contestTitle: '', contestDescription: '', contestStarts: '', contestEnds: '' }));
  };

  const submitContestProblem = async (event) => {
    event.preventDefault();
    const result = await run(() => addContestProblem(Number(form.selectedContestId), {
      problem_id: Number(form.contestProblemId),
      label: form.contestProblemLabel?.trim(),
      order: Number(form.contestProblemOrder) || 1
    }), 'teams.contestProblemAdded');
    if (result) setForm((current) => ({ ...current, contestProblemId: '', contestProblemLabel: '', contestProblemOrder: '' }));
  };

  const submitContestInvitation = async (event) => {
    event.preventDefault();
    const result = await run(() => createContestInvitation(Number(form.selectedContestId), {
      max_uses: Number(form.contestInviteUses) || 1,
      ...(form.contestInviteExpiry ? { expires_at: new Date(form.contestInviteExpiry).toISOString() } : {})
    }), 'teams.contestInviteCreated', false);
    if (result) setCreatedContestInvite(result);
  };

  const submitContestInviteRegistration = async (event) => {
    event.preventDefault();
    const result = await run(() => registerForContestByInvite(contestInviteCode.trim()), 'teams.contestRegistered', false);
    if (result) {
      setContestInviteCode('');
      await reloadSelectedTeam();
    }
  };

  const downloadCsv = async (downloadAction, filename) => {
    const result = await run(downloadAction, null, false);
    if (result) downloadBlob(result, filename);
  };

  const openTeam = (item) => {
    setTeamId(entityId(item));
    setTeam(item);
    setCreating(false);
    setForm({});
    setSelectedList(null);
    setSelectedAssignment(null);
    setCreatedInvite(null);
    setCreatedContestInvite(null);
    setTab('overview');
    setError('');
    setNotice('');
  };

  const memberCount = Number(team?.member_count) || members.length;

  if (!currentUser) {
    return (
      <div className="window-page-shell teams-shell">
        <div className="teams-empty-state">
          <span className="teams-hero-icon"><UsersRound size={25} /></span>
          <h2>{t('teams.title')}</h2>
          <p>{t('teams.loginRequired')}</p>
        </div>
      </div>
    );
  }

  const teamForm = (
    <form className="team-card team-form" onSubmit={submitCreateTeam}>
      <div className="team-card-heading"><h3>{t('teams.createTeam')}</h3><button type="button" className="team-icon-button" aria-label={t('teams.back')} onClick={() => setCreating(false)}><X size={17} /></button></div>
      <Field label={t('teams.teamName')}><input value={form.name || ''} maxLength={100} required onChange={(event) => setForm({ ...form, name: event.target.value })} /></Field>
      <Field label={t('teams.teamDescription')}><textarea value={form.description || ''} onChange={(event) => setForm({ ...form, description: event.target.value })} /></Field>
      <Field label={t('teams.visibility')}>
        <select value={form.is_public === false ? 'private' : 'public'} onChange={(event) => setForm({ ...form, is_public: event.target.value === 'public' })}>
          <option value="public">{t('teams.public')}</option><option value="private">{t('teams.private')}</option>
        </select>
      </Field>
      <Field label={t('teams.joinPolicy')}>
        <select value={form.join_policy || 'open'} onChange={(event) => setForm({ ...form, join_policy: event.target.value })}>
          <option value="open">{t('teams.policy.open')}</option><option value="approval">{t('teams.policy.approval')}</option><option value="closed">{t('teams.policy.closed')}</option>
        </select>
      </Field>
      {error && <p className="team-error">{error}</p>}
      <button className="teams-primary-action" type="submit" disabled={busy}>{t(busy ? 'teams.saving' : 'teams.createTeam')}</button>
    </form>
  );

  const memberPanel = (
    <div className="team-card">
      <div className="team-card-heading"><div><h3>{t('teams.members')} <span className="team-count">{memberCount}</span></h3><p>{t('teams.membersDescription')}</p></div></div>
      {canManageMembers && (
        <div className="team-manager-tools">
          <form className="team-inline-form" onSubmit={submitMember}>
            <input aria-label={t('teams.username')} placeholder={t('teams.username')} value={form.batchMode ? form.batchUsernames || '' : form.username || ''} onChange={(event) => setForm({ ...form, [form.batchMode ? 'batchUsernames' : 'username']: event.target.value })} required />
            <label className="team-checkbox"><input type="checkbox" checked={Boolean(form.batchMode)} onChange={(event) => setForm({ ...form, batchMode: event.target.checked })} />{t('teams.batchAdd')}</label>
            <button type="submit" className="team-small-primary" disabled={busy}><Plus size={14} />{t('teams.addMember')}</button>
          </form>
        </div>
      )}
      <div className="team-member-list">
        {members.map((member) => {
          const uid = userId(member);
          const name = member.username || member.nickname || `#${uid}`;
          const memberIsOwner = member.role === 'owner';
          return (
            <article className="team-member-row" key={uid}>
              <span className="team-member-avatar">{name.slice(0, 1).toUpperCase()}</span>
              <div className="team-member-copy"><strong>{member.nickname || member.user?.nickname || name}</strong><small>@{member.username || member.user?.username || name}</small></div>
              {memberIsOwner ? <span className="team-role owner">{t('teams.owner')}</span> : <span className="team-role">{t('teams.member')}</span>}
              {canManageMembers && !memberIsOwner && (
                      <button type="button" className="team-icon-button danger" title={t('teams.removeMember')} aria-label={`${t('teams.removeMember')} ${name}`} onClick={() => setConfirmAction({ type: 'remove-member', member })}><X size={15} /></button>
              )}
              {isOwner && !memberIsOwner && <details className="team-permission-details">
                <summary>{t('teams.permissions')}</summary>
                <div className="team-permission-list">
                  {PERMISSIONS.map((flag) => <label key={flag}><input type="checkbox" checked={Boolean(member[flag])} disabled={busy} onChange={(event) => savePermissions(member, flag, event.target.checked)} />{t(`teams.permission.${flag}`)}</label>)}
                </div>
              </details>}
            </article>
          );
        })}
        {!members.length && <p className="team-muted">{t('teams.noMembers')}</p>}
      </div>
      {canManageMembers && (
        <>
          <div className="team-subsection-heading"><h4>{t('teams.joinRequests')}</h4><span className="team-count">{joinRequests.length}</span></div>
          {joinRequests.map((request) => <div className="team-request-row" key={request.id}>
            <span>{request.username || request.user?.username || `#${request.user_id}`}</span>
            <div><button type="button" className="team-small-primary" disabled={busy} onClick={() => run(() => reviewTeamJoinRequest(teamId, request.id, 'approved'), 'teams.requestApproved')}><Check size={14} />{t('teams.approve')}</button><button type="button" className="team-small-danger" disabled={busy} onClick={() => run(() => reviewTeamJoinRequest(teamId, request.id, 'rejected'), 'teams.requestRejected')}><X size={14} />{t('teams.reject')}</button></div>
          </div>)}
          <div className="team-subsection-heading"><h4>{t('teams.invitations')}</h4></div>
          <form className="team-inline-form" onSubmit={submitInvitation}>
            <Field label={t('teams.maxUses')}><input type="number" min="1" max="100" value={form.maxUses || '1'} onChange={(event) => setForm({ ...form, maxUses: event.target.value })} /></Field>
            <Field label={t('teams.expiresAt')}><input type="datetime-local" value={form.expiresAt || ''} onChange={(event) => setForm({ ...form, expiresAt: event.target.value })} /></Field>
            <button type="submit" className="team-small-primary" disabled={busy}><Link2 size={14} />{t('teams.createInvitation')}</button>
          </form>
          {createdInvite?.code && <div className="team-invite-code"><span>{createdInvite.code}</span><button type="button" onClick={() => navigator.clipboard?.writeText(createdInvite.code)}>{t('teams.copyCode')}</button></div>}
          {createdInvite?.id && <div className="team-request-row"><span>{createdInvite.code} · {createdInvite.max_uses}</span><button type="button" className="team-small-danger" onClick={() => setConfirmAction({ type: 'remove-invite', invitation: createdInvite })}><Trash2 size={14} />{t('teams.revoke')}</button></div>}
        </>
      )}
    </div>
  );

  const problemsPanel = (
    <div className={`team-two-column ${tab === 'lists' ? 'team-lists-only' : 'team-problems-only'}`}>
      <div className="team-card">
        <div className="team-card-heading"><div><h3>{t('teams.teamProblems')}</h3><p>{t('teams.problemBankDescription')}</p></div></div>
        {can('manage_problems') && <form className="team-form-grid" onSubmit={submitProblem}>
          <Field label={t('teams.addMode')}><select value={form.problemSource || 'existing'} onChange={(event) => setForm({ ...form, problemSource: event.target.value })}><option value="existing">{t('teams.copyProblem')}</option><option value="create">{t('teams.newTeamProblem')}</option></select></Field>
          {form.problemSource !== 'create' ? <Field label={t('teams.sourceProblemId')}><input type="number" min="1" required value={form.sourceProblemId || ''} onChange={(event) => setForm({ ...form, sourceProblemId: event.target.value })} /></Field> : <>
            <Field label={t('teams.problemTitle')}><input required value={form.problemTitle || ''} onChange={(event) => setForm({ ...form, problemTitle: event.target.value })} /></Field>
            <Field label={t('teams.difficulty')}><select value={form.difficulty || 'Easy'} onChange={(event) => setForm({ ...form, difficulty: event.target.value })}><option>Easy</option><option>Medium</option><option>Hard</option></select></Field>
            <Field label={t('teams.timeLimit')}><input type="number" min="1" value={form.timeLimit || '1000'} onChange={(event) => setForm({ ...form, timeLimit: event.target.value })} /></Field>
            <Field label={t('teams.memoryLimit')}><input type="number" min="17" max="2047" value={form.memoryLimit || '256'} onChange={(event) => setForm({ ...form, memoryLimit: event.target.value })} /></Field>
            <Field label={t('teams.problemDescription')} className="span-all"><textarea value={form.problemDescription || ''} onChange={(event) => setForm({ ...form, problemDescription: event.target.value })} /></Field>
            <Field label={t('teams.testCaseZip')} className="span-all">
              <input
                key={form.testCaseInputKey || 0}
                type="file"
                accept=".zip,application/zip"
                required
                onChange={(event) => setForm({ ...form, testCaseFile: event.target.files?.[0] || null })}
              />
              <small className="team-field-hint">{t('teams.testCaseZipHint')}</small>
            </Field>
          </>}
          <button type="submit" className="teams-primary-action" disabled={busy}><Plus size={15} />{t('teams.addProblem')}</button>
        </form>}
        <div className="team-data-list">
          {problems.map((problem) => <div className="team-data-row" key={entityId(problem)}><span className="team-list-number">#{entityId(problem)}</span><strong>{problem.title}</strong><small>{problem.difficulty || ''}</small>{problem.source_problem_id && <span className="team-role">{t('teams.copied')}</span>}</div>)}
          {!problems.length && <p className="team-muted">{t('teams.noProblems')}</p>}
        </div>
      </div>
      <div className="team-card">
        <div className="team-card-heading"><div><h3>{t('teams.problemLists')}</h3><p>{t('teams.problemListsDescription')}</p></div></div>
        {can('manage_problem_sets') && <form className="team-form-grid" onSubmit={submitList}>
          <Field label={t('teams.listTitle')}><input required value={form.listTitle || ''} onChange={(event) => setForm({ ...form, listTitle: event.target.value })} /></Field>
          <Field label={t('teams.listDescription')}><input value={form.listDescription || ''} onChange={(event) => setForm({ ...form, listDescription: event.target.value })} /></Field>
          <button type="submit" className="team-small-primary" disabled={busy}><Plus size={14} />{t('teams.createList')}</button>
        </form>}
        <div className="team-data-list">
          {problemLists.map((list) => <button type="button" className={`team-data-row team-list-button ${selectedList?.id === list.id ? 'active' : ''}`} key={list.id} onClick={async () => {
            setError('');
            try { setSelectedList(await getTeamProblemList(teamId, list.id)); } catch (requestError) { setError(requestError.message); }
          }}><strong>{list.title}</strong><small>{list.description}</small><span className="team-row-actions">{can('manage_problem_sets') && <span onClick={(event) => { event.stopPropagation(); setConfirmAction({ type: 'delete-list', list }); }}><Trash2 size={14} /></span>}</span></button>)}
          {!problemLists.length && <p className="team-muted">{t('teams.noLists')}</p>}
        </div>
        {selectedList && <div className="team-list-detail">
          <div className="team-subsection-heading"><h4>{selectedList.title}</h4>{can('manage_problem_sets') && <button type="button" className="team-small-secondary" onClick={async () => {
            const title = window.prompt(t('teams.listTitle'), selectedList.title);
            if (title?.trim()) await run(() => updateTeamProblemList(teamId, selectedList.id, { title: title.trim() }), 'teams.listUpdated');
          }}>{t('teams.rename')}</button>}</div>
          {can('manage_problem_sets') && <form className="team-inline-form" onSubmit={submitListEntry}>
            <select aria-label={t('teams.selectTeamProblem')} required value={form.listProblemId || ''} onChange={(event) => setForm({ ...form, listProblemId: event.target.value })}><option value="">{t('teams.selectTeamProblem')}</option>{problems.map((problem) => <option key={entityId(problem)} value={entityId(problem)}>{problem.title}</option>)}</select>
            <input type="number" aria-label={t('teams.order')} value={form.listProblemOrder || '0'} onChange={(event) => setForm({ ...form, listProblemOrder: event.target.value })} />
            <button type="submit" className="team-small-primary" disabled={busy}><Plus size={14} />{t('teams.addToList')}</button>
          </form>}
          {(selectedList.problems || []).map((problem) => <div className="team-data-row" key={problem.team_problem_id || problem.id}><span className="team-list-number">{problem.order}</span><strong>{problem.title}</strong>{can('manage_problem_sets') && <button type="button" className="team-icon-button danger" aria-label={t('teams.removeFromList')} onClick={async () => {
            const result = await run(() => removeTeamProblemListEntry(teamId, selectedList.id, problem.entry_id ?? problem.id), 'teams.listEntryRemoved', false);
            if (result) {
              try { setSelectedList(await getTeamProblemList(teamId, selectedList.id)); } catch (requestError) { setError(requestError.message || t('teams.loadFailed')); }
            }
          }}><X size={14} /></button>}</div>)}
        </div>}
      </div>
    </div>
  );

  const assignmentsPanel = (
    <div className="team-two-column">
      <div className="team-card">
        <div className="team-card-heading"><div><h3>{t('teams.assignments')}</h3><p>{t('teams.assignmentsDescription')}</p></div></div>
        {can('manage_assignments') && <form className="team-form-grid" onSubmit={submitAssignment}>
          <Field label={t('teams.assignmentTitle')}><input required value={form.assignmentTitle || ''} onChange={(event) => setForm({ ...form, assignmentTitle: event.target.value })} /></Field>
          <Field label={t('teams.assignmentProblems')}><input placeholder="1, 2" value={form.assignmentProblems || ''} onChange={(event) => setForm({ ...form, assignmentProblems: event.target.value })} /></Field>
          <Field label={t('teams.startsAt')}><input type="datetime-local" value={form.assignmentStarts || ''} onChange={(event) => setForm({ ...form, assignmentStarts: event.target.value })} /></Field>
          <Field label={t('teams.dueAt')}><input type="datetime-local" value={form.assignmentDue || ''} onChange={(event) => setForm({ ...form, assignmentDue: event.target.value })} /></Field>
          <Field label={t('teams.assignmentDescription')} className="span-all"><textarea value={form.assignmentDescription || ''} onChange={(event) => setForm({ ...form, assignmentDescription: event.target.value })} /></Field>
          <button type="submit" className="teams-primary-action" disabled={busy}><Plus size={15} />{t('teams.createAssignment')}</button>
        </form>}
        <div className="team-data-list">
          {assignments.map((assignment) => <button type="button" className={`team-data-row team-list-button ${selectedAssignment?.id === assignment.id ? 'active' : ''}`} key={assignment.id} onClick={() => setSelectedAssignment(assignment)}>
            <strong>{assignment.title}</strong><small>{assignment.description || ''}</small>
            {can('manage_assignments') && <span className="team-row-actions" title={t('teams.exportCsv')} onClick={(event) => {
              event.stopPropagation();
              downloadCsv(() => downloadTeamAssignmentCsv(teamId, assignment.id), `team-${teamId}-assignment-${assignment.id}.csv`);
            }}><Download size={15} /></span>}
          </button>)}
          {!assignments.length && <p className="team-muted">{t('teams.noAssignments')}</p>}
        </div>
      </div>
      <div className="team-card">
        <div className="team-card-heading"><div><h3>{selectedAssignment?.title || t('teams.submitAssignment')}</h3><p>{selectedAssignment?.description || t('teams.assignmentSubmitHint')}</p></div></div>
        {selectedAssignment ? <form className="team-form-grid" onSubmit={submitAssignmentCode}>
          <Field label={t('teams.problemId')}><input required type="number" min="1" value={form.assignmentProblemId || ''} onChange={(event) => setForm({ ...form, assignmentProblemId: event.target.value })} /></Field>
          <Field label={t('teams.language')}><select value={form.assignmentLanguage || 'cpp'} onChange={(event) => setForm({ ...form, assignmentLanguage: event.target.value })}>{LANGUAGES.map((item) => <option key={item}>{item}</option>)}</select></Field>
          <Field label={t('teams.sourceCode')} className="span-all"><textarea className="team-code-input" required value={form.assignmentCode || ''} onChange={(event) => setForm({ ...form, assignmentCode: event.target.value })} /></Field>
          <button type="submit" className="teams-primary-action" disabled={busy}>{t('teams.submitAssignment')}</button>
        </form> : <div className="team-empty-panel"><ClipboardList size={23} /><p>{t('teams.selectAssignment')}</p></div>}
      </div>
    </div>
  );

  const contestsPanel = (
    <div className="team-two-column">
      <div className="team-card">
        <div className="team-card-heading"><div><h3>{t('teams.contests')}</h3><p>{t('teams.contestsDescription')}</p></div></div>
        {can('manage_contests') && <form className="team-form-grid" onSubmit={submitContest}>
          <Field label={t('teams.contestTitle')}><input required value={form.contestTitle || ''} onChange={(event) => setForm({ ...form, contestTitle: event.target.value })} /></Field>
          <Field label={t('teams.contestFormat')}><select value={form.contestFormat || 'ICPC'} onChange={(event) => setForm({ ...form, contestFormat: event.target.value })}>{['ICPC', 'OI', 'IOI', 'LEDOU'].map((value) => <option key={value}>{value}</option>)}</select></Field>
          <Field label={t('teams.startsAt')}><input type="datetime-local" required value={form.contestStarts || ''} onChange={(event) => setForm({ ...form, contestStarts: event.target.value })} /></Field>
          <Field label={t('teams.endsAt')}><input type="datetime-local" required value={form.contestEnds || ''} onChange={(event) => setForm({ ...form, contestEnds: event.target.value })} /></Field>
          <Field label={t('teams.contestAccess')}><select value={form.contestAccess || 'team_invite'} onChange={(event) => setForm({ ...form, contestAccess: event.target.value })}><option value="team_invite">{t('teams.teamInvite')}</option><option value="public">{t('teams.public')}</option></select></Field>
          <Field label={t('teams.contestRegistration')}><select value={form.contestRegistration === false ? 'false' : 'true'} onChange={(event) => setForm({ ...form, contestRegistration: event.target.value === 'true' })}><option value="true">{t('common.yes')}</option><option value="false">{t('common.no')}</option></select></Field>
          <Field label={t('teams.contestDescription')} className="span-all"><textarea value={form.contestDescription || ''} onChange={(event) => setForm({ ...form, contestDescription: event.target.value })} /></Field>
          <button type="submit" className="teams-primary-action" disabled={busy}><Plus size={15} />{t('teams.createContest')}</button>
        </form>}
        <div className="team-data-list">
          {contests.map((contest) => <div className={`team-data-row team-contest-row ${String(form.selectedContestId) === String(contest.id) ? 'active' : ''}`} key={contest.id}>
            <button type="button" className="team-row-main" onClick={() => setForm({ ...form, selectedContestId: contest.id })}>
              <strong>{contest.title}</strong><small>{contest.contest_format || contest.status || ''} · {contest.access_type || ''}</small>
            </button>
            {can('manage_contests') && <button type="button" className="team-small-secondary" onClick={() => downloadCsv(() => downloadContestStandingCsv(contest.id), `contest-${contest.id}-standing.csv`)}><Download size={14} />{t('teams.exportStanding')}</button>}
            <button type="button" className="team-small-secondary" onClick={() => onOpenContest?.(contest.id)}>{t('teams.openContest')}<ArrowUpRight size={14} /></button>
            <button type="button" className="team-small-primary" onClick={() => run(() => registerForContest(contest.id), 'teams.contestRegistered')}><Check size={14} />{t('teams.register')}</button>
          </div>)}
          {!contests.length && <p className="team-muted">{t('teams.noContests')}</p>}
        </div>
        <form className="team-inline-form team-code-join" onSubmit={submitContestInviteRegistration}>
          <input aria-label={t('teams.contestInviteCode')} placeholder={t('teams.contestInviteCode')} value={contestInviteCode} onChange={(event) => setContestInviteCode(event.target.value)} required />
          <button type="submit" className="team-small-primary" disabled={busy}><Link2 size={14} />{t('teams.registerWithCode')}</button>
        </form>
      </div>
      <div className="team-card">
        <div className="team-card-heading"><div><h3>{t('teams.contestManagement')}</h3><p>{t('teams.contestManagementHint')}</p></div></div>
        {can('manage_contests') && <form className="team-form-grid" onSubmit={submitContestProblem}>
          <Field label={t('teams.selectContest')} className="span-all"><select required value={form.selectedContestId || ''} onChange={(event) => setForm({ ...form, selectedContestId: event.target.value })}><option value="">{t('teams.selectContest')}</option>{contests.map((contest) => <option key={contest.id} value={contest.id}>{contest.title}</option>)}</select></Field>
          <Field label={t('teams.problemId')}><input required type="number" min="1" value={form.contestProblemId || ''} onChange={(event) => setForm({ ...form, contestProblemId: event.target.value })} /></Field>
          <Field label={t('teams.problemLabel')}><input required value={form.contestProblemLabel || ''} onChange={(event) => setForm({ ...form, contestProblemLabel: event.target.value })} /></Field>
          <Field label={t('teams.order')}><input type="number" min="1" value={form.contestProblemOrder || '1'} onChange={(event) => setForm({ ...form, contestProblemOrder: event.target.value })} /></Field>
          <button type="submit" className="team-small-primary" disabled={busy || !form.selectedContestId}><Plus size={14} />{t('teams.addProblem')}</button>
        </form>}
        {can('manage_contests') && form.selectedContestId && <form className="team-form-grid team-top-gap" onSubmit={submitContestInvitation}>
          <h4 className="span-all">{t('teams.createContestInvitation')}</h4>
          <Field label={t('teams.maxUses')}><input type="number" min="1" max="100" value={form.contestInviteUses || '1'} onChange={(event) => setForm({ ...form, contestInviteUses: event.target.value })} /></Field>
          <Field label={t('teams.expiresAt')}><input type="datetime-local" value={form.contestInviteExpiry || ''} onChange={(event) => setForm({ ...form, contestInviteExpiry: event.target.value })} /></Field>
          <button type="submit" className="team-small-primary" disabled={busy}><MailPlus size={14} />{t('teams.createInvitation')}</button>
          {createdContestInvite?.code && <div className="team-invite-code span-all"><span>{createdContestInvite.code}</span><button type="button" onClick={() => navigator.clipboard?.writeText(createdContestInvite.code)}>{t('teams.copyCode')}</button></div>}
        </form>}
      </div>
    </div>
  );

  return (
    <div className="window-page-shell teams-shell">
      <header className="window-page-header teams-page-header">
        <div>
          <p className="window-page-kicker">{t('teams.kicker')}</p>
          <h2>{team?.name || t('teams.title')}</h2>
        </div>
        {team && <button type="button" className="team-back-button" onClick={() => { setTeamId(null); setCreating(false); setSelectedList(null); setSelectedAssignment(null); }}><ArrowLeft size={15} />{t('teams.allTeams')}</button>}
        {!team && <button type="button" className="teams-primary-action" onClick={() => { setForm({ join_policy: 'open', is_public: true }); setCreating(true); }}><Plus size={16} />{t('teams.createTeam')}</button>}
      </header>
      <div className="teams-content teams-live-content">
        {!team && !creating && error && <p className="team-error" role="alert">{error}</p>}
        {!team && !creating && notice && <p className="team-notice" role="status">{notice}</p>}
        {!teamId && !creating ? (
          <>
            <section className="teams-hero">
              <div className="teams-hero-copy">
                <span className="teams-eyebrow">{t('teams.workspaceLabel')}</span>
                <h3>{t('teams.heroTitle')}</h3>
                <p>{t('teams.heroDescription')}</p>
                <form className="team-inline-form team-join-code-form" onSubmit={actJoinInvite}>
                  <input aria-label={t('teams.teamInviteCode')} placeholder={t('teams.teamInviteCode')} value={inviteCode} onChange={(event) => setInviteCode(event.target.value)} required />
                  <button type="submit" className="teams-secondary-action" disabled={busy}><Link2 size={15} />{t('teams.joinWithCode')}</button>
                </form>
              </div>
              <div className="teams-hero-art" aria-hidden="true"><span className="teams-orbit teams-orbit-one" /><span className="teams-orbit teams-orbit-two" /><span className="teams-art-card teams-art-card-main"><UsersRound size={34} /></span><span className="teams-art-card teams-art-card-small"><BookOpen size={19} /></span><span className="teams-art-dot" /></div>
            </section>
            <section className="teams-section">
              <div className="teams-section-heading"><div><p>{t('teams.yourSpace')}</p><h3>{t('teams.myTeams')}</h3></div><button type="button" className="team-small-secondary" onClick={() => refreshTeams().catch((requestError) => setError(requestError.message))}>{t('teams.refresh')}</button></div>
              {loadingTeams ? <div className="team-empty-panel">{t('common.loading')}</div> : teams.length ? <div className="team-directory-grid">
                {teams.map((item) => {
                  const isMember = Boolean(item.is_member);
                  return <article className="team-directory-card" key={entityId(item)}>
                    <div className="team-directory-icon"><UsersRound size={20} /></div>
                    <div className="team-directory-main"><h3>{item.name}</h3><p>{item.description || t('teams.noDescription')}</p><div className="team-directory-meta"><span>{t(item.is_public ? 'teams.public' : 'teams.private')}</span><span>{t(`teams.policy.${item.join_policy || 'open'}`)}</span><span>{t('teams.memberCount', { count: item.member_count || 0 })}</span></div></div>
                    {isMember ? <button type="button" className="team-small-primary" onClick={() => openTeam(item)}>{t('teams.openTeam')}<ArrowUpRight size={14} /></button>
                      : item.is_public && item.join_policy !== 'closed' ? <button type="button" className="team-small-secondary" disabled={busy} onClick={() => actJoinTeam(item)}><Plus size={14} />{item.join_policy === 'approval' ? t('teams.requestJoin') : t('teams.joinTeam')}</button>
                        : <span className="team-role">{t('teams.inviteOnly')}</span>}
                  </article>;
                })}
              </div> : <div className="teams-list-placeholder"><span className="teams-placeholder-icon"><UsersRound size={22} /></span><div><strong>{t('teams.noTeams')}</strong><p>{t('teams.noTeamsHint')}</p></div></div>}
            </section>
            <section className="teams-section teams-capabilities-section"><div className="teams-section-heading"><div><p>{t('teams.teamTools')}</p><h3>{t('teams.capabilitiesTitle')}</h3></div></div><div className="teams-capability-grid">{AREAS.map(({ key, icon: Icon }) => <article className="teams-capability-card" key={key}><span className="teams-capability-icon"><Icon size={19} /></span><div><h4>{t(`teams.area.${key}`)}</h4><p>{t(`teams.areaDescription.${key}`)}</p></div></article>)}</div></section>
          </>
        ) : creating ? teamForm : team ? (
          <div className="team-workspace">
            <aside className="team-workspace-sidebar">
              <div className="team-summary-card">
                <span className="team-summary-icon"><UsersRound size={22} /></span><h3>{team.name}</h3><p>{team.description || t('teams.noDescription')}</p>
                <span className="team-count">{t('teams.memberCount', { count: memberCount })}</span>
              </div>
              <nav className="team-section-nav" aria-label={t('teams.teamNavigation')}>
                <button type="button" className={tab === 'overview' ? 'active' : ''} onClick={() => setTab('overview')}><UsersRound size={16} />{t('teams.overview')}</button>
                {AREAS.map(({ key, icon: Icon }) => <button type="button" key={key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}><Icon size={16} />{t(`teams.area.${key}`)}</button>)}
              </nav>
              <div className="team-sidebar-actions">
                {!team.is_member && team.is_public && team.join_policy !== 'closed' && <button type="button" className="team-small-primary" onClick={() => actJoinTeam(team)} disabled={busy}>{team.join_policy === 'approval' ? t('teams.requestJoin') : t('teams.joinTeam')}</button>}
                {isOwner && <button type="button" className="team-small-secondary" onClick={() => { setForm({ name: team.name, description: team.description || '', is_public: team.is_public, join_policy: team.join_policy }); setTab('access'); }}>{t('teams.editTeam')}</button>}
                {team.is_member && !isOwner && <button type="button" className="team-small-danger" onClick={() => setConfirmAction('leave')}>{t('teams.leaveTeam')}</button>}
                {isOwner && <button type="button" className="team-small-danger" onClick={() => setConfirmAction('delete')}>{t('teams.deleteTeam')}</button>}
              </div>
            </aside>
            <main className="team-workspace-main">
              {loadingDetail ? <div className="team-empty-panel">{t('common.loading')}</div> : <>
                {tab === 'overview' && <section className="team-card team-overview-card">
                  <div className="team-card-heading"><div><h3>{t('teams.teamOverview')}</h3><p>{team.description || t('teams.noDescription')}</p></div><span className={`team-visibility-pill ${team.is_public ? 'public' : ''}`}><LockKeyhole size={13} />{t(team.is_public ? 'teams.public' : 'teams.private')}</span></div>
                  <div className="team-overview-stats"><div><span>{t('teams.memberCountLabel')}</span><strong>{memberCount}</strong></div><div><span>{t('teams.joinPolicy')}</span><strong>{t(`teams.policy.${team.join_policy || 'open'}`)}</strong></div><div><span>{t('teams.yourRole')}</span><strong>{isOwner ? t('teams.owner') : t('teams.member')}</strong></div></div>
                  <div className="team-overview-grid">{AREAS.map(({ key, icon: Icon }) => <button type="button" key={key} onClick={() => setTab(key)}><Icon size={18} /><span>{t(`teams.area.${key}`)}</span><ArrowUpRight size={14} /></button>)}</div>
                </section>}
                {tab === 'members' && team.is_member && memberPanel}
                {tab === 'problems' && team.is_member && problemsPanel}
                {tab === 'lists' && team.is_member && problemsPanel}
                {tab === 'assignments' && team.is_member && assignmentsPanel}
                {tab === 'contests' && team.is_member && contestsPanel}
                {tab === 'access' && team.is_member && <div className="team-card">
                  <div className="team-card-heading"><div><h3>{t('teams.teamAccess')}</h3><p>{t('teams.accessDescription')}</p></div></div>
                  {isOwner ? <form className="team-form-grid" onSubmit={actSaveTeam}>
                    <Field label={t('teams.teamName')}><input required maxLength={100} value={form.name ?? team.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></Field>
                    <Field label={t('teams.visibility')}><select value={form.is_public === false ? 'private' : 'public'} onChange={(event) => setForm({ ...form, is_public: event.target.value === 'public' })}><option value="public">{t('teams.public')}</option><option value="private">{t('teams.private')}</option></select></Field>
                    <Field label={t('teams.joinPolicy')}><select value={form.join_policy || team.join_policy || 'open'} onChange={(event) => setForm({ ...form, join_policy: event.target.value })}><option value="open">{t('teams.policy.open')}</option><option value="approval">{t('teams.policy.approval')}</option><option value="closed">{t('teams.policy.closed')}</option></select></Field>
                    <Field label={t('teams.teamDescription')} className="span-all"><textarea value={form.description ?? team.description ?? ''} onChange={(event) => setForm({ ...form, description: event.target.value })} /></Field>
                    <button className="teams-primary-action" type="submit" disabled={busy}>{t('teams.saveChanges')}</button>
                  </form> : <div className="team-empty-panel"><Shield size={22} /><p>{t('teams.ownerOnlySettings')}</p></div>}
                  <div className="team-subsection-heading"><h4>{t('teams.yourPermissions')}</h4></div>
                  {isOwner ? <p className="team-muted">{t('teams.ownerAllPermissions')}</p> : <div className="team-permission-list static">{PERMISSIONS.map((flag) => <label key={flag}><input type="checkbox" checked={Boolean(selectedMember?.[flag])} readOnly />{t(`teams.permission.${flag}`)}</label>)}</div>}
                </div>}
                {!team.is_member && <div className="team-empty-panel"><LockKeyhole size={24} /><p>{t('teams.memberOnlyDetail')}</p></div>}
              </>}
              {error && <p className="team-error" role="alert">{error}</p>}
              {notice && <p className="team-notice" role="status">{notice}</p>}
            </main>
          </div>
        ) : null}
      </div>
      {confirmAction && <div className="team-confirm-backdrop"><section className="team-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="team-confirm-title"><span className="team-confirm-icon"><LockKeyhole size={20} /></span><h3 id="team-confirm-title">{t(typeof confirmAction === 'string' ? confirmAction === 'leave' ? 'teams.confirmLeaveTitle' : 'teams.confirmDeleteTitle' : 'teams.confirmRemoveTitle')}</h3><p>{t(typeof confirmAction === 'string' ? confirmAction === 'leave' ? 'teams.confirmLeaveBody' : 'teams.confirmDeleteBody' : confirmAction.type === 'remove-member' ? 'teams.confirmRemoveBody' : confirmAction.type === 'remove-invite' ? 'teams.confirmRevokeBody' : 'teams.confirmListDeleteBody')}</p><div><button type="button" className="team-small-secondary" onClick={() => setConfirmAction(null)}>{t('teams.cancel')}</button><button type="button" className="team-small-danger" onClick={performConfirmedAction} disabled={busy}>{t('teams.confirm')}</button></div></section></div>}
    </div>
  );
}
