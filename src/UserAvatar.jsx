import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, LogOut, Settings, User } from 'lucide-react';
import { useLanguage } from './context/languageContext';

export default function UserAvatar({
  user,
  onLogout,
  onOpenProfile,
  onOpenSettings,
  className = ''
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState(null);
  const [avatarBroken, setAvatarBroken] = useState(false);
  const containerRef = useRef(null);
  const menuRef = useRef(null);
  const { t } = useLanguage();

  useEffect(() => {
    setAvatarBroken(false);
  }, [user?.avatar]);

  useEffect(() => {
    if (!isOpen) return undefined;

    const handleOutsideMouseDown = (event) => {
      const target = event.target;
      if (containerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setIsOpen(false);
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setIsOpen(false);
    };

    window.addEventListener('mousedown', handleOutsideMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handleOutsideMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleImageError = useCallback(() => setAvatarBroken(true), []);

  const toggleMenu = () => {
    if (isOpen) {
      setIsOpen(false);
      return;
    }

    const anchor = containerRef.current?.getBoundingClientRect();
    if (anchor) {
      const width = Math.min(380, window.innerWidth - 32);
      setMenuPosition({
        left: Math.max(16, Math.min(anchor.left, window.innerWidth - width - 16)),
        bottom: Math.max(16, window.innerHeight - anchor.top + 12),
        width
      });
    }
    setIsOpen(true);
  };

  const runMenuAction = (action) => {
    action?.();
    setIsOpen(false);
  };

  const handleLogout = async () => {
    await onLogout?.();
    setIsOpen(false);
  };

  if (!user) return null;

  const initial = (user.username || 'U').charAt(0).toUpperCase();
  const displayName = user.nickname || user.username;
  const showAvatar = Boolean(user.avatar) && !avatarBroken;

  return (
    <div className={`user-avatar-container ${className}`.trim()} ref={containerRef}>
      <button
        className="avatar-button"
        title={displayName}
        type="button"
        aria-label={t('avatar.openAccountMenu')}
        aria-expanded={isOpen}
        onClick={toggleMenu}
      >
        {showAvatar ? (
          <img
            src={user.avatar}
            alt=""
            className="avatar-img"
            onError={handleImageError}
          />
        ) : (
          <span>{initial}</span>
        )}
      </button>

      {isOpen && createPortal(
        <div
          ref={menuRef}
          className="user-dropdown account-menu-popup"
          data-start-menu-portal="true"
          role="dialog"
          aria-label={t('avatar.accountMenu')}
          style={{
            position: 'fixed',
            left: menuPosition?.left ?? 16,
            right: 'auto',
            bottom: menuPosition?.bottom ?? 16,
            width: menuPosition?.width ?? Math.min(380, window.innerWidth - 32)
          }}
        >
          <div className="user-dropdown-topbar">
            <div className="user-dropdown-brand">
              <span className="user-dropdown-brand-icon">
                <img src="/favicon.ico" alt="" />
              </span>
              <strong>Veyth OJ</strong>
            </div>
            <div className="user-dropdown-actions">
              <button
                type="button"
                className="user-dropdown-action"
                aria-label={t('avatar.settings')}
                title={t('avatar.settings')}
                onClick={() => runMenuAction(onOpenSettings)}
              >
                <Settings size={17} />
              </button>
              <button
                type="button"
                className="user-dropdown-action"
                aria-label={t('avatar.logout')}
                title={t('avatar.logout')}
                onClick={handleLogout}
              >
                <LogOut size={17} />
              </button>
            </div>
          </div>

          <div className="user-info">
            <div className="user-info-avatar">
              {showAvatar ? (
                <img
                  src={user.avatar}
                  alt=""
                  className="dropdown-avatar"
                  onError={handleImageError}
                />
              ) : (
                <span>{initial}</span>
              )}
            </div>
            <div className="user-info-text">
              <span className="username">{displayName}</span>
              {user.email && <span className="email">{user.email}</span>}
              {user.is_staff && <span className="staff-badge">{t('avatar.admin')}</span>}
              <button
                type="button"
                className="user-account-link"
                onClick={() => runMenuAction(onOpenProfile)}
              >
                {t('avatar.myAccount')}
              </button>
            </div>
          </div>

          <div className="dropdown-divider" />

          <button
            className="dropdown-item user-account-item"
            type="button"
            role="menuitem"
            onClick={() => runMenuAction(onOpenProfile)}
          >
            <User className="dropdown-icon" size={18} />
            <span className="user-account-item-copy">
              <strong>{t('avatar.profile')}</strong>
              <small>{t('avatar.profileDescription')}</small>
            </span>
            <ChevronRight className="user-account-chevron" size={17} />
          </button>

          <button
            className="dropdown-item user-account-item"
            type="button"
            role="menuitem"
            onClick={() => runMenuAction(onOpenSettings)}
          >
            <Settings className="dropdown-icon" size={18} />
            <span className="user-account-item-copy">
              <strong>{t('avatar.settings')}</strong>
              <small>{t('avatar.settingsDescription')}</small>
            </span>
            <ChevronRight className="user-account-chevron" size={17} />
          </button>

          <div className="user-dropdown-footer">
            <span>{t('avatar.accountFooter')}</span>
            <button type="button" onClick={() => runMenuAction(onOpenProfile)}>
              {t('avatar.manageAccount')}
              <ChevronRight size={15} />
            </button>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
