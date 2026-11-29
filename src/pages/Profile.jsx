import React, { useEffect, useRef, useState } from 'react';
import { useAuthContext } from '../context/authContext';
import { useLanguage } from '../context/languageContext';
import { getCurrentProfile, updateCurrentProfile } from '../services/userService';
import '../components/Desktop.css';
import './Profile.css';

const profileFields = ['nickname', 'bio', 'school', 'organization', 'country'];

export default function Profile() {
  const { currentUser, updateCurrentUser } = useAuthContext();
  const { t } = useLanguage();
  const currentUserId = currentUser?.id;
  const currentUsername = currentUser?.username;
  const fileRef = useRef(null);
  const [profile, setProfile] = useState({
    username: currentUser?.username || '',
    email: currentUser?.email || '',
    nickname: currentUser?.nickname || '',
    avatar: currentUser?.avatar || '',
    bio: currentUser?.bio || '',
    school: currentUser?.school || '',
    organization: currentUser?.organization || '',
    country: currentUser?.country || ''
  });
  const [avatarUrlInput, setAvatarUrlInput] = useState(currentUser?.avatar || '');
  const [loading, setLoading] = useState(Boolean(currentUser));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);
  const [avatarBroken, setAvatarBroken] = useState(false);

  useEffect(() => {
    if (!currentUserId && !currentUsername) {
      setLoading(false);
      return undefined;
    }
    let active = true;
    setLoading(true);
    getCurrentProfile()
      .then((response) => {
        if (!active) return;
        setProfile((current) => ({ ...current, ...response }));
        setAvatarUrlInput(response.avatar || '');
        setAvatarBroken(false);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || t('profile.loadFailed'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [currentUserId, currentUsername, t]);

  if (!currentUser) {
    return (
      <div className="profile-page">
        <div className="profile-card">
          <p>{t('profile.notLoggedIn')}</p>
        </div>
      </div>
    );
  }

  const initial = (profile.username || currentUser.username || 'U').charAt(0).toUpperCase();
  const showAvatarImg = profile.avatar && !avatarBroken;

  const showToast = (type, text) => {
    setToast({ type, text });
    window.setTimeout(() => setToast(null), 2600);
  };

  const persistProfile = async (patch, successMessage) => {
    setSaving(true);
    setError('');
    try {
      const updatedProfile = await updateCurrentProfile(patch);
      setProfile((current) => ({ ...current, ...updatedProfile }));
      setAvatarUrlInput(updatedProfile.avatar || '');
      await updateCurrentUser(updatedProfile);
      setAvatarBroken(false);
      showToast('ok', successMessage);
    } catch (requestError) {
      setError(requestError.message || t('profile.saveFailed', { msg: '' }));
    } finally {
      setSaving(false);
    }
  };

  const saveProfile = (event) => {
    event.preventDefault();
    const patch = profileFields.reduce((fields, field) => {
      fields[field] = profile[field] || '';
      return fields;
    }, {});
    persistProfile(patch, t('profile.profileUpdated'));
  };

  const onPickFile = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!/^image\//.test(file.type)) {
      setError(t('profile.pickImage'));
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError(t('profile.tooLarge'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => setError(t('profile.readFailed'));
    reader.onload = () => persistProfile({ avatar: String(reader.result) }, t('profile.updated'));
    reader.readAsDataURL(file);
    event.target.value = '';
  };

  const applyAvatarUrl = (event) => {
    event.preventDefault();
    const avatar = avatarUrlInput.trim();
    if (!avatar) {
      setError(t('profile.needUrl'));
      return;
    }
    persistProfile({ avatar }, t('profile.updated'));
  };

  const clearAvatar = () => persistProfile({ avatar: '' }, t('profile.resetDone'));
  const updateField = (event) => {
    const { name, value } = event.target;
    setProfile((current) => ({ ...current, [name]: value }));
  };

  return (
    <div className="profile-page profile-window-page">
      {toast && <div className={`profile-toast ${toast.type}`} role="status">{toast.text}</div>}
      {error && <div className="profile-toast err" role="alert">{error}</div>}

      <div className="profile-card">
        <p className="window-page-kicker">{t('profile.title')}</p>
        <div className="profile-header">
          <div className="profile-avatar">
            {showAvatarImg ? (
              <img src={profile.avatar} alt={profile.username} onError={() => setAvatarBroken(true)} />
            ) : <span>{initial}</span>}
          </div>
          <div className="profile-header-text">
            <h2>{profile.nickname || profile.username}</h2>
            <p className="profile-email">{profile.email}</p>
            {currentUser.is_staff && <span className="staff-badge">{t('profile.admin')}</span>}
          </div>
        </div>

        <div className="profile-section">
          <h3>{t('profile.avatarTitle')}</h3>
          <div className="avatar-actions">
            <div className="avatar-action-row">
              <button
                type="button"
                className="btn-primary"
                disabled={saving}
                onClick={() => fileRef.current?.click()}
              >
                {saving ? t('profile.saving') : `📷 ${t('profile.upload')}`}
              </button>
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={onPickFile} />
            </div>
            <form className="avatar-action-row" onSubmit={applyAvatarUrl}>
              <input
                type="url"
                placeholder={t('profile.urlPlaceholder')}
                value={avatarUrlInput}
                onChange={(event) => setAvatarUrlInput(event.target.value)}
                disabled={saving}
                className="avatar-url-input"
              />
              <button type="submit" className="btn-secondary" disabled={saving}>{t('profile.applyUrl')}</button>
            </form>
            <div className="avatar-action-row">
              <button
                type="button"
                className="btn-ghost"
                disabled={saving || !profile.avatar}
                onClick={clearAvatar}
              >
                {t('profile.reset')}
              </button>
            </div>
          </div>
        </div>

        <form className="profile-section profile-edit-form" onSubmit={saveProfile}>
          <h3>{t('profile.accountTitle')}</h3>
          {loading ? <p>{t('profile.loading')}</p> : (
            <>
              <div className="info-list">
                <div className="info-row">
                  <span className="info-label">{t('profile.username')}</span>
                  <span className="info-value">{profile.username}</span>
                </div>
                <div className="info-row">
                  <span className="info-label">{t('profile.email')}</span>
                  <span className="info-value">{profile.email}</span>
                </div>
              </div>
              <div className="profile-fields">
                {profileFields.map((field) => (
                  <label key={field} className={field === 'bio' ? 'wide' : ''}>
                    <span>{t(`profile.${field}`)}</span>
                    {field === 'bio' ? (
                      <textarea name={field} value={profile[field] || ''} rows={4} onChange={updateField} maxLength={2000} />
                    ) : (
                      <input name={field} value={profile[field] || ''} onChange={updateField} maxLength={field === 'country' ? 2 : 120} />
                    )}
                  </label>
                ))}
              </div>
              <div className="profile-actions">
                <button type="submit" className="btn-primary" disabled={saving || loading}>
                  {saving ? t('profile.saving') : t('profile.save')}
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
