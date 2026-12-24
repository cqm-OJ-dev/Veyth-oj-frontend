import { API_BASE, getCookie } from './authService';

/**
 * 桌面服务：图标位置持久化 + 虚拟文件/文件夹。
 * 复用 judgeService 的认证方式：user cookie 里的 accessToken → Token 认证。
 */
function authHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  try {
    const userCookie = getCookie('user');
    if (userCookie) {
      const user = JSON.parse(userCookie);
      const token = user?.accessToken;
      if (token) headers['Authorization'] = `Token ${token}`;
    }
  } catch (_) { /* 未登录时按匿名处理，后端会返回 401 */ }
  return headers;
}

function base() {
  return String(API_BASE || '').replace(/\/$/, '');
}

async function request(path, options = {}) {
  const res = await fetch(base() + '/api/system' + path, {
    ...options,
    headers: { ...authHeaders(), ...(options.headers || {}) },
  });
  let data;
  try { data = await res.json(); }
  catch { data = { ok: false, error: `HTTP ${res.status}` }; }
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return data;
}

export const desktopService = {
  /** 获取当前用户所有图标位置 {key:{x,y}} */
  getIcons() {
    return request('/desktop/icons').then(d => d.icons || {});
  },
  /** 批量保存图标位置 [{key,x,y}] */
  saveIcons(icons) {
    return request('/desktop/icons', {
      method: 'POST', body: JSON.stringify({ icons }),
    });
  },
  /** 列出桌面文件（parent 为空则根目录） */
  listFiles(parent = null) {
    const hasParent = parent !== null && parent !== undefined;
    const q = hasParent ? `?parent=${encodeURIComponent(parent)}` : '';
    return request('/desktop/files' + q).then((data) => {
      const files = Array.isArray(data)
        ? data
        : data.files ?? data.results ?? data.data?.files ?? data.data?.results;
      if (!Array.isArray(files)) throw new Error('文件列表响应格式错误。');
      return files;
    });
  },
  /** 新建文件/文件夹 */
  createFile(name, kind = 'file', parent = null, extra = {}) {
    return request('/desktop/files', {
      method: 'POST',
      body: JSON.stringify({ name, kind, parent, ...extra }),
    }).then(d => d.file);
  },
  /** 更新文件（改名/内容/位置） */
  updateFile(id, patch) {
    return request(`/desktop/files/${id}`, {
      method: 'PATCH', body: JSON.stringify(patch),
    }).then(d => d.file);
  },
  /** 删除文件（文件夹级联删除子项） */
  deleteFile(id) {
    return request(`/desktop/files/${id}`, { method: 'DELETE' });
  },
  /** 读取桌面偏好（壁纸） */
  getPreference() {
    return request('/desktop/preference').catch(() => ({ wallpaper: 'default' }));
  },
  /** 站点设置（公开读：管理平台开关 + 加载动画自定义 Logo） */
  getSiteSettings() {
    return request('/site-settings').catch(() => ({ admin_enabled: true, loading_logo: '' }));
  },
  /** 保存站点设置（仅 superuser） */
  saveSiteSettings(patch) {
    return request('/site-settings', { method: 'PUT', body: JSON.stringify(patch) });
  },
  /** 保存桌面偏好（壁纸） */
  savePreference(wallpaper) {
    return request('/desktop/preference', {
      method: 'PUT', body: JSON.stringify({ wallpaper }),
    });
  },
};
