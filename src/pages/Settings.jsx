import React, { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../context/languageContext';
import { getCurrentSettings, updateCurrentSettings } from '../services/userService';
import { Languages, MoonStar, SunMedium } from 'lucide-react';
import './Settings.css';

const normalizeSettings = (settings) => ({
  theme: ['system', 'light', 'dark'].includes(settings?.theme) ? settings.theme : 'system',
  language: settings?.language === 'en' ? 'en' : 'zh-hans'
});

const applyTheme = (theme) => {
  document.documentElement.dataset.theme = theme;
};

export default function Settings() {
  const { t, setLanguage } = useLanguage();
  const [settings, setSettings] = useState({ theme: 'system', language: 'zh-hans' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const loadErrorText = useRef(t('userSettings.loadFailed'));

  useEffect(() => {
    loadErrorText.current = t('userSettings.loadFailed');
  }, [t]);

  useEffect(() => {
    let active = true;
    getCurrentSettings()
      .then((response) => {
        if (!active) return;
        const nextSettings = normalizeSettings(response);
        setSettings(nextSettings);
        applyTheme(nextSettings.theme);
        setLanguage(nextSettings.language === 'en' ? 'en' : 'zh');
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || loadErrorText.current);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [setLanguage]);

  const changeSetting = (event) => {
    setSettings((current) => ({ ...current, [event.target.name]: event.target.value }));
    setSaved(false);
  };

  const saveSettings = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      const response = await updateCurrentSettings(settings);
      const updatedSettings = normalizeSettings(response);
      setSettings(updatedSettings);
      applyTheme(updatedSettings.theme);
      setLanguage(updatedSettings.language === 'en' ? 'en' : 'zh');
      setSaved(true);
    } catch (requestError) {
      setError(requestError.message || t('userSettings.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="preferences-page">
      <header className="preferences-header">
        <p>{t('userSettings.kicker')}</p>
        <h1>{t('userSettings.title')}</h1>
        <span>{t('userSettings.description')}</span>
      </header>

      {error && <div className="preferences-message error" role="alert">{error}</div>}
      {saved && <div className="preferences-message success" role="status">{t('userSettings.saved')}</div>}

      {loading ? (
        <div className="preferences-loading" role="status">{t('userSettings.loading')}</div>
      ) : (
        <form className="preferences-form" onSubmit={saveSettings}>
          <section className="preferences-card">
            <div className="preferences-card-icon appearance">
              {settings.theme === 'dark' ? <MoonStar size={20} /> : <SunMedium size={20} />}
            </div>
            <div className="preferences-card-copy">
              <h2>{t('userSettings.appearance')}</h2>
              <p>{t('userSettings.themeDescription')}</p>
            </div>
            <label className="preferences-field">
              <span>{t('userSettings.theme')}</span>
              <select name="theme" value={settings.theme} onChange={changeSetting}>
                <option value="system">{t('userSettings.themeSystem')}</option>
                <option value="light">{t('userSettings.themeLight')}</option>
                <option value="dark">{t('userSettings.themeDark')}</option>
              </select>
            </label>
          </section>

          <section className="preferences-card">
            <div className="preferences-card-icon language">
              <Languages size={20} />
            </div>
            <div className="preferences-card-copy">
              <h2>{t('userSettings.language')}</h2>
              <p>{t('userSettings.languageDescription')}</p>
            </div>
            <label className="preferences-field">
              <span>{t('userSettings.language')}</span>
              <select name="language" value={settings.language} onChange={changeSetting}>
                <option value="zh-hans">中文</option>
                <option value="en">English</option>
              </select>
            </label>
          </section>

          <div className="preferences-actions">
            <button type="submit" className="preferences-save" disabled={saving}>
              {saving ? t('userSettings.saving') : t('userSettings.save')}
            </button>
          </div>
        </form>
      )}
    </main>
  );
}
