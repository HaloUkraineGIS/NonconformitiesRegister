import { request, type ArcGISIdentityManager } from '@esri/arcgis-rest-request';
import { CONFIG } from './config';
import type { Entry, Row, Staff } from './types';

export interface Api {
  userName: string;
  list(): Promise<Row[]>;
  create(entry: Entry): Promise<void>;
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
    request(url, { authentication, httpMethod: 'GET', params }) as Promise<any>;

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

  async function create(entry: Entry) {
    const attributes: Record<string, unknown> = {};
    const put = (key: string, value: unknown) => {
      const field = byName.get(key);
      if (field) attributes[field.name] = value;
    };
    for (const key of ENTRY_KEYS) {
      const isDate = DATE_KEYS.includes(key);
      const epoch = isDate && byName.get(key)!.type === 'esriFieldTypeDate';
      put(key, epoch ? toEpoch(entry[key]) : entry[key]);
    }
    // приховані поля форми Survey123
    put('user_name', authentication.username);
    put('entry_time', Date.now());
    put('form_name', 'register_nonconformities');

    const response: any = await request(`${CONFIG.layerUrl}/addFeatures`, {
      authentication,
      params: { features: [{ attributes }] },
    });
    const result = response.addResults?.[0];
    if (!result?.success) {
      throw new Error(result?.error?.description ?? 'Сервіс не прийняв запис');
    }
  }

  async function staff(): Promise<Staff[]> {
    const related = await get(
      `${CONFIG.portal}/content/items/${CONFIG.serviceItemId}/relatedItems`,
      { relationshipType: 'Survey2Service', direction: 'reverse' },
    );
    const form = related.relatedItems?.find((i: { type: string }) => i.type === 'Form');
    if (!form) throw new Error('Не знайдено форму Survey123, пов’язану з сервісом');
    const response = (await request(`${CONFIG.portal}/content/items/${form.id}/data`, {
      authentication,
      httpMethod: 'GET',
      rawResponse: true,
    })) as unknown as Response;
    const { default: JSZip } = await import('jszip');
    const zip = await JSZip.loadAsync(await response.arrayBuffer());
    const file = zip.file(new RegExp(`${CONFIG.staffFile.replace('.', '\\.')}$`, 'i'))[0];
    if (!file) throw new Error(`У формі немає файлу ${CONFIG.staffFile}`);
    return parseStaff(await file.async('string'));
  }

  return {
    userName: user.fullName || authentication.username,
    list,
    create,
    staff,
  };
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
  if (code < 0) return [];
  return rows
    .slice(1)
    .map((r) => ({ code: r[code], name: r[full] || r[label] || r[code] }))
    .filter((s) => s.code)
    .sort((a, b) => a.name.localeCompare(b.name, 'uk'));
}
