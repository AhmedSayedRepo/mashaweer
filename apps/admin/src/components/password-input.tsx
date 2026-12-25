'use client';

import { Eye, EyeOff } from 'lucide-react';
import { useState, type ComponentProps } from 'react';

/** A password box with an eye that shows what was typed. */
export function PasswordInput(props: Omit<ComponentProps<'input'>, 'type'>) {
  const [shown, setShown] = useState(false);
  const Icon = shown ? EyeOff : Eye;
  return (
    <span className="password-field">
      <input {...props} type={shown ? 'text' : 'password'} dir="ltr" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
      <button type="button" className="password-eye" aria-label={shown ? 'اخفي كلمة السر' : 'اظهر كلمة السر'} aria-pressed={shown} onClick={() => setShown(!shown)}>
        <Icon size={20} aria-hidden="true" />
      </button>
    </span>
  );
}
