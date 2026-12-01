import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

interface SecretInputProps {
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
  ariaLabel?: string;
}

export function SecretInput({ value, placeholder, onChange, ariaLabel }: SecretInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="secret-wrap">
      <input
        className="input secret-input"
        type={visible ? 'text' : 'password'}
        placeholder={placeholder}
        value={value}
        aria-label={ariaLabel}
        onChange={(e) => onChange(e.target.value)}
      />
      <button
        type="button"
        className="secret-eye"
        aria-label={visible ? 'Скрыть значение' : 'Показать значение'}
        title={visible ? 'Скрыть' : 'Показать'}
        onClick={() => setVisible((v) => !v)}
      >
        {visible ? <EyeOff size={15} /> : <Eye size={15} />}
      </button>
    </div>
  );
}
