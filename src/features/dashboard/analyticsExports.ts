import { strToU8, zipSync } from 'fflate';
import type {
  AnalyticsBreakdowns,
  AnalyticsOverview,
  DashboardFilters,
} from './dashboardRepository';

export type ReportRow = {
  section: string;
  label: string;
  value: string | number;
  period?: string;
};

export function buildAnalyticsReportRows(
  overview: AnalyticsOverview,
  breakdowns: AnalyticsBreakdowns,
): ReportRow[] {
  const summary: ReportRow[] = [
    ['ผู้เข้าชมโดยประมาณ', overview.summary.approximateVisitors],
    ['Sessions', overview.summary.sessions],
    ['Page Views', overview.summary.pageViews],
    ['Active seconds', overview.summary.activeSeconds],
    ['Completion rate', overview.summary.completionRate],
    ['Average rating', overview.summary.averageRating],
    ['Bounce rate', overview.summary.bounceRate],
  ].map(([label, value]) => ({ section: 'KPI', label: String(label), value }));

  const trend = overview.trend.flatMap((item) =>
    [
      ['Visitors', item.visitors],
      ['Sessions', item.sessions],
      ['Page Views', item.pageViews],
      ['Active seconds', item.activeSeconds],
      ['Completion rate', item.completionRate],
      ['Average rating', item.averageRating],
    ].map(([label, value]) => ({
      section: 'Trend',
      period: item.bucket,
      label: String(label),
      value,
    })),
  );

  const dimensions: ReportRow[] = [
    ['Route', breakdowns.paths],
    ['Landing page', breakdowns.landingPages],
    ['Exit page', breakdowns.exitPages],
    ['Referrer', breakdowns.referrers],
    ['Device', breakdowns.devices],
    ['Operating system', breakdowns.operatingSystems],
    ['Browser', breakdowns.browsers],
    ['Screen', breakdowns.screens],
    ['Country', breakdowns.countries],
    ['Reading mode', breakdowns.readingModes],
  ].flatMap(([section, rows]) =>
    (rows as AnalyticsBreakdowns['paths']).map((item) => ({
      section: String(section),
      label: item.name,
      value: item.count,
    })),
  );

  return [...summary, ...trend, ...dimensions];
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function csvCell(value: string | number | undefined) {
  const text = String(value ?? '');
  return `"${text.replaceAll('"', '""')}"`;
}

export function downloadAnalyticsCsv(rows: ReportRow[], filename: string) {
  const lines = [
    ['section', 'period', 'label', 'value'].map(csvCell).join(','),
    ...rows.map((row) =>
      [row.section, row.period, row.label, row.value].map(csvCell).join(','),
    ),
  ];
  downloadBlob(
    new Blob([`\uFEFF${lines.join('\n')}`], {
      type: 'text/csv;charset=utf-8',
    }),
    filename,
  );
}

export async function downloadAnalyticsXlsx(
  rows: ReportRow[],
  filters: DashboardFilters,
  filename: string,
) {
  const reportRows = [
    ['Section', 'Period', 'Label', 'Value'],
    ...rows.map((row) => [row.section, row.period ?? '', row.label, row.value]),
  ];
  const filterRows = [
    ['Filter', 'Value'],
    ...Object.entries(filters).map(([name, value]) => [
      name,
      value === null ? 'ทั้งหมด' : String(value),
    ]),
  ];
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        '</Types>',
    ),
    '_rels/.rels': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '</Relationships>',
    ),
    'xl/workbook.xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<sheets><sheet name="Analytics Report" sheetId="1" r:id="rId1"/><sheet name="Filters" sheetId="2" r:id="rId2"/></sheets>' +
        '</workbook>',
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>' +
        '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
        '</Relationships>',
    ),
    'xl/styles.xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        '<fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Arial"/></font></fonts>' +
        '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEF7658"/><bgColor indexed="64"/></patternFill></fill></fills>' +
        '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
        '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>' +
        '</styleSheet>',
    ),
    'xl/worksheets/sheet1.xml': strToU8(
      createWorksheetXml(reportRows, [22, 26, 42, 18]),
    ),
    'xl/worksheets/sheet2.xml': strToU8(
      createWorksheetXml(filterRows, [28, 48]),
    ),
  };
  const archive = zipSync(files, { level: 6 });
  const buffer = archive.buffer.slice(
    archive.byteOffset,
    archive.byteOffset + archive.byteLength,
  ) as ArrayBuffer;
  downloadBlob(
    new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    filename,
  );
}

function xmlEscape(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function columnName(index: number) {
  let value = index + 1;
  let name = '';
  while (value > 0) {
    value -= 1;
    name = String.fromCharCode(65 + (value % 26)) + name;
    value = Math.floor(value / 26);
  }
  return name;
}

function createWorksheetXml(
  rows: Array<Array<string | number>>,
  widths: number[],
) {
  const sheetRows = rows
    .map((row, rowIndex) => {
      const cells = row
        .map((value, columnIndex) => {
          const reference = `${columnName(columnIndex)}${rowIndex + 1}`;
          if (typeof value === 'number' && Number.isFinite(value)) {
            return `<c r="${reference}"${rowIndex === 0 ? ' s="1"' : ''}><v>${value}</v></c>`;
          }
          return `<c r="${reference}" t="inlineStr"${rowIndex === 0 ? ' s="1"' : ''}><is><t>${xmlEscape(String(value))}</t></is></c>`;
        })
        .join('');
      return `<row r="${rowIndex + 1}">${cells}</row>`;
    })
    .join('');
  const columns = widths
    .map(
      (width, index) =>
        `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`,
    )
    .join('');
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    `<cols>${columns}</cols><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    `<sheetData>${sheetRows}</sheetData><autoFilter ref="A1:${columnName(Math.max(0, widths.length - 1))}1"/>` +
    '</worksheet>'
  );
}
