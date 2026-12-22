import { rawRequest, request, type ArcGISIdentityManager } from '@esri/arcgis-rest-request';
import { CONFIG } from './config';
import type { Entry, Row, Staff } from './types';

export interface Api {
  userName: string;
  list(): Promise<Row[]>;
  create(entry: Entry): Promise<void>;
  update(row: Row, entry: Entry): Promise<void>;
  staff(): Promise<Staff[]>;
}

interface Field {
  name: string;
  type: string;
}

const pad = (n: number) => String(n).padStart(2, '0');

function toIso(value: unknown): string {
  if (value == null || value === '') return '';
  if (typeof value === 'string') return value.slice(0, 10);
  const d = new Date(value as number);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Як Survey123: дата без часу зберігається як місцевий полудень. */
const toEpoch = (iso: string) => new Date(`${iso}T12:00:00`).getTime();

const DATE_KEYS = ['detection_date', 'corrective_action_date', 'effectiveness_assessment_date'];

const ENTRY_KEYS: (keyof Entry)[] = [
  'nonconformity_code', 'detected_by_organisation', 'nonconformity_protocol_ref', 'detection_date',
  'nonconformity_severity', 'nonconformity_description', 'root_cause_analysis', 'corrective_action',
  'corrective_action_date', 'corrective_action_responsible', 'corrective_action_resp_nm',
  'effectiveness_assessment_date', 'effectiveness_assessed_by', 'effectiveness_assessed_nm',
  'corrective_action_result',
];

export async function createApi(authentication: ArcGISIdentityManager): Promise<Api> {
  const get = (url: string, params: object = {}) =>
    request(url, { authentication, fetchOptions: { method: 'GET' }, params }) as Promise<any>;

  const [layer, user] = await Promise.all([
    get(CONFIG.layerUrl),
    get(`${CONFIG.portal}/community/self`),
  ]);
  const fields: Field[] = layer.fields;
  const oidField: string =
    layer.objectIdField ?? fields.find((f) => f.type === 'esriFieldTypeOID')!.name;
  const byName = new Map(fields.map((f) => [f.name.toLowerCase(), f]));

  const missing = ENTRY_KEYS.filter((k) => !byName.has(k));
  if (missing.length) {
    throw new Error(`У шарі сервісу немає полів: ${missing.join(', ')}`);
  }

  async function list(): Promise<Row[]> {
    const rows: Row[] = [];
    for (;;) {
      const page: any = await request(`${CONFIG.layerUrl}/query`, {
        authentication,
        params: {
          where: '1=1',
          outFields: '*',
          returnGeometry: false,
          orderByFields: `${oidField} ASC`,
          resultOffset: rows.length,
        },
      });
      for (const { attributes } of page.features) {
        const row = { id: attributes[oidField] } as Row;
        for (const key of ENTRY_KEYS) {
          const raw = attributes[byName.get(key)!.name];
          row[key] = DATE_KEYS.includes(key) ? toIso(raw) : (raw ?? '');
        }
        rows.push(row);
      }
      if (!page.exceededTransferLimit || !page.features.length) return rows;
    }
  }

  /** Значення поля у форматі, якого чекає сервіс. */
  function encode(key: keyof Entry, value: string) {
    const isEpoch = DATE_KEYS.includes(key) && byName.get(key)!.type === 'esriFieldTypeDate';
    return isEpoch ? toEpoch(value) : value;
  }

  async function write(operation: 'add' | 'update', attributes: Record<string, unknown>) {
    const response: any = await request(`${CONFIG.layerUrl}/${operation}Features`, {
      authentication,
      params: { features: [{ attributes }] },
    });
    const result = response[`${operation}Results`]?.[0];
    if (!result?.success) {
      throw new Error(result?.error?.description ?? 'Сервіс не прийняв запис');
    }
  }

  async function create(entry: Entry) {
    const attributes: Record<string, unknown> = {};
    const put = (key: string, value: unknown) => {
      const field = byName.get(key);
      if (field) attributes[field.name] = value;
    };
    for (const key of ENTRY_KEYS) put(key, encode(key, entry[key]));
    // приховані поля форми Survey123
    put('user_name', authentication.username);
    put('entry_time', Date.now());
    put('form_name', 'register_nonconformities');
    await write('add', attributes);
  }

  /** Надсилає лише змінені поля: автор, час створення та решта даних не чіпаються. */
  async function update(row: Row, entry: Entry) {
    const changed = ENTRY_KEYS.filter((key) => entry[key] !== row[key]);
    if (!changed.length) return;
    const attributes: Record<string, unknown> = { [oidField]: row.id };
    for (const key of changed) attributes[byName.get(key)!.name] = encode(key, entry[key]);
    await write('update', attributes);
  }

  /** Щоразу завантажує актуальний список з порталу. */
  async function staff(): Promise<Staff[]> {
    const response = await rawRequest(`${CONFIG.portal}/content/items/${CONFIG.staffItemId}/data`, {
      authentication,
      fetchOptions: { method: 'GET' },
      params: { nocache: Date.now() },
    });
    const text = decode(await response.arrayBuffer());
    // помилки портал повертає у JSON зі статусом 200
    if (text.startsWith('{')) throw new Error(JSON.parse(text).error?.message ?? 'Файл працівників недоступний');
    const list = parseStaff(text);
    if (!list.length) {
      throw new Error(`У файлі працівників не знайдено стовпець name. Початок файлу: ${text.slice(0, 120)}`);
    }
    return list;
  }

  return {
    userName: user.fullName || authentication.username,
    list,
    create,
    update,
    staff,
  };
}

/** CSV з Excel часто зберігають у Windows-1251, а не в UTF-8. */
function decode(buffer: ArrayBuffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder('windows-1251').decode(buffer);
  }
}

export function parseStaff(csv: string): Staff[] {
  const rows: string[][] = [[]];
  let cell = '';
  let quoted = false;
  const text = csv.replace(/^\uFEFF/, '');
  const firstLine = text.split('\n')[0];
  const sep = firstLine.split(';').length > firstLine.split(',').length ? ';' : ',';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') cell += text[++i];
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep || c === '\n') {
      rows[rows.length - 1].push(cell.trim());
      cell = '';
      if (c === '\n') rows.push([]);
    } else if (c !== '\r') cell += c;
  }
  rows[rows.length - 1].push(cell.trim());

  const header = rows[0].map((h) => h.toLowerCase());
  const code = header.indexOf('name');
  const full = header.indexOf('full_name_uk');
  const label = header.indexOf('label');
  const position = header.indexOf('position');
  const status = header.indexOf('status');
  if (code < 0) return [];
  const people = rows
    .slice(1)
    .filter((r) => r[code])
    .map((r) => ({
      code: r[code],
      name: r[full] || r[label] || r[code],
      position: r[position] ?? '',
      left: r[status] === 'left',
    }));
  const seen = new Map<string, number>();
  for (const p of people) seen.set(p.name, (seen.get(p.name) ?? 0) + 1);
  return people
    .map((p) => {
      const details = seen.get(p.name)! > 1 ? ` (${[p.position, p.code].filter(Boolean).join(', ')})` : '';
      return { code: p.code, name: p.name, label: p.name + details + (p.left ? ', звільнений' : '') };
    })
    .sort((a, b) => a.label.localeCompare(b.label, 'uk'));
}
