import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

export interface Option {
  value: string;
  label: string;
}

const LIMIT = 50;

/** Список із пошуком за підписом. Значення змінюється лише вибором зі списку. */
export default function Combobox({ label, options, value, fallback = '', onChange, required, placeholder }: {
  label: string;
  options: Option[];
  value: string;
  /** підпис для збереженого значення, якого вже немає у списку */
  fallback?: string;
  onChange: (value: string) => void;
  required?: boolean;
  placeholder?: string;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  /** null: користувач не шукає, у полі показано вибране */
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const list = useRef<HTMLUListElement>(null);

  const selected = value ? (options.find((o) => o.value === value)?.label ?? fallback) : '';
  const words = (query ?? '').toLocaleLowerCase('uk').split(/\s+/).filter(Boolean);
  const found = options.filter((o) => {
    const text = o.label.toLocaleLowerCase('uk');
    return words.every((w) => text.includes(w));
  });
  const shown = found.slice(0, LIMIT);

  useEffect(() => {
    list.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  function close() {
    if (query === '') onChange('');
    setQuery(null);
    setOpen(false);
  }

  function choose(option: Option) {
    onChange(option.value);
    setQuery(null);
    setOpen(false);
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) return setOpen(true);
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((a) => Math.min(Math.max(a + step, 0), shown.length - 1));
    } else if (e.key === 'Enter' && open) {
      e.preventDefault();
      if (shown[active]) choose(shown[active]);
    } else if (e.key === 'Escape' && open) {
      // не закривати разом зі списком усю форму
      e.preventDefault();
      setQuery(null);
      setOpen(false);
    }
  }

  return (
    <div className="combo">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open && shown[active] ? `${id}-${active}` : undefined}
        aria-autocomplete="list"
        autoComplete="off"
        required={required}
        placeholder={placeholder}
        value={query ?? selected}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={(e) => e.target.select()}
        onClick={() => setOpen(true)}
        onBlur={close}
        onKeyDown={onKeyDown}
      />
      {open && (
        <ul id={`${id}-list`} role="listbox" ref={list}>
          {shown.map((o, i) => (
            <li key={o.value} id={`${id}-${i}`} role="option" aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(o)}>
              {o.label}
            </li>
          ))}
          {!shown.length && <li className="combo-note">Нікого не знайдено</li>}
          {found.length > LIMIT && (
            <li className="combo-note">Показано {LIMIT} з {found.length}. Уточніть пошук.</li>
          )}
        </ul>
      )}
    </div>
  );
}
