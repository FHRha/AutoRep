import { useState } from 'react';
import { MessageSquareText, Plus, Sparkles, Trash2 } from 'lucide-react';
import type { ExtensionSettings } from '../../core/types';
import { art42 } from '../assets/bossAssets';

interface TemplatesTabProps {
  settings: ExtensionSettings;
  onChange: (next: ExtensionSettings) => void;
}

export function TemplatesTab({ settings, onChange }: TemplatesTabProps) {
  const [draft, setDraft] = useState('');

  const addTemplate = (value = draft) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    onChange({
      ...settings,
      templates: {
        ...settings.templates,
        items: [...settings.templates.items, trimmed],
      },
    });
    if (value === draft) {
      setDraft('');
    }
  };

  const removeTemplate = (idx: number) => {
    onChange({
      ...settings,
      templates: {
        ...settings.templates,
        items: settings.templates.items.filter((_, i) => i !== idx),
      },
    });
  };

  return (
    <div className="card anim-enter">
      <div className="card-header">
        <span className="card-title">
          <MessageSquareText size={14} color="#1db954" />
          Шаблоны
        </span>
        <button
          type="button"
          className="btn btn--secondary secret-toggle-btn"
          title="Добавить шаблон с артом 42"
          onClick={() => addTemplate(art42)}
        >
          <Sparkles size={12} />
          + Арт 42
        </button>
      </div>

      <label className="checkbox-row">
        <input
          type="checkbox"
          checked={settings.templates.invisibleUniqueness}
          onChange={(e) =>
            onChange({
              ...settings,
              templates: {
                ...settings.templates,
                invisibleUniqueness: e.target.checked,
              },
            })
          }
        />
        Антиспам-уникализация текста
      </label>

      <div className="row-actions" style={{ alignItems: 'center' }}>
        <textarea
          className="input template-textarea"
          rows={2}
          placeholder="Спасибо за донат, {username}! +rep"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              addTemplate();
            }
          }}
        />
        <button
          type="button"
          className="btn btn--primary"
          aria-label="Добавить шаблон"
          title="Добавить (Ctrl+Enter)"
          onClick={() => addTemplate()}
        >
          <Plus size={14} />
        </button>
      </div>

      <div className="queue-list">
        {settings.templates.items.map((tpl, idx) => {
          const isMultiline = tpl.includes('\n');
          return (
            <div key={`${idx}-${tpl.slice(0, 12)}`} className="queue-item">
              <div className="queue-item-top" style={{ alignItems: 'flex-start' }}>
                <span className={isMultiline ? 'template-text--multiline' : undefined}>{tpl}</span>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Удалить шаблон"
                  onClick={() => removeTemplate(idx)}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
