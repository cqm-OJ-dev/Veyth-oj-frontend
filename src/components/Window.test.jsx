import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import Window from './Window';
import { LanguageProvider } from '../context/languageContext';

function WindowHarness() {
  const [snapLayout, setSnapLayout] = useState(null);
  return (
    <LanguageProvider>
      <Window
        id={1}
        title="Sample window"
        zIndex={100}
        snapLayout={snapLayout}
        maximized={snapLayout === 'full'}
        onFocus={() => {}}
        onClose={() => {}}
        onSnap={(id, layout) => setSnapLayout(layout)}
      >
        <div>Window content</div>
      </Window>
    </LanguageProvider>
  );
}

describe('Window snap layouts', () => {
  beforeEach(() => {
    window.localStorage.setItem('veyth-language', 'zh');
  });

  afterEach(() => window.localStorage.removeItem('veyth-language'));

  test('applies quarter and three-column layouts from the snap menu', () => {
    render(<WindowHarness />);
    fireEvent.click(screen.getByRole('button', { name: '窗口贴靠布局' }));
    fireEvent.click(screen.getByRole('menuitem', { name: '左上四分之一' }));

    let windowElement = document.querySelector('.win-window');
    expect(windowElement).toHaveClass('snapped');
    expect(windowElement.style.left).toBe('0px');
    expect(windowElement.style.top).toBe('0px');
    expect(windowElement.style.width).toBe(`${Math.floor(window.innerWidth / 2)}px`);
    expect(windowElement.style.height).toBe(`${Math.floor((window.innerHeight - 70) / 2)}px`);

    fireEvent.click(screen.getByRole('button', { name: '窗口贴靠布局' }));
    fireEvent.click(screen.getByRole('menuitem', { name: '中间三分屏' }));
    windowElement = document.querySelector('.win-window');
    const third = Math.floor(window.innerWidth / 3);
    expect(windowElement.style.left).toBe(`${third}px`);
    expect(windowElement.style.width).toBe(`${third}px`);
    expect(windowElement.style.height).toBe(`${window.innerHeight - 70}px`);
  });

  test('fills the viewport edge to edge in full-screen layout', () => {
    render(<WindowHarness />);
    fireEvent.click(screen.getByRole('button', { name: '窗口贴靠布局' }));
    fireEvent.click(screen.getByRole('menuitem', { name: '全屏' }));

    const windowElement = document.querySelector('.win-window');
    expect(windowElement).toHaveClass('maximized');
    expect(windowElement.style.left).toBe('0px');
    expect(windowElement.style.top).toBe('0px');
    expect(windowElement.style.width).toBe(`${window.innerWidth}px`);
    expect(windowElement.style.height).toBe(`${window.innerHeight - 70}px`);
  });
});
