import React from 'react';
import './WindowsLoading.css';

/**
 * Windows 风格全屏加载动画：环形转圈 + "加载中"。
 * 在个人设置（主题/语言/壁纸等）加载完成前显示，加载完进入桌面。
 */
export default function WindowsLoading() {
  return (
    <div className="win-loading-screen" role="status" aria-live="polite">
      <div className="win-loading-spinner" aria-hidden="true">
        <svg viewBox="0 0 120 120" width="120" height="120">
          <circle className="win-loading-track" cx="60" cy="60" r="52" />
          <circle className="win-loading-arc" cx="60" cy="60" r="52" />
        </svg>
      </div>
      <div className="win-loading-text">加载中</div>
      <div className="win-loading-dots"><i /><i /><i /></div>
    </div>
  );
}
