import React from 'react';
import './LoadingScreen.css';
import WindowsLoading from './components/WindowsLoading';

import { useLanguage } from './context/languageContext';

const LoadingScreen = ({ showFeedbackPrompt, inline = false }) => {
  const { t } = useLanguage();

  if (inline) {
    return (
      <div className="hydro-notification">
        <div className="hydro-notification-title">{t('app.name')}</div>
        <div className="hydro-notification-body">{t('loading.connecting')}</div>
      </div>
    );
  }

  return (
    <>
      <WindowsLoading text={t('loading.connecting')} />
      {showFeedbackPrompt && (
        <div className="feedback-prompt">
          <p>{t('loading.issues')}
            <button type="button" className="feedback-link" onClick={() => alert(t('loading.feedback'))}>
              {t('loading.feedback')}
            </button>
          </p>
        </div>
      )}
    </>
  );
};

export default LoadingScreen;
