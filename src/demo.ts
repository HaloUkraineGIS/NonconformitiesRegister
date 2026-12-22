// Лише для локальної розробки (?demo): вигадані дані без звернень до сервера.
import type { Api } from './api';
import { AUTHORITIES, RESULTS, SEVERITIES, type Row, type Staff } from './types';

const staff: Staff[] = ['Тестовий Працівник А', 'Тестовий Працівник Б', 'Тестовий Працівник В'].map(
  (name, i) => ({ code: `demo${i + 1}`, name, label: name }),
);

const texts = [
  'Відсутні записи щодо щоденної перевірки металошукачів перед початком робіт.',
  'Маркування небезпечної ділянки не відповідає схемі, наведеній у плані виконання завдання.',
  'Термін придатності окремих засобів медичної укладки минув.',
  'Журнал інструктажів заповнений не в повному обсязі.',
];

const rows: Row[] = Array.from({ length: 60 }, (_, i) => {
  const day = String((i % 27) + 1).padStart(2, '0');
  const month = String((i % 12) + 1).padStart(2, '0');
  const person = staff[i % staff.length];
  return {
    id: i + 1,
    nonconformity_code: `RN-${day}${month}2026-${100 + i * 7}`,
    detected_by_organisation: AUTHORITIES[i % AUTHORITIES.length][0],
    nonconformity_protocol_ref: `Протокол № ${40 + i}`,
    detection_date: `2026-${month}-${day}`,
    nonconformity_severity: SEVERITIES[i % 7 === 0 ? 0 : i % 3 === 0 ? 1 : 2],
    nonconformity_description: texts[i % texts.length],
    root_cause_analysis: 'Недостатній контроль з боку керівника команди.',
    corrective_action: 'Провести повторний інструктаж та перевірку записів.',
    corrective_action_date: `2026-${month}-28`,
    corrective_action_responsible: person.code,
    corrective_action_resp_nm: person.name,
    effectiveness_assessment_date: `2026-${month}-28`,
    effectiveness_assessed_by: staff[(i + 1) % staff.length].code,
    effectiveness_assessed_nm: staff[(i + 1) % staff.length].name,
    corrective_action_result: RESULTS[i % 5 === 0 ? 1 : 0],
  };
});

export const demoApi: Api = {
  userName: 'Демо-користувач',
  list: async () => [...rows],
  create: async (entry) => void rows.push({ ...entry, id: rows.length + 1 }),
  update: async (row, entry) => void rows.splice(rows.findIndex((r) => r.id === row.id), 1, { ...entry, id: row.id }),
  staff: async () => staff,
};
