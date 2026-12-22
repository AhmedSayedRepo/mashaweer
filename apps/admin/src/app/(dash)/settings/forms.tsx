'use client';

import { useActionState, useId } from 'react';
import { saveSettings, type ActionState } from '@/app/actions';
import { Feedback } from '@/app/forms';

export type Settings = { radius: number; wide: number; wait: number; code: boolean };

function NumberField({ name, label, unit, value, min, max, step }: { name: string; label: string; unit: string; value: number | string; min: number; max: number; step: number }) {
  const id = useId();
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <div className="input-affix">
        <input id={id} name={name} type="number" inputMode="decimal" min={min} max={max} step={step} defaultValue={value} required />
        <span aria-hidden="true">{unit}</span>
      </div>
    </div>
  );
}

export function SettingsForm({ settings }: { settings: Settings }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveSettings, {});
  const v = state.values;
  return (
    <form action={action} className="record-form" key={JSON.stringify([settings, v])}>
      <NumberField name="radius" label="الدايرة الأولى" unit="كم" value={v?.radius ?? settings.radius / 1000} min={0.5} max={50} step={0.1} />
      <NumberField name="wait" label="لو محدش قبل بعد" unit="دقيقة" value={v?.wait ?? settings.wait / 60} min={0.5} max={60} step={0.5} />
      <NumberField name="wide" label="تكبر لـ" unit="كم" value={v?.wide ?? settings.wide / 1000} min={0.5} max={50} step={0.1} />
      <label className="check-row">
        <input type="checkbox" name="code" defaultChecked={v ? v.code === 'on' : settings.code} />
        <span>
          <strong>كود التسليم</strong>
          <span className="muted">الطيار ميقدرش يسجّل إن الأوردر اتسلّم غير بكود من 4 أرقام مع العميل. العميل بيشوفه في لينك المتابعة، والمحل بيشوفه في الأوردر.</span>
        </span>
      </label>
      <div className="form-submit">
        <button className="btn btn-primary" disabled={pending}>
          {pending ? 'بيحفظ…' : 'احفظ'}
        </button>
        <Feedback state={state} />
      </div>
    </form>
  );
}
