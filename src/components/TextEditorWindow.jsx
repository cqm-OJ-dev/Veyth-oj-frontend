import React, { useState, useEffect } from 'react';
import { Save } from 'lucide-react';
import './TextEditorWindow.css';

/**
 * 简易文本编辑器窗口：用于打开桌面上的虚拟文本文件。
 * 保存通过 onSave(name, content) 回调交给 Desktop 调后端持久化。
 */
export default function TextEditorWindow({ fileId, initialName = '', initialContent = '', onSave }) {
  const [name, setName] = useState(initialName);
  const [content, setContent] = useState(initialContent);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        handleSave();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const handleSave = async () => {
    if (!onSave) return;
    setSaving(true);
    setMessage('');
    try {
      await onSave(name, content);
      setMessage('已保存');
    } catch (e) {
      setMessage('保存失败：' + (e?.message || '未知错误'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="text-editor">
      <div className="text-editor-bar">
        <input
          className="text-editor-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-label="文件名"
        />
        <button type="button" onClick={handleSave} disabled={saving}>
          <Save size={15} /> {saving ? '保存中…' : '保存'}
        </button>
        {message && <span className="text-editor-msg">{message}</span>}
      </div>
      <textarea
        className="text-editor-area"
        value={content}
        onChange={(e) => setContent(e.target.value)}
        spellCheck={false}
        placeholder="在这里输入内容…（Ctrl/⌘ + S 保存）"
      />
    </div>
  );
}
