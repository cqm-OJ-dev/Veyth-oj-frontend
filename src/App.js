import React, { useState, useEffect } from 'react';
import Desktop from './components/Desktop';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import LoadingScreen from './LoadingScreen';
import WindowsLoading from './components/WindowsLoading';
import { desktopService } from './services/desktopService';
import Login from './pages/Login';
import Register from './pages/Register';
import OAuthCallback from './pages/OAuthCallback';
import NotFound from './pages/NotFound';
import { AuthProvider, useAuthContext } from './context/authContext';
import { LanguageProvider, useLanguage } from './context/languageContext';
import axios from 'axios';
import { API_BASE } from './services/authService';
import { getCurrentSettings } from './services/userService';
import './App.css';
import './pages/window-page.css';

function AppContent() {
  const { currentUser, login, logout } = useAuthContext();
  const { language, setLanguage, t } = useLanguage();
  const currentUserId = currentUser?.id;
  const currentUsername = currentUser?.username;
  const [isLoading, setIsLoading] = useState(true);
  const [showFeedbackPrompt, setShowFeedbackPrompt] = useState(false);
  const [settingsReady, setSettingsReady] = useState(false); // 个人设置（含壁纸）加载完成
  const [adminEnabled, setAdminEnabled] = useState(true); // 站点管理平台开关

  useEffect(() => {
    document.title = `${t('app.name')} · ${t('app.subtitle')}`;
  }, [t]);

  // 读取站点设置：自定义加载 Logo 与管理员功能开关（公开接口，未登录也生效）
  useEffect(() => {
    let active = true;
    desktopService.getSiteSettings().then((s) => {
      if (!active) return;
      try {
        localStorage.setItem('veyth-site-loading-logo', s?.loading_logo || '');
      } catch (_) {}
      if (typeof s?.admin_enabled === 'boolean') setAdminEnabled(s.admin_enabled);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    if (!currentUserId && !currentUsername) {
      document.documentElement.dataset.theme = 'system';
      setSettingsReady(true); // 未登录无需等待
      return () => { active = false; };
    }
    setSettingsReady(false);

    Promise.all([
      getCurrentSettings(),
      desktopService.getPreference().catch(() => ({ wallpaper: 'default' })),
    ])
      .then(([settings, pref]) => {
        if (!active) return;
        const theme = ['system', 'light', 'dark'].includes(settings?.theme) ? settings.theme : 'system';
        document.documentElement.dataset.theme = theme;
        setLanguage(settings?.language === 'en' ? 'en' : 'zh');
        // 壁纸偏好预热到 localStorage，Desktop 直接读，避免进入桌面后再闪一下
        try { localStorage.setItem('veyth-wallpaper', pref?.wallpaper || 'default'); } catch (_) {}
      })
      .catch((error) => {
        if (active) console.warn('Could not load user preferences:', error.message);
      })
      .finally(() => {
        if (active) setSettingsReady(true);
      });

    return () => { active = false; };
  }, [currentUserId, currentUsername, setLanguage]);

  useEffect(() => {
    const checkConnection = async () => {
      try {
        const response = await axios.post(`${API_BASE}/tests/test_conntect/`, {
          'message': 'ok'
        });
        if (response.status === 200) {
          // 连接正常，无需额外操作
        }
      } catch (error) {
        console.warn('Connection check failed:', error.message);
      } finally {
        setIsLoading(false);
      }
    };

    // 初始检查
    checkConnection();

    // 每30秒检查一次连接状态（降低频率，避免频繁请求和刷屏）
    const intervalId = setInterval(checkConnection, 30000);

    // 设置一个5秒的定时器来显示反馈提示
    const feedbackTimer = setTimeout(() => {
      setShowFeedbackPrompt(true);
    }, 5000);

    return () => {
      clearInterval(intervalId);
      clearTimeout(feedbackTimer);
    };
  }, []);

  // 将加载状态改为右下角通知，始终渲染 Desktop
  return (
    <Router>
      <div style={{ width: '100vw', height: '100vh' }}>
        {currentUser ? (
          settingsReady ? (
            <Routes>
              <Route path="/" element={<Desktop language={language} currentUser={currentUser} onLoginSuccess={login} onLogout={logout} adminEnabled={adminEnabled} />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          ) : (
            <WindowsLoading />
          )
        ) : (
          <Routes>
            <Route path="/login" element={<Login language={language} onLoginSuccess={login} />} />
            <Route path="/register" element={<Register language={language} />} />
            <Route path="/oauth/callback" element={<OAuthCallback onLoginSuccess={login} />} />
            <Route path="/" element={<Login language={language} onLoginSuccess={login} />} />
            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        )}
        {isLoading && (
          <LoadingScreen inline={true} showFeedbackPrompt={showFeedbackPrompt} />
        )}
      </div>
    </Router>
  );
}

function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </LanguageProvider>
  );
}

export default App;