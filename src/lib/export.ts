import { Expense, Settlement, AttendanceRecord, PersonalDue, AppFileFolder, SavedAppFile } from '../types';
import { paiseToRupees } from './currency';
import { captureExportedFile } from './inAppFileVault';

function downloadBlob(
  blob: Blob,
  fileName: string,
  folder: AppFileFolder = 'reports',
  source: SavedAppFile['source'] = 'csv_export',
  roomName?: string
) {
  void captureExportedFile({ blob, fileName, folder, source, roomName });
}

function downloadCSV(csvContent: string, fileName: string, roomName?: string, folder: AppFileFolder = 'reports') {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  downloadBlob(blob, fileName, folder, 'csv_export', roomName);
}

export function exportExpensesToCSV(expenses: Expense[], roomName: string) {
  const headers = ['Date', 'Title', 'Category', 'Paid By', 'Amount (INR)', 'Split Between', 'Notes'];
  const rows = expenses.map((e) => [
    `"${e.date}"`,
    `"${e.title.replace(/"/g, '""')}"`,
    `"${e.category}"`,
    `"${e.paidByName.replace(/"/g, '""')}"`,
    paiseToRupees(e.amountPaise).toFixed(2),
    `"${e.splitDetails.map((s) => `${s.name}: Rs.${paiseToRupees(s.sharePaise).toFixed(2)}`).join('; ')}"`,
    `"${(e.notes || '').replace(/"/g, '""')}"`,
  ]);

  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  downloadCSV(csv, `${roomName.replace(/\s+/g, '_')}_expenses_${new Date().toISOString().slice(0, 10)}.csv`);
}

export function exportSettlementsToCSV(settlements: Settlement[], roomName: string) {
  const headers = ['Date', 'From (Payer)', 'To (Receiver)', 'Amount (INR)', 'Note', 'Status'];
  const rows = settlements.map((s) => [
    `"${s.date}"`,
    `"${s.fromName.replace(/"/g, '""')}"`,
    `"${s.toName.replace(/"/g, '""')}"`,
    paiseToRupees(s.amountPaise).toFixed(2),
    `"${(s.note || '').replace(/"/g, '""')}"`,
    '"SETTLED"',
  ]);

  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  downloadCSV(csv, `${roomName.replace(/\s+/g, '_')}_settlements_${new Date().toISOString().slice(0, 10)}.csv`);
}

export function exportAttendanceToCSV(records: AttendanceRecord[], roomName: string, monthStr: string) {
  const headers = [
    'Date',
    'Member Name',
    'Status',
    'Working Hours',
    'OT Hours',
    'Base Salary (INR)',
    'OT Salary (INR)',
    'Total Daily Pay (INR)',
    'Note',
  ];

  const rows = records.map((r) => [
    `"${r.date}"`,
    `"${r.memberName.replace(/"/g, '""')}"`,
    `"${r.status}"`,
    r.workingHours,
    r.otHours,
    paiseToRupees(r.baseSalaryPaise).toFixed(2),
    paiseToRupees(r.otSalaryPaise).toFixed(2),
    paiseToRupees(r.totalSalaryPaise).toFixed(2),
    `"${(r.note || '').replace(/"/g, '""')}"`,
  ]);

  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  downloadCSV(csv, `${roomName.replace(/\s+/g, '_')}_attendance_${monthStr}.csv`);
}

export function exportPersonalDuesToCSV(dues: PersonalDue[], roomName: string) {
  const headers = [
    'Date',
    'Lender',
    'Borrower',
    'Reason',
    'Total Amount (INR)',
    'Repaid (INR)',
    'Remaining (INR)',
    'Status',
    'Due Date',
  ];

  const rows = dues.map((d) => [
    `"${d.date}"`,
    `"${d.lenderName.replace(/"/g, '""')}"`,
    `"${d.borrowerName.replace(/"/g, '""')}"`,
    `"${(d.reason || '').replace(/"/g, '""')}"`,
    paiseToRupees(d.amountPaise).toFixed(2),
    paiseToRupees(d.repaidPaise).toFixed(2),
    paiseToRupees(d.remainingPaise).toFixed(2),
    `"${d.status}"`,
    `"${d.dueDate || ''}"`,
  ]);

  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  downloadCSV(csv, `${roomName.replace(/\s+/g, '_')}_personal_dues_${new Date().toISOString().slice(0, 10)}.csv`);
}

function escapeXml(val: string | number | undefined | null): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildWorksheetXml(
  sheetName: string,
  headers: string[],
  rows: Array<Array<string | number>>
): string {
  const cleanName = sheetName.replace(/[\\/*?:\[\]]/g, '').slice(0, 31) || 'Sheet';
  const headerCells = headers
    .map((h) => `<Cell ss:StyleID="Header"><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`)
    .join('');
  const bodyRows = rows
    .map((row) => {
      const cells = row
        .map((cell) => {
          const isNum = typeof cell === 'number' && Number.isFinite(cell);
          return `<Cell><Data ss:Type="${isNum ? 'Number' : 'String'}">${escapeXml(cell)}</Data></Cell>`;
        })
        .join('');
      return `<Row>${cells}</Row>`;
    })
    .join('');

  return `<Worksheet ss:Name="${escapeXml(cleanName)}"><Table><Row>${headerCells}</Row>${bodyRows}</Table></Worksheet>`;
}

export interface RoomLedgerWorkbookInput {
  roomName: string;
  expenses: Expense[];
  settlements: Settlement[];
  memberBalances: Array<{
    name: string;
    paidPaise: number;
    sharePaise: number;
    netPaise: number;
  }>;
  personalDues?: PersonalDue[];
}

export function exportRoomLedgerToExcel(input: RoomLedgerWorkbookInput) {
  const { roomName, expenses, settlements, memberBalances, personalDues = [] } = input;

  const balancesSheet = buildWorksheetXml(
    'Member Balances',
    ['Member', 'Total Paid (INR)', 'Fair Share (INR)', 'Net Balance (INR)', 'Standing'],
    memberBalances.map((m) => [
      m.name,
      Number(paiseToRupees(m.paidPaise).toFixed(2)),
      Number(paiseToRupees(m.sharePaise).toFixed(2)),
      Number(paiseToRupees(m.netPaise).toFixed(2)),
      m.netPaise > 0 ? 'Gets Back' : m.netPaise < 0 ? 'Owes Room' : 'Settled',
    ])
  );

  const expensesSheet = buildWorksheetXml(
    'Expenses',
    ['Date', 'Title', 'Category', 'Paid By', 'Amount (INR)', 'Split Breakdown', 'Notes'],
    expenses.map((e) => [
      e.date,
      e.title,
      e.category,
      e.paidByName,
      Number(paiseToRupees(e.amountPaise).toFixed(2)),
      e.splitDetails.map((s) => `${s.name}: Rs.${paiseToRupees(s.sharePaise).toFixed(2)}`).join('; '),
      e.notes || '',
    ])
  );

  const settlementsSheet = buildWorksheetXml(
    'Settlements',
    ['Date', 'From (Payer)', 'To (Receiver)', 'Amount (INR)', 'Note'],
    settlements.map((s) => [
      s.date,
      s.fromName,
      s.toName,
      Number(paiseToRupees(s.amountPaise).toFixed(2)),
      s.note || 'Settlement',
    ])
  );

  const sheets = [balancesSheet, expensesSheet, settlementsSheet];

  if (personalDues.length > 0) {
    sheets.push(
      buildWorksheetXml(
        '1-on-1 Dues',
        ['Date', 'Lender', 'Borrower', 'Reason', 'Total (INR)', 'Repaid (INR)', 'Remaining (INR)', 'Status'],
        personalDues.map((d) => [
          d.date,
          d.lenderName,
          d.borrowerName,
          d.reason,
          Number(paiseToRupees(d.amountPaise).toFixed(2)),
          Number(paiseToRupees(d.repaidPaise).toFixed(2)),
          Number(paiseToRupees(d.remainingPaise).toFixed(2)),
          d.status,
        ])
      )
    );
  }

  const workbookXml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<?mso-application progid="Excel.Sheet"?>',
    '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"',
    ' xmlns:o="urn:schemas-microsoft-com:office:office"',
    ' xmlns:x="urn:schemas-microsoft-com:office:excel"',
    ' xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">',
    '<Styles>',
    '<Style ss:ID="Header"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#143D2E" ss:Pattern="Solid"/></Style>',
    '</Styles>',
    ...sheets,
    '</Workbook>',
  ].join('\n');

  const blob = new Blob([workbookXml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  downloadBlob(
    blob,
    `${roomName.replace(/\s+/g, '_')}_Ledger_${new Date().toISOString().slice(0, 10)}.xls`,
    'reports',
    'excel_export',
    roomName
  );
}

