import React, { useRef, useState, useEffect } from 'react';
import './Window.css';
import Icon from './Icon';
import { useLanguage } from '../context/languageContext';
import { LayoutGrid } from 'lucide-react';

function snapRect(layout, width, height) {
  const halfWidth = Math.floor(width / 2);
  const halfHeight = Math.floor(height / 2);
  const thirdWidth = Math.floor(width / 3);
  const rects = {
    'half-left': { x: 0, y: 0, w: halfWidth, h: height },
    'half-right': { x: halfWidth, y: 0, w: width - halfWidth, h: height },
    'quarter-top-left': { x: 0, y: 0, w: halfWidth, h: halfHeight },
    'quarter-top-right': { x: halfWidth, y: 0, w: width - halfWidth, h: halfHeight },
    'quarter-bottom-left': { x: 0, y: halfHeight, w: halfWidth, h: height - halfHeight },
    'quarter-bottom-right': { x: halfWidth, y: halfHeight, w: width - halfWidth, h: height - halfHeight },
    'third-left': { x: 0, y: 0, w: thirdWidth, h: height },
    'third-center': { x: thirdWidth, y: 0, w: thirdWidth, h: height },
    'third-right': { x: thirdWidth * 2, y: 0, w: width - thirdWidth * 2, h: height },
    full: { x: 0, y: 0, w: width, h: height }
  };
  return rects[layout] || null;
}

const SNAP_LAYOUTS = [
  ['half-left', 'window.snapLeftHalf'],
  ['half-right', 'window.snapRightHalf'],
  ['quarter-top-left', 'window.snapTopLeft'],
  ['quarter-top-right', 'window.snapTopRight'],
  ['quarter-bottom-left', 'window.snapBottomLeft'],
  ['quarter-bottom-right', 'window.snapBottomRight'],
  ['third-left', 'window.snapLeftThird'],
  ['third-center', 'window.snapCenterThird'],
  ['third-right', 'window.snapRightThird'],
  ['full', 'window.snapFull']
];

export default function Window({
  id,
  title,
  zIndex,
  onFocus,
  onClose,
  children,
  minimized = false,
  maximized = false,
  snapLayout = null,
  taskbarHeight = 70,
  onMinimize,
  onMaximize,
  onSnap,
  initialPos = { x: 100, y: 100 },
  initialSize = { w: 800, h: 500 }
}) {
  const { t } = useLanguage();
  const winRef = useRef(null);
  const [pos, setPos] = useState(initialPos);
  const [size, setSize] = useState(initialSize);
  const [dragging, setDragging] = useState(false);
  const [rel, setRel] = useState({ x: 0, y: 0 });
  const [resizing, setResizing] = useState(false);
  const [resizeDir, setResizeDir] = useState(null);
  const [snapMenuOpen, setSnapMenuOpen] = useState(false);
  const [viewport, setViewport] = useState({ w: window.innerWidth, h: window.innerHeight });

  useEffect(() => {
    const updateViewport = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', updateViewport);
    return () => window.removeEventListener('resize', updateViewport);
  }, []);

  useEffect(() => {
    const handleSnap = (event) => {
      const screenW = window.innerWidth;
      const screenH = window.innerHeight;
      const x = event.clientX;
      const y = event.clientY;
      const cornerSize = 36;
      if (y <= 10 && x <= cornerSize) {
        onSnap?.(id, 'quarter-top-left');
      } else if (y <= 10 && x >= screenW - cornerSize) {
        onSnap?.(id, 'quarter-top-right');
      } else if (y >= screenH - 10 && x <= cornerSize) {
        onSnap?.(id, 'quarter-bottom-left');
      } else if (y >= screenH - 10 && x >= screenW - cornerSize) {
        onSnap?.(id, 'quarter-bottom-right');
      } else if (y <= 10) {
        onSnap?.(id, 'full');
      } else if (x <= 10) {
        onSnap?.(id, 'half-left');
      } else if (x >= screenW - 10) {
        onSnap?.(id, 'half-right');
      }
    };

    const onMove = (e) => {
      if (!dragging) return;
      setPos({ x: e.clientX - rel.x, y: e.clientY - rel.y });
    };
    const onUp = (e) => {
      if (dragging) handleSnap(e);
      setDragging(false);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [dragging, rel, onSnap, id]);

  useEffect(() => {
    const onResizeMove = (e) => {
      if (!resizing || !resizeDir || snapLayout) return;
      const rect = winRef.current.getBoundingClientRect();
      let newW = size.w;
      let newH = size.h;
      let newX = pos.x;
      let newY = pos.y;
      if (resizeDir.includes('e')) newW = Math.max(200, e.clientX - rect.left);
      if (resizeDir.includes('s')) newH = Math.max(120, e.clientY - rect.top);
      if (resizeDir.includes('w')) {
        const diff = e.clientX - rect.left;
        newW = Math.max(200, rect.width - diff);
        newX = rect.left + diff;
      }
      if (resizeDir.includes('n')) {
        const diff = e.clientY - rect.top;
        newH = Math.max(120, rect.height - diff);
        newY = rect.top + diff;
      }
      setSize({ w: newW, h: newH });
      setPos({ x: newX, y: newY });
    };
    const onResizeUp = () => {
      setResizing(false);
      setResizeDir(null);
    };
    window.addEventListener('mousemove', onResizeMove);
    window.addEventListener('mouseup', onResizeUp);
    return () => {
      window.removeEventListener('mousemove', onResizeMove);
      window.removeEventListener('mouseup', onResizeUp);
    };
  }, [resizing, resizeDir, pos, size, snapLayout]);

  const onMouseDown = (e) => {
    onFocus(id);
    if ((e.target.classList.contains('win-title') || e.target.closest('.win-title')) && !e.target.closest('.win-controls')) {
      const rect = winRef.current.getBoundingClientRect();
      const offsetX = snapLayout ? Math.min(size.w / 2, rect.width / 2) : e.clientX - rect.left;
      const offsetY = snapLayout ? Math.min(20, rect.height / 2) : e.clientY - rect.top;
      setRel({ x: offsetX, y: offsetY });
      if (snapLayout) {
        setPos({ x: e.clientX - offsetX, y: e.clientY - offsetY });
        onSnap?.(id, null);
      }
      setSnapMenuOpen(false);
      setDragging(true);
    }
  };

  const handleMaximize = () => {
    setSnapMenuOpen(false);
    onMaximize?.(id);
  };

  const handleMinimize = () => {
    if (onMinimize) onMinimize(id);
  };

  if (minimized) return null;

  const snapped = snapRect(snapLayout, viewport.w, Math.max(0, viewport.h - taskbarHeight));
  const style = snapped
    ? { left: snapped.x, top: snapped.y, width: snapped.w, height: snapped.h, zIndex }
    : { left: pos.x, top: pos.y, width: size.w, height: size.h, zIndex };

  return (
    <div
      ref={winRef}
      className={`win-window${maximized || snapLayout === 'full' ? ' maximized' : ''}${snapLayout && snapLayout !== 'full' ? ' snapped' : ''}`}
      onMouseDown={onMouseDown}
      style={style}
    >
      <div className="win-title" onDoubleClick={handleMaximize}>
        <div className="win-title-text">{title}</div>
        <div className="win-controls">
          <button
            type="button"
            className="win-btn"
            title={t('window.minimize')}
            aria-label={t('window.minimize')}
            onClick={(e) => { e.stopPropagation(); handleMinimize(); }}
          >
            <Icon name="minimize" size={14} />
          </button>
          <div className="win-snap-control">
            <button
              type="button"
              className="win-btn"
              title={t('window.snapLayout')}
              aria-label={t('window.snapLayout')}
              aria-expanded={snapMenuOpen}
              onClick={(e) => { e.stopPropagation(); setSnapMenuOpen((open) => !open); }}
            >
              <LayoutGrid size={14} />
            </button>
            {snapMenuOpen && <div className="win-snap-menu" role="menu" aria-label={t('window.snapLayout')}>
              {SNAP_LAYOUTS.map(([layout, label]) => <button
                type="button"
                key={layout}
                role="menuitem"
                onClick={(e) => {
                  e.stopPropagation();
                  onSnap?.(id, layout);
                  setSnapMenuOpen(false);
                }}
              >{t(label)}</button>)}
            </div>}
          </div>
          <button
            type="button"
            className="win-btn"
            title={maximized ? t('window.restore') : t('window.maximize')}
            aria-label={maximized ? t('window.restore') : t('window.maximize')}
            onClick={(e) => { e.stopPropagation(); handleMaximize(); }}
          >
            <Icon name={maximized ? 'restore' : 'maximize'} size={13} />
          </button>
          <button
            type="button"
            className="win-btn close"
            title={t('window.close')}
            aria-label={t('window.close')}
            onClick={(e) => { e.stopPropagation(); onClose(id); }}
          >
            <Icon name="close" size={14} />
          </button>
        </div>
      </div>

      <div className="win-content">{children}</div>
      <div className="win-resize-handle n" onMouseDown={(e) => { e.stopPropagation(); setSnapMenuOpen(false); setResizeDir('n'); setResizing(true); }} />
      <div className="win-resize-handle e" onMouseDown={(e) => { e.stopPropagation(); setSnapMenuOpen(false); setResizeDir('e'); setResizing(true); }} />
      <div className="win-resize-handle s" onMouseDown={(e) => { e.stopPropagation(); setSnapMenuOpen(false); setResizeDir('s'); setResizing(true); }} />
      <div className="win-resize-handle w" onMouseDown={(e) => { e.stopPropagation(); setSnapMenuOpen(false); setResizeDir('w'); setResizing(true); }} />
      <div className="win-resize-handle se" onMouseDown={(e) => { e.stopPropagation(); setSnapMenuOpen(false); setResizeDir('se'); setResizing(true); }} />
      <div className="win-resize-handle ne" onMouseDown={(e) => { e.stopPropagation(); setSnapMenuOpen(false); setResizeDir('ne'); setResizing(true); }} />
      <div className="win-resize-handle sw" onMouseDown={(e) => { e.stopPropagation(); setSnapMenuOpen(false); setResizeDir('sw'); setResizing(true); }} />
      <div className="win-resize-handle nw" onMouseDown={(e) => { e.stopPropagation(); setSnapMenuOpen(false); setResizeDir('nw'); setResizing(true); }} />
    </div>
  );
}
