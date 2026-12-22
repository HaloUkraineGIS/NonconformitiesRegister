import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Api } from './api';
import Combobox from './Combobox';
import { exportToExcel } from './export';
import Modal from './Modal';
import RecordForm from './RecordForm';
import {
  AUTHORITIES, RESULTS, SEVERITIES, authorityLabel, formatDate, todayIso,
  type Row, type Staff,
} from './types';

const EMPTY = { text: '', severity: '', result: '', authority: '', person: '', from: '', to: '' };
type Filters = typeof EMPTY;

const PAGE_SIZES = [25, 50, 100];

const COLUMNS: { key: keyof Row; title: string }[] = [
  { key: 'detection_date', title: 'Виявлено' },
  { key: 'nonconformity_code', title: 'Код' },
  { key: 'nonconformity_severity', title: 'Важливість' },
  { key: 'nonconformity_description', title: 'Зміст невідповідності' },
  { key: 'detected_by_organisation', title: 'Орган, що виявив' },
  { key: 'corrective_action_resp_nm', title: 'Відповідальна особа' },
  { key: 'corrective_action_result', title: 'Результат' },
];

export const severityClass = (v: string) =>
  v === 'критична' ? 'sev-critical' : v === 'значна' ? 'sev-major' : 'sev-minor';

function matches(r: Row, f: Filters) {
  if (f.severity && r.nonconformity_severity !== f.severity) return false;
  if (f.result && r.corrective_action_result !== f.result) return false;
  if (f.authority && r.detected_by_organisation !== f.authority) return false;
  if (f.person && r.corrective_action_responsible !== f.person) return false;
  if (f.from && r.detection_date < f.from) return false;
  if (f.to && r.detection_date > f.to) return false;
  if (!f.text) return true;
  const haystack = [
    r.nonconformity_code, r.nonconformity_protocol_ref, r.nonconformity_description,
    r.root_cause_analysis, r.corrective_action,
  ].join(' ').toLocaleLowerCase('uk');
  return haystack.includes(f.text.toLocaleLowerCase('uk').trim());
}

export default function Register({ api }: { api: Api }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [staffError, setStaffError] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [sort, setSort] = useState<{ key: keyof Row; dir: 1 | -1 }>({ key: 'detection_date', dir: -1 });
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0]);
  const tableRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<Row | null>(null);
  /** null: форма закрита; 'new': новий запис; Row: редагування */
  const [form, setForm] = useState<Row | 'new' | null>(null);
  const [exporting, setExporting] = useState(false);

  const reload = useCallback(async () => {
    setError('');
    try {
      setRows(await api.list());
    } catch (e) {
      setError(`Не вдалося прочитати записи. ${(e as Error).message}`);
    }
  }, [api]);

  useEffect(() => {
    void reload();
    api.staff().then(setStaff, (e: Error) => setStaffError(e.message));
  }, [api, reload]);

  const set = (patch: Partial<Filters>) => {
    setFilters((f) => ({ ...f, ...patch }));
    setPage(0);
  };

  const all = rows ?? [];
  const shown = useMemo(
    () =>
      (rows ?? [])
        .filter((r) => matches(r, filters))
        .sort((a, b) => sort.dir * (String(a[sort.key]).localeCompare(String(b[sort.key]), 'uk') || a.id - b.id)),
    [rows, filters, sort],
  );
  const filtered = Object.values(filters).some(Boolean);
  // список осіб: з файлу на порталі, а якщо він недоступний — з наявних записів
  const staffOptions = staff.length
    ? staff
    : [
        ...new Map(
          all.flatMap((r) => [
            [r.corrective_action_responsible, r.corrective_action_resp_nm],
            [r.effectiveness_assessed_by, r.effectiveness_assessed_nm],
          ]).filter(([code, name]) => code && name) as [string, string][],
        ),
      ].map(([code, name]) => ({ code, name, label: name }));

  // у фільтрі лише ті, хто є в записах, з підписом із файлу працівників
  const labels = new Map(staff.map((s) => [s.code, s.label]));
  const people = [
    ...new Map(
      all
        .filter((r) => r.corrective_action_responsible)
        .map((r) => [r.corrective_action_responsible, r.corrective_action_resp_nm]),
    ),
  ]
    .map(([value, name]) => ({ value, label: labels.get(value) ?? name ?? value }))
    .sort((a, b) => a.label.localeCompare(b.label, 'uk'));

  const pages = Math.max(1, Math.ceil(shown.length / pageSize));
  const current = Math.min(page, pages - 1);
  const visible = shown.slice(current * pageSize, (current + 1) * pageSize);
  useEffect(() => {
    tableRef.current?.scrollTo(0, 0);
  }, [current, pageSize, sort, filters]);

  async function download(list: Row[]) {
    setExporting(true);
    setError('');
    try {
      await exportToExcel(list, `Реєстр невідповідностей ${formatDate(todayIso())}.xlsx`);
    } catch (e) {
      setError(`Експорт не вдався. ${(e as Error).message}`);
    } finally {
      setExporting(false);
    }
  }

  const count = (pick: (r: Row) => boolean) => all.filter(pick).length;

  return (
    <main className="page register">
      <div className="heading">
        <h1>Книга реєстрації</h1>
        <div className="actions">
          {filtered && (
            <button className="btn" disabled={exporting || !all.length} onClick={() => download(all)}>
              Експортувати всі ({all.length})
            </button>
          )}
          <button className="btn" disabled={exporting || !shown.length} onClick={() => download(shown)}>
            {exporting ? 'Готується файл…' : `Експортувати в Excel (${shown.length})`}
          </button>
          <button className="btn btn-primary" disabled={!rows} onClick={() => setForm('new')}>
            Новий запис
          </button>
        </div>
      </div>

      <div className="tallies" role="group" aria-label="Швидкі фільтри">
        {SEVERITIES.map((s) => (
          <button
            key={s}
            className={`tally ${severityClass(s)}`}
            aria-pressed={filters.severity === s}
            onClick={() => set({ severity: filters.severity === s ? '' : s })}
          >
            <b>{count((r) => r.nonconformity_severity === s)}</b>
            <span>{s}</span>
          </button>
        ))}
        <button
          className="tally tally-open"
          aria-pressed={filters.result === 'не усунено'}
          onClick={() => set({ result: filters.result === 'не усунено' ? '' : 'не усунено' })}
        >
          <b>{count((r) => r.corrective_action_result === 'не усунено')}</b>
          <span>не усунено</span>
        </button>
      </div>

      <div className="filters">
        <label className="filter-search">
          Пошук
          <input type="search" value={filters.text} onChange={(e) => set({ text: e.target.value })}
            placeholder="Код, протокол, зміст, дія" />
        </label>
        <label>
          Виявлено з
          <input type="date" value={filters.from} onChange={(e) => set({ from: e.target.value })} />
        </label>
        <label>
          по
          <input type="date" value={filters.to} onChange={(e) => set({ to: e.target.value })} />
        </label>
        <label>
          Орган
          <select value={filters.authority} onChange={(e) => set({ authority: e.target.value })}>
            <option value="">Усі</option>
            {AUTHORITIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <Combobox label="Відповідальна особа" placeholder="Усі" options={people}
          value={filters.person} onChange={(person) => set({ person })} />
        <label>
          Результат
          <select value={filters.result} onChange={(e) => set({ result: e.target.value })}>
            <option value="">Усі</option>
            {RESULTS.map((v) => <option key={v}>{v}</option>)}
          </select>
        </label>
        {filtered && <button className="btn btn-quiet" onClick={() => set(EMPTY)}>Скинути фільтри</button>}
      </div>

      {notice && <p className="notice" role="status">{notice}</p>}
      {error && (
        <p className="alert" role="alert">
          {error} <button className="btn" onClick={reload}>Спробувати ще раз</button>
        </p>
      )}

      {!rows ? (
        !error && <p className="empty" role="status">Завантаження записів…</p>
      ) : !shown.length ? (
        <p className="empty">
          {filtered ? 'За цими фільтрами записів немає. Змініть або скиньте фільтри.' : 'У реєстрі ще немає записів.'}
        </p>
      ) : (
        <>
        <div className="table-wrap" ref={tableRef}>
          <table>
            <thead>
              <tr>
                {COLUMNS.map((c) => (
                  <th key={c.key} className={`col-${c.key}`}
                    aria-sort={sort.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}>
                    <button onClick={() => { setSort({ key: c.key, dir: sort.key === c.key && sort.dir === 1 ? -1 : 1 }); setPage(0); }}>
                      {c.title}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.id} className={severityClass(r.nonconformity_severity)} onClick={() => setOpen(r)}>
                  <td data-title="Виявлено">{formatDate(r.detection_date)}</td>
                  <td data-title="Код">
                    <button className="link" onClick={(e) => { e.stopPropagation(); setOpen(r); }}>
                      {r.nonconformity_code || `№ ${r.id}`}
                    </button>
                  </td>
                  <td data-title="Важливість"><span className="severity">{r.nonconformity_severity}</span></td>
                  <td data-title="Зміст"><span className="clamp">{r.nonconformity_description}</span></td>
                  <td data-title="Орган">{authorityLabel(r.detected_by_organisation)}</td>
                  <td data-title="Відповідальна">{r.corrective_action_resp_nm}</td>
                  <td data-title="Результат">
                    <span className={r.corrective_action_result === 'усунено' ? 'result done' : 'result pending'}>
                      {r.corrective_action_result}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <nav className="pager" aria-label="Сторінки таблиці">
          <span>
            {current * pageSize + 1}–{current * pageSize + visible.length} з {shown.length}
          </span>
          <label>
            Рядків на сторінці
            <select value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(0); }}>
              {PAGE_SIZES.map((n) => <option key={n}>{n}</option>)}
            </select>
          </label>
          <div className="pager-buttons">
            <button className="btn" disabled={current === 0} onClick={() => setPage(0)}>Перша</button>
            <button className="btn" disabled={current === 0} onClick={() => setPage(current - 1)}>Назад</button>
            <span>Сторінка {current + 1} з {pages}</span>
            <button className="btn" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Далі</button>
            <button className="btn" disabled={current >= pages - 1} onClick={() => setPage(pages - 1)}>Остання</button>
          </div>
        </nav>
        </>
      )}

      {open && (
        <Modal title={open.nonconformity_code || `Запис № ${open.id}`} onClose={() => setOpen(null)}>
          <div className="details-actions">
            <button className="btn btn-primary" onClick={() => { setForm(open); setOpen(null); }}>
              Редагувати
            </button>
          </div>
          <Details row={open} />
        </Modal>
      )}
      {form && (
        <RecordForm
          api={api}
          row={form === 'new' ? undefined : form}
          staff={staffOptions}
          staffError={staff.length ? '' : staffError}
          usedCodes={new Set(all.map((r) => r.nonconformity_code))}
          onClose={() => setForm(null)}
          onSaved={(code) => {
            setNotice(form === 'new' ? `Запис ${code} збережено.` : `Зміни в записі ${code} збережено.`);
            if (form === 'new') setFilters(EMPTY);
            setForm(null);
            void reload();
          }}
        />
      )}
    </main>
  );
}

function Details({ row }: { row: Row }) {
  const groups: [string, [string, string][]][] = [
    ['Виявлення', [
      ['Орган, що виявив невідповідність', authorityLabel(row.detected_by_organisation)],
      ['Реквізити протоколу', row.nonconformity_protocol_ref],
      ['Дата виявлення', formatDate(row.detection_date)],
      ['Важливість', row.nonconformity_severity],
      ['Зміст невідповідності', row.nonconformity_description],
    ]],
    ['Аналіз і коригувальна дія', [
      ['Аналіз причин виникнення', row.root_cause_analysis],
      ['Коригувальна дія', row.corrective_action],
      ['Дата впровадження', formatDate(row.corrective_action_date)],
      ['Відповідальна особа', row.corrective_action_resp_nm],
    ]],
    ['Оцінка ефективності', [
      ['Дата оцінки', formatDate(row.effectiveness_assessment_date)],
      ['Хто оцінив', row.effectiveness_assessed_nm],
      ['Результат', row.corrective_action_result],
    ]],
  ];
  return (
    <div className="details">
      {groups.map(([title, items]) => (
        <section key={title}>
          <h3>{title}</h3>
          <dl>
            {items.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v || 'Не вказано'}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
