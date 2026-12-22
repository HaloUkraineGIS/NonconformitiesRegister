import type { Workbook } from 'exceljs';
import type { Row } from './types';

const FIRST_ROW = 8;
const DATE_COLUMNS = [4, 9, 11];

const excelDate = (iso: string) => (iso ? new Date(`${iso}T00:00:00Z`) : '');

/** Заповнює аркуш шаблону «Книга реєстрації»: заголовок у рядку 7, дані з рядка 8. */
export function fillRegister(workbook: Workbook, rows: Row[]) {
  const sheet = workbook.worksheets[0];
  const styles = Array.from({ length: 13 }, (_, i) => ({ ...sheet.getRow(FIRST_ROW).getCell(i + 1).style }));
  const sorted = [...rows].sort(
    (a, b) => a.detection_date.localeCompare(b.detection_date) || a.id - b.id,
  );

  sorted.forEach((r, index) => {
    const values = [
      index + 1,
      r.detected_by_organisation,
      r.nonconformity_protocol_ref,
      excelDate(r.detection_date),
      r.nonconformity_severity,
      r.nonconformity_description,
      r.root_cause_analysis,
      r.corrective_action,
      excelDate(r.corrective_action_date),
      r.corrective_action_resp_nm || r.corrective_action_responsible,
      excelDate(r.effectiveness_assessment_date),
      r.effectiveness_assessed_nm || r.effectiveness_assessed_by,
      r.corrective_action_result,
    ];
    const row = sheet.getRow(FIRST_ROW + index);
    values.forEach((value, i) => {
      const cell = row.getCell(i + 1);
      cell.value = value;
      cell.style = {
        ...styles[i],
        alignment: { wrapText: true, vertical: 'top', horizontal: i === 0 ? 'center' : 'left' },
        ...(DATE_COLUMNS.includes(i + 1) ? { numFmt: 'dd.mm.yyyy' } : {}),
      };
    });
  });

  const last = FIRST_ROW + Math.max(sorted.length, 5) - 1;
  sheet.pageSetup.printArea = `A1:M${last}`;
  sheet.pageSetup.printTitlesRow = '7:7';
}

export async function exportToExcel(rows: Row[], fileName: string) {
  const [{ default: ExcelJS }, response] = await Promise.all([
    import('exceljs'),
    fetch(`${import.meta.env.BASE_URL}export_template.xlsx`),
  ]);
  if (!response.ok) throw new Error('Не вдалося завантажити шаблон Excel');
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await response.arrayBuffer());
  fillRegister(workbook, rows);

  const blob = new Blob([await workbook.xlsx.writeBuffer()], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}
