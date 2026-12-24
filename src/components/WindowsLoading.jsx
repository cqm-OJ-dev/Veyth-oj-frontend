import React, { useState } from 'react';
import './WindowsLoading.css';

/**
 * Windows 11 风格开机加载动画：环形流光圆点 + 中央 Logo。
 * Logo 支持自定义（优先级：props > localStorage 自定义 > 后端站点设置 > 默认 OJ Logo）。
 * 默认使用本站 OJ Logo：/logo.png
 */
export default function WindowsLoading({ logo, text }) {
  const DEFAULT_LOGO = '/logo.png';
  const [broken, setBroken] = useState(false);

  let customLogo = logo || '';
  if (!customLogo) {
    try {
      customLogo = localStorage.getItem('veyth-loading-logo')
        || localStorage.getItem('veyth-site-loading-logo')
        || '';
    } catch (_) { /* ignore */ }
  }
  const src = customLogo || DEFAULT_LOGO;

  return (
    <div className="win-loading-screen" role="status" aria-live="polite">
      <div className="win-loading-ring" aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => (
          <span key={i} className="win-loading-dot" style={{ '--i': i }} />
        ))}
      </div>
      <div className="win-loading-center" aria-hidden="true">
        {!broken && src ? (
          <img
            src={src}
            alt="OJ Logo"
            className="win-loading-logo"
            onError={() => setBroken(true)}
          />
        ) : (
          <span className="win-loading-logo-fallback">OJ</span>
        )}
      </div>
      <div className="win-loading-text">{text || '加载中'}</div>
      <div className="win-loading-dots"><i /><i /><i /></div>
    </div>
  );
}
