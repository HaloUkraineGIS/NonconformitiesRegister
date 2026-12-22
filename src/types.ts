/** Назви ключів збігаються з назвами полів форми Survey123. Дати: 'YYYY-MM-DD'. */
export interface Entry {
  nonconformity_code: string;
  detected_by_organisation: string;
  nonconformity_protocol_ref: string;
  detection_date: string;
  nonconformity_severity: string;
  nonconformity_description: string;
  root_cause_analysis: string;
  corrective_action: string;
  corrective_action_date: string;
  corrective_action_responsible: string;
  corrective_action_resp_nm: string;
  effectiveness_assessment_date: string;
  effectiveness_assessed_by: string;
  effectiveness_assessed_nm: string;
  corrective_action_result: string;
}

export interface Row extends Entry {
  id: number;
}

export interface Staff {
  code: string;
  /** повне ім'я, яке зберігається в записі */
  name: string;
  /** підпис у списку: унікальний навіть для тезок */
  label: string;
}

export const AUTHORITIES = [
  ['Орган оцінки відповідності ЦПМД', 'Орган оцінки відповідності ЦПМД'],
  ['Орган оцінки відповідності ЦГР', 'Орган оцінки відповідності ЦГР'],
  ['Орган оцінки відповідності вч А 2641', 'Орган оцінки відповідності в/ч А 2641'],
  ['Орган оцінки відповідності МЦГР та ШР ДСНС', 'Орган оцінки відповідності МЦГР та ШР ДСНС'],
  ['Орган оцінки відповідності Державного центра сертифікації ДСНС', 'Орган оцінки відповідності Державного центра сертифікації ДСНС'],
  ['Відділ внутрішнього контролю якості', 'Відділ внутрішнього контролю якості'],
  ['Група внутрішнього аудиту', 'Група внутрішнього аудиту'],
] as const;

export const SEVERITIES = ['критична', 'значна', 'незначна'] as const;
export const RESULTS = ['усунено', 'не усунено'] as const;

export const authorityLabel = (v: string) => AUTHORITIES.find(([k]) => k === v)?.[1] ?? v;

export const formatDate = (iso: string) => (iso ? iso.split('-').reverse().join('.') : '');

export function todayIso() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
