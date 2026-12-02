import { DAYS } from '../lib/api';

const WORK_WEEK = DAYS.slice(0, 5);

export function DayPicker({ value = [], onChange, onFocus }) {
  const days = value || [];
  const toggle = (d) => onChange(DAYS.filter((x) => (x === d ? !days.includes(d) : days.includes(x))));
  return (
    <div className="days" onFocus={onFocus}>
      {DAYS.map((d) => <button key={d} type="button" className="day" aria-pressed={days.includes(d)} onClick={() => toggle(d)}>{d}</button>)}
      <button type="button" className="link" onClick={() => onChange(days.length === 5 && WORK_WEEK.every((d) => days.includes(d)) ? DAYS : WORK_WEEK)}>
        {days.length === 5 && WORK_WEEK.every((d) => days.includes(d)) ? 'Every day' : 'Mon to Fri'}
      </button>
    </div>
  );
}

/** One input for any kind of blank. */
export default function FieldInput({ field, value, onChange, onFocus, invalid, hideLabel, autoFocus, onEnter }) {
  if (field.type === 'days') {
    return (
      <div className={`field ${invalid ? 'invalid' : ''}`} role="group" aria-label={field.label}>
        {!hideLabel && <span>{field.label}</span>}
        <DayPicker value={value} onChange={onChange} onFocus={onFocus} />
      </div>
    );
  }
  const common = {
    value: value ?? '', onFocus, autoFocus, 'aria-invalid': invalid || undefined,
    onChange: (e) => onChange(e.target.value),
    onKeyDown: (e) => { if (e.key === 'Enter' && onEnter) { e.preventDefault(); onEnter(); } },
  };
  const input = field.type === 'date' ? <input type="date" {...common} />
    : field.type === 'time' ? <input type="time" {...common} />
      : field.type === 'number' || field.type === 'money' ? <input inputMode="decimal" {...common} />
        : <input type="text" maxLength={160} {...common} />;
  const unit = field.type === 'money' ? null : field.unit;
  return (
    <label className={`field ${invalid ? 'invalid' : ''}`}>
      <span className={hideLabel ? 'sr' : ''}>{field.label}{!field.required && !hideLabel && <em> optional</em>}</span>
      <span className="with-unit">{field.type === 'money' && <i>$</i>}{input}{unit && <i>{unit}</i>}</span>
    </label>
  );
}
