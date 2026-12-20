import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowUp, FileText, Folder, FolderPlus, Home, Plus, RefreshCw, Search } from 'lucide-react';
import { desktopService } from '../services/desktopService';
import './FileExplorer.css';

const itemName = (item) => item?.title || item?.name || '';
const itemKind = (item) => item?.kind === 'folder' ? 'folder' : 'file';
const DRAG_TYPE = 'application/x-veyth-desktop-item';
const CLIPBOARD_EVENT = 'veyth-file-explorer-clipboard';
let sharedClipboardItem = null;

export default function FileExplorer({
  folder,
  apps = [],
  appFolders = {},
  refreshVersion = 0,
  onOpenFile,
  onOpenApp,
  onMoveItem,
  onCreateItem,
  onRenameItem,
  onDeleteFile,
  onDeleteFolder
}) {
  const [path, setPath] = useState([folder]);
  const [items, setItems] = useState([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [menu, setMenu] = useState(null);
  const [deleteFolder, setDeleteFolder] = useState(null);
  const [clipboardItem, setClipboardItem] = useState(sharedClipboardItem);
  const currentFolder = path[path.length - 1] || folder;

  useEffect(() => {
    const syncClipboard = () => setClipboardItem(sharedClipboardItem);
    window.addEventListener(CLIPBOARD_EVENT, syncClipboard);
    return () => window.removeEventListener(CLIPBOARD_EVENT, syncClipboard);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    desktopService.listFiles(currentFolder.id)
      .then((result) => {
        if (active) setItems(result);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || '无法读取此文件夹。');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [currentFolder.id, refreshKey, refreshVersion]);

  const visibleItems = useMemo(() => items.filter((item) => (
    itemName(item).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
  )), [items, query]);
  const folderApps = useMemo(() => apps.filter((app) => (
    String(appFolders[app.key]) === String(currentFolder.id)
    && app.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
  )), [appFolders, apps, currentFolder.id, query]);
  const entries = useMemo(() => [
    ...visibleItems,
    ...folderApps
  ], [folderApps, visibleItems]);

  const refresh = () => setRefreshKey((key) => key + 1);
  const openItem = (item) => {
    if (item.kind === 'app') {
      onOpenApp?.(item.key);
    } else if (itemKind(item) === 'folder') {
      setPath((current) => [...current, item]);
      setQuery('');
    } else {
      onOpenFile?.(item);
    }
  };
  const readDraggedItem = (event) => {
    const raw = event.dataTransfer.getData(DRAG_TYPE);
    if (!raw) return null;
    try { return JSON.parse(raw); } catch { return null; }
  };
  const dropItem = (event, targetFolderId = currentFolder.id) => {
    event.preventDefault();
    event.stopPropagation();
    const item = readDraggedItem(event);
    if (item?.kind === 'folder' && (
      String(item.id) === String(targetFolderId)
      || path.some((entry) => String(entry.id) === String(item.id))
    )) return;
    if (item) {
      Promise.resolve(onMoveItem?.(item, targetFolderId))
        .catch((requestError) => setError(requestError.message || '移动项目失败。'));
    }
  };
  const cutItem = (item) => {
    sharedClipboardItem = {
      type: item.kind === 'app' ? 'app' : 'file',
      kind: item.kind,
      key: item.key,
      id: item.id
    };
    window.dispatchEvent(new Event(CLIPBOARD_EVENT));
    setMenu(null);
  };
  const pasteItem = async () => {
    if (!clipboardItem) return;
    try {
      await onMoveItem?.(clipboardItem, currentFolder.id);
      sharedClipboardItem = null;
      window.dispatchEvent(new Event(CLIPBOARD_EVENT));
      setMenu(null);
      refresh();
    } catch (requestError) {
      setError(requestError.message || '粘贴失败。');
    }
  };

  const createItem = async (kind) => {
    try {
      await onCreateItem?.(kind, currentFolder.id);
      refresh();
      setError('');
    } catch (requestError) {
      setError(requestError.message || '创建失败。');
    }
  };

  const saveRename = async (item) => {
    const name = editName.trim();
    setEditingId(null);
    if (!name || name === item.name) return;
    try {
      const updated = await onRenameItem?.(item, name);
      if (updated) {
        setItems((current) => current.map((entry) => (
          String(entry.id) === String(item.id) ? { ...entry, ...updated } : entry
        )));
        setPath((current) => current.map((entry) => (
          String(entry.id) === String(item.id) ? { ...entry, ...updated } : entry
        )));
      }
    } catch (requestError) {
      setError(requestError.message || '重命名失败。');
    }
  };

  const runDelete = async (item) => {
    setMenu(null);
    if (itemKind(item) === 'folder') {
      setDeleteFolder(item);
      return;
    }
    try {
      await onDeleteFile?.(item);
      refresh();
    } catch (requestError) {
      setError(requestError.message || '删除失败。');
    }
  };

  const confirmDeleteFolder = async (deleteContents) => {
    const target = deleteFolder;
    if (!target) return;
    setDeleteFolder(null);
    try {
      await onDeleteFolder?.(target, deleteContents);
      setPath((current) => current.filter((entry) => String(entry.id) !== String(target.id)));
      refresh();
    } catch (requestError) {
      setError(requestError.message || '删除文件夹失败。');
    }
  };

  return (
    <div
      className="file-explorer"
      data-folder-id={currentFolder.id}
      data-folder-path={JSON.stringify(path.map((entry) => entry.id))}
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes(DRAG_TYPE)) event.preventDefault();
      }}
      onDrop={(event) => dropItem(event)}
    >
      <header className="file-explorer-toolbar">
        <div className="file-explorer-navigation">
          <button type="button" aria-label="返回" disabled={path.length <= 1} onClick={() => setPath((current) => current.slice(0, -1))}>
            <ArrowLeft size={16} />
          </button>
          <button type="button" aria-label="上一级" disabled={path.length <= 1} onClick={() => setPath((current) => current.slice(0, -1))}>
            <ArrowUp size={16} />
          </button>
          <button type="button" aria-label="主目录" onClick={() => setPath([folder])}>
            <Home size={16} />
          </button>
        </div>
        <nav className="file-explorer-breadcrumbs" aria-label="文件夹路径">
          {path.map((entry, index) => (
            <React.Fragment key={`${entry.id}-${index}`}>
              {index > 0 && <span aria-hidden="true">›</span>}
              <button type="button" onClick={() => setPath((current) => current.slice(0, index + 1))}>
                {entry.name}
              </button>
            </React.Fragment>
          ))}
        </nav>
        <label className="file-explorer-search">
          <Search size={15} />
          <input aria-label="搜索此文件夹" placeholder="搜索此文件夹" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
      </header>

      <div className="file-explorer-actions">
        <button type="button" onClick={() => createItem('file')}><Plus size={15} />新建文本文档</button>
        <button type="button" onClick={() => createItem('folder')}><FolderPlus size={15} />新建文件夹</button>
        <button type="button" className="file-explorer-refresh" aria-label="刷新" title="刷新" onClick={refresh}><RefreshCw size={15} /></button>
      </div>

      <main
        className="file-explorer-content"
        onContextMenu={(event) => {
          event.preventDefault();
          setMenu({ x: event.clientX, y: event.clientY, item: null });
        }}
      >
        <div className="file-explorer-column-heading">名称</div>
        {loading && <div className="file-explorer-message">正在加载…</div>}
        {!loading && error && <div className="file-explorer-message error" role="alert">{error}</div>}
        {!loading && !error && !entries.length && (
          <div className="file-explorer-message">{query ? '没有匹配的项目。' : '此文件夹为空。'}</div>
        )}
        {!loading && !error && entries.map((item) => {
          const isFolder = itemKind(item) === 'folder';
          const Icon = item.kind === 'app' ? item.icon : isFolder ? Folder : FileText;
          return (
            <div
              className={`file-explorer-row${clipboardItem?.id === item.id && clipboardItem?.key === item.key ? ' cut' : ''}`}
              key={item.kind === 'app' ? `app-${item.key}` : item.id}
              draggable
              onDragStart={(event) => {
                event.dataTransfer.effectAllowed = 'move';
                event.dataTransfer.setData(DRAG_TYPE, JSON.stringify({
                  type: item.kind === 'app' ? 'app' : 'file',
                  kind: item.kind,
                  key: item.key,
                  id: item.id
                }));
              }}
              onDragOver={(event) => {
                if (isFolder && event.dataTransfer.types.includes(DRAG_TYPE)) event.preventDefault();
              }}
              onDrop={(event) => {
                if (isFolder) dropItem(event, item.id);
              }}
              onDoubleClick={() => openItem(item)}
              onContextMenu={(event) => {
                event.preventDefault();
                event.stopPropagation();
                setMenu({ x: event.clientX, y: event.clientY, item });
              }}
            >
              <Icon size={19} className={item.kind === 'app' ? 'application' : isFolder ? 'folder' : 'file'} />
              {editingId === item.id ? (
                <input
                  autoFocus
                  aria-label="文件名"
                  value={editName}
                  onChange={(event) => setEditName(event.target.value)}
                  onBlur={() => saveRename(item)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') saveRename(item);
                    if (event.key === 'Escape') setEditingId(null);
                  }}
                />
              ) : (
                <button type="button" className="file-explorer-item-name" onClick={() => openItem(item)}>{itemName(item)}</button>
              )}
              <span>{item.kind === 'app' ? (appFolders[item.key] ? '应用' : '可添加应用') : isFolder ? '文件夹' : '文本文档'}</span>
              <button
                type="button"
                className="file-explorer-more"
                aria-label={`${itemName(item)} 更多选项`}
                onClick={(event) => {
                  const rect = event.currentTarget.getBoundingClientRect();
                  setMenu({ x: rect.right, y: rect.bottom, item });
                }}
              >⋯</button>
            </div>
          );
        })}
      </main>

      <footer className="file-explorer-status">{entries.length} 个项目</footer>

      {menu && (
        <>
          <button type="button" className="file-explorer-menu-backdrop" aria-label="关闭菜单" onClick={() => setMenu(null)} />
          <div className="file-explorer-context-menu" style={{ left: menu.x, top: menu.y }}>
            {menu.item && (
              <>
                <button type="button" onClick={() => { openItem(menu.item); setMenu(null); }}>{menu.item.kind === 'app' ? '打开应用' : itemKind(menu.item) === 'folder' ? '打开' : '编辑'}</button>
                <button type="button" onClick={() => cutItem(menu.item)}>剪切</button>
                {menu.item.kind === 'app' ? (
                  <button type="button" onClick={() => { onMoveItem?.({ type: 'app', key: menu.item.key }, null); setMenu(null); }}>移出文件夹</button>
                ) : (
                  <>
                    <button type="button" onClick={() => { setEditingId(menu.item.id); setEditName(menu.item.name); setMenu(null); }}>重命名</button>
                    <button type="button" className="danger" onClick={() => runDelete(menu.item)}>删除</button>
                  </>
                )}
              </>
            )}
            <button type="button" disabled={!clipboardItem} onClick={pasteItem}>粘贴</button>
            <button type="button" onClick={() => { refresh(); setMenu(null); }}>刷新</button>
          </div>
        </>
      )}

      {deleteFolder && (
        <div className="file-explorer-dialog-backdrop" role="presentation">
          <section className="file-explorer-delete-dialog" role="alertdialog" aria-modal="true" aria-labelledby="file-explorer-delete-title">
            <h2 id="file-explorer-delete-title">删除文件夹</h2>
            <p>是否一并删除文件夹内文件？</p>
            <strong>{deleteFolder.name}</strong>
            <div className="file-explorer-dialog-actions">
              <button type="button" onClick={() => setDeleteFolder(null)}>取消</button>
              <button type="button" onClick={() => confirmDeleteFolder(false)}>保留内容并移出</button>
              <button type="button" className="danger" onClick={() => confirmDeleteFolder(true)}>一并删除</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
