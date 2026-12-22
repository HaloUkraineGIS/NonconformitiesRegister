import { useState, type FormEvent } from 'react';
import type { Api } from './api';
import Combobox from './Combobox';
import Modal from './Modal';
import { AUTHORITIES, RESULTS, SEVERITIES, todayIso, type Entry, type Row, type Staff } from './types';

const BLANK: Entry = {
  nonconformity_code: '',
  detected_by_organisation: '',
  nonconformity_protocol_ref: '',
  detection_date: '',
  nonconformity_severity: '',
  nonconformity_description: '',
  root_cause_analysis: '',
  corrective_action: '',
  corrective_action_date: '',
  corrective_action_responsible: '',
  corrective_action_resp_nm: '',
  effectiveness_assessment_date: '',
  effectiveness_assessed_by: '',
  effectiveness_assessed_nm: '',
  corrective_action_result: '',
};

/** Аналіз і коригувальну дію можна заповнити пізніше, редагуючи запис. */
const OPTIONAL: (keyof Entry)[] = [
  'root_cause_analysis', 'corrective_action', 'corrective_action_date',
  'corrective_action_responsible', 'corrective_action_resp_nm',
];

/** RN-ддммрррр-N, як у формі Survey123 */
function makeCode(date: string, used: Set<string>) {
  const stamp = date.split('-').reverse().join('');
  let code: string;
  do code = `RN-${stamp}-${1 + Math.floor(Math.random() * 999)}`;
  while (used.has(code));
  return code;
}

export default function RecordForm({ api, row, staff, staffError, usedCodes, onClose, onSaved }: {
  api: Api;
  /** запис, який редагують; без нього створюється новий */
  row?: Row;
  staff: Staff[];
  staffError: string;
  usedCodes: Set<string>;
  onClose: () => void;
  onSaved: (code: string) => void;
}) {
  const [initial] = useState<Entry>(() => {
    if (!row) return BLANK;
    const { id: _id, ...values } = row;
    return values;
  });
  const [entry, setEntry] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const bind = (key: keyof Entry) => ({
    name: key,
    required: !OPTIONAL.includes(key),
    value: entry[key],
    onChange: (e: { target: { value: string } }) => setEntry((v) => ({ ...v, [key]: e.target.value })),
  });

  function person(
    label: string,
    codeKey: 'corrective_action_responsible' | 'effectiveness_assessed_by',
    nameKey: 'corrective_action_resp_nm' | 'effectiveness_assessed_nm',
  ) {
    return (
      <Combobox
        label={label}
        required={!OPTIONAL.includes(codeKey)}
        placeholder="Почніть вводити прізвище"
        options={staff.map((s) => ({ value: s.code, label: s.label }))}
        value={entry[codeKey]}
        fallback={initial[nameKey]}
        onChange={(code) => {
          const found = staff.find((s) => s.code === code);
          setEntry((v) => ({ ...v, [codeKey]: found?.code ?? '', [nameKey]: found?.name ?? '' }));
        }}
      />
    );
  }

  function close() {
    const dirty = JSON.stringify(entry) !== JSON.stringify(initial);
    if (!dirty || window.confirm('Закрити форму? Введені дані буде втрачено.')) onClose();
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    const code = initial.nonconformity_code || makeCode(entry.detection_date, usedCodes);
    const trimmed = Object.fromEntries(
      Object.entries(entry).map(([k, v]) => [k, v.trim()]),
    ) as unknown as Entry;
    const blank = Object.entries(trimmed).some(
      ([k, v]) => k !== 'nonconformity_code' && !OPTIONAL.includes(k as keyof Entry) && !v,
    );
    try {
      if (blank) throw new Error('Заповніть обов’язкові поля: пробіли не вважаються текстом.');
      const values = { ...trimmed, nonconformity_code: code };
      await (row ? api.update(row, values) : api.create(values));
      onSaved(code);
    } catch (err) {
      setError(`Запис не збережено. ${(err as Error).message}`);
      setSaving(false);
    }
  }

  return (
    <Modal title={row ? `Редагування ${initial.nonconformity_code}` : 'Новий запис'} onClose={close}>
      <form onSubmit={submit}>
        {staffError && <p className="alert">Список працівників з порталу недоступний, показано осіб із наявних записів. {staffError}</p>}

        <fieldset>
          <legend>Виявлення</legend>
          <label className="wide">
            Орган, що виявив невідповідність
            <select {...bind('detected_by_organisation')}>
              <option value="">Оберіть орган</option>
              {AUTHORITIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              {initial.detected_by_organisation && !AUTHORITIES.some(([v]) => v === initial.detected_by_organisation) && (
                <option>{initial.detected_by_organisation}</option>
              )}
            </select>
          </label>
          <label className="wide">
            Реквізити протоколу невідповідності
            <input {...bind('nonconformity_protocol_ref')} maxLength={255} />
          </label>
          <label>
            Дата виявлення
            <input type="date" max={[todayIso(), initial.detection_date].sort()[1]} {...bind('detection_date')} />
          </label>
          <div className="choice wide" role="radiogroup" aria-label="Важливість невідповідності">
            <span>Важливість невідповідності</span>
            {SEVERITIES.map((s) => (
              <label key={s}>
                <input type="radio" name="severity" required value={s}
                  checked={entry.nonconformity_severity === s}
                  onChange={() => setEntry((v) => ({ ...v, nonconformity_severity: s }))} />
                {s}
              </label>
            ))}
          </div>
          <label className="wide">
            Зміст невідповідності
            <textarea rows={4} maxLength={2000} {...bind('nonconformity_description')} />
          </label>
        </fieldset>

        <fieldset>
          <legend>Аналіз і коригувальна дія</legend>
          <p className="hint wide">Необов’язково: можна заповнити пізніше.</p>
          <label className="wide">
            Аналіз причин виникнення
            <textarea rows={4} maxLength={2000} {...bind('root_cause_analysis')} />
          </label>
          <label className="wide">
            Коригувальна дія
            <textarea rows={4} maxLength={2000} {...bind('corrective_action')} />
          </label>
          <label>
            Дата впровадження
            <input type="date" {...bind('corrective_action_date')} />
          </label>
          {person('Відповідальна особа', 'corrective_action_responsible', 'corrective_action_resp_nm')}
        </fieldset>

        <fieldset>
          <legend>Оцінка ефективності</legend>
          <label>
            Дата оцінки
            <input type="date" {...bind('effectiveness_assessment_date')} />
          </label>
          {person('Хто оцінив ефективність', 'effectiveness_assessed_by', 'effectiveness_assessed_nm')}
          <div className="choice wide" role="radiogroup" aria-label="Результат">
            <span>Результат впровадження</span>
            {RESULTS.map((s) => (
              <label key={s}>
                <input type="radio" name="result" required value={s}
                  checked={entry.corrective_action_result === s}
                  onChange={() => setEntry((v) => ({ ...v, corrective_action_result: s }))} />
                {s}
              </label>
            ))}
          </div>
        </fieldset>

        {error && <p className="alert" role="alert">{error}</p>}
        <div className="form-foot">
          <button className="btn btn-primary" disabled={saving}>
            {saving ? 'Зберігається…' : row ? 'Зберегти зміни' : 'Зберегти запис'}
          </button>
          <button type="button" className="btn" onClick={close}>Скасувати</button>
        </div>
      </form>
    </Modal>
  );
}
