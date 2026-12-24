import type { jsPDF as JsPDFType } from 'jspdf';
import { Expense, Settlement, AttendanceRecord, AppFileFolder } from '../types';
import { paiseToRupees } from './currency';
import { AUTHORIZED_SIGNATURE_PNG } from '../assets/authorizedSignatureData';
import { captureExportedFile } from './inAppFileVault';

async function savePdfToVault(doc: JsPDFType, fileName: string, folder: AppFileFolder, roomName?: string) {
  const blob = doc.output('blob');
  await captureExportedFile({ blob, fileName, folder, source: 'pdf_export', roomName });
}

const BRAND_NAME = 'RoomKhata';
const BRAND_TAGLINE = 'Smart Living. Smarter Management.';
const FOOTER_TEXT = 'RoomKhata Executive Statement • One Room. One Platform. Everything Organized.';

async function loadPdfTools() {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  return { jsPDF, autoTable };
}

/**
 * Draws an aesthetic executive header with dark slate/navy bar,
 * brand badge, room title, and verification badge.
 */
function drawAestheticHeader(
  doc: JsPDFType,
  title: string,
  subtitle: string,
  roomName: string,
  roomId?: string
) {
  const pageWidth = doc.internal.pageSize.width;

  // 1. Top Modern Deep Indigo-Navy Header Bar
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, pageWidth, 32, 'F');

  // Accent Gradient Bar at bottom of header
  doc.setFillColor(37, 99, 235); // royal blue
  doc.rect(0, 31, pageWidth, 1.2, 'F');

  // 2. Brand Badge Icon Box
  doc.setFillColor(37, 99, 235);
  doc.roundedRect(14, 7, 16, 16, 3, 3, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(255, 255, 255);
  doc.text('RK', 22, 17.5, { align: 'center' });

  // Brand Name & Subtitle
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(255, 255, 255);
  doc.text(BRAND_NAME, 34, 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184); // slate-400
  doc.text(BRAND_TAGLINE, 34, 21);

  // 3. Room Details (Right aligned in header)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(255, 255, 255);
  doc.text(roomName.toUpperCase(), pageWidth - 14, 14, { align: 'right' });

  if (roomId) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(129, 140, 248); // indigo-400
    doc.text(`ROOM ID: ${roomId}`, pageWidth - 14, 21, { align: 'right' });
  }

  // 4. Document Title & Sub-header Area
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42); // slate-900
  doc.text(title, 14, 43);

  // Subtitle & Generated timestamp
  const dateFormatted = new Date().toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139); // slate-500
  doc.text(`${subtitle} • Generated on ${dateFormatted}`, 14, 49);

  // Verified Badge pill on the right
  doc.setFillColor(236, 253, 245); // emerald-50
  doc.setDrawColor(167, 243, 208); // emerald-200
  doc.roundedRect(pageWidth - 52, 38, 38, 9, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(5, 150, 105); // emerald-600
  doc.text('VERIFIED AUDIT', pageWidth - 33, 44, { align: 'center' });
}

/**
 * Adds page numbering and branding footer to every page
 */
function addAestheticFooters(doc: JsPDFType) {
  const pageCount = (doc as any).internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    const pageWidth = doc.internal.pageSize.width;
    const pageHeight = doc.internal.pageSize.height;

    // Divider line
    doc.setDrawColor(226, 232, 240); // slate-200
    doc.setLineWidth(0.4);
    doc.line(14, pageHeight - 14, pageWidth - 14, pageHeight - 14);

    // Footer Text
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184); // slate-400
    doc.text(FOOTER_TEXT, 14, pageHeight - 8);

    // Security Verification Code
    const refCode = `REF: RK-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
    doc.text(refCode, pageWidth / 2, pageHeight - 8, { align: 'center' });

    // Page Number
    doc.setFont('helvetica', 'bold');
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - 14, pageHeight - 8, { align: 'right' });
  }
}

/**
 * Draws Sign-off and Acknowledgment Section with Authorized Signature
 */
function drawSignaturesSection(doc: JsPDFType, startY: number) {
  const pageWidth = doc.internal.pageSize.width;
  const pageHeight = doc.internal.pageSize.height;

  // Check if we have enough room on the current page
  if (startY > pageHeight - 48) {
    doc.addPage();
    startY = 35;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text('STATEMENT VERIFICATION & OFFICIAL AUTHORIZATION', 14, startY);

  const boxY = startY + 3.5;
  const boxWidth = (pageWidth - 36) / 2;
  const boxHeight = 28;

  // Left: Authorized Signatory Box with User's Blue Signature
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(14, boxY, boxWidth, boxHeight, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(30, 41, 59);
  doc.text('Authorized By (Executive Signatory):', 18, boxY + 5.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text('Room Administrator / Head Manager', 18, boxY + 9.5);

  // Render the official handwritten signature
  try {
    if (AUTHORIZED_SIGNATURE_PNG) {
      doc.addImage(AUTHORIZED_SIGNATURE_PNG, 'PNG', 18, boxY + 10.5, 36, 12);
    }
  } catch (sigErr) {
    console.warn('Could not render signature image into PDF:', sigErr);
  }

  // Official Seal Badge pill on the right side of the left box
  doc.setFillColor(238, 242, 255); // indigo-50
  doc.setDrawColor(199, 210, 254); // indigo-200
  doc.roundedRect(14 + boxWidth - 36, boxY + 4, 32, 7.5, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(67, 56, 202); // indigo-700
  doc.text('✓ AUTHORIZED', 14 + boxWidth - 20, boxY + 9, { align: 'center' });

  // Baseline line
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.line(18, boxY + 23, 18 + boxWidth - 16, boxY + 23);

  doc.setFontSize(6.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Ujjawal Tripathi • Official Signature & Audit Seal', 18, boxY + 26);

  // Right: Roommates Acknowledgment Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(14 + boxWidth + 8, boxY, boxWidth, boxHeight, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(30, 41, 59);
  doc.text('Mutual Agreement & Settlement:', 18 + boxWidth + 8, boxY + 5.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text('Room Members Mutual Acknowledgment', 18 + boxWidth + 8, boxY + 9.5);

  // Verification Seal Badge on right box
  doc.setFillColor(240, 253, 244); // emerald-50
  doc.setDrawColor(187, 247, 208); // emerald-200
  doc.roundedRect(14 + boxWidth * 2 - 28, boxY + 4, 32, 7.5, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(21, 128, 61); // emerald-700
  doc.text('✓ ZERO DISPUTE', 14 + boxWidth * 2 - 12, boxY + 9, { align: 'center' });

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.line(18 + boxWidth + 8, boxY + 23, 18 + boxWidth * 2 - 8, boxY + 23);

  doc.setFontSize(6.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Mutual Consent Verified • Ledger Locked', 18 + boxWidth + 8, boxY + 26);
}

/**
 * 1. Export Expenses Statement to Aesthetic PDF
 */
export async function exportExpensesToPDF(
  expenses: Expense[],
  roomName: string,
  roomId?: string
): Promise<void> {
  const { jsPDF, autoTable } = await loadPdfTools();
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.width;

  drawAestheticHeader(
    doc,
    'Room Expense Statement',
    `Total Transactions: ${expenses.length} Records`,
    roomName,
    roomId
  );

  // Compute total spent
  const totalAmountPaise = expenses.reduce((sum, e) => sum + e.amountPaise, 0);
  const totalRupees = paiseToRupees(totalAmountPaise).toFixed(2);

  // Aesthetic 3-Card KPI Banner
  const cardWidth = (pageWidth - 36) / 3;
  const kpiY = 56;

  // Box 1: Total Khata Spend
  doc.setFillColor(238, 242, 255); // indigo-50
  doc.setDrawColor(199, 210, 254); // indigo-200
  doc.roundedRect(14, kpiY, cardWidth, 18, 2, 2, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(79, 70, 229);
  doc.text('TOTAL ROOM EXPENSES', 18, kpiY + 6);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(30, 27, 75);
  doc.text(`Rs. ${Number(totalRupees).toLocaleString('en-IN')}`, 18, kpiY + 13.5);

  // Box 2: Total Recorded Transactions
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14 + cardWidth + 4, kpiY, cardWidth, 18, 2, 2, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('RECORDED TRANSACTIONS', 18 + cardWidth + 4, kpiY + 6);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(`${expenses.length} Bills`, 18 + cardWidth + 4, kpiY + 13.5);

  // Box 3: Average Spend per Item
  const avgRupees = expenses.length > 0 ? (totalAmountPaise / (expenses.length * 100)).toFixed(0) : '0';
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(167, 243, 208);
  doc.roundedRect(14 + (cardWidth + 4) * 2, kpiY, cardWidth, 18, 2, 2, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(5, 150, 105);
  doc.text('AVG BILL SIZE', 18 + (cardWidth + 4) * 2, kpiY + 6);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(6, 78, 59);
  doc.text(`Rs. ${Number(avgRupees).toLocaleString('en-IN')}`, 18 + (cardWidth + 4) * 2, kpiY + 13.5);

  // Table Rows
  const tableData = expenses.map((e, idx) => [
    `#${idx + 1}`,
    e.date,
    e.title,
    e.category,
    e.paidByName,
    `${e.splitDetails.length} Roommates`,
    `Rs. ${paiseToRupees(e.amountPaise).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
  ]);

  autoTable(doc, {
    startY: 80,
    head: [['#', 'Date', 'Expense Description', 'Category', 'Paid By', 'Split Count', 'Amount (INR)']],
    body: tableData,
    headStyles: {
      fillColor: [15, 23, 42], // slate-900
      textColor: 255,
      fontStyle: 'bold',
      fontSize: 8,
      halign: 'left',
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center', textColor: [100, 116, 139] },
      1: { cellWidth: 22 },
      2: { cellWidth: 50, fontStyle: 'bold' },
      3: { cellWidth: 24 },
      4: { cellWidth: 26 },
      5: { cellWidth: 22, halign: 'center', textColor: [71, 85, 105] },
      6: { cellWidth: 28, halign: 'right', fontStyle: 'bold', textColor: [15, 23, 42] },
    },
    styles: {
      fontSize: 8,
      cellPadding: 3,
      valign: 'middle',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { left: 14, right: 14 },
  });

  const finalY = (doc as any).lastAutoTable.finalY + 8;
  drawSignaturesSection(doc, finalY);

  addAestheticFooters(doc);
  await savePdfToVault(doc, `${roomName.replace(/\s+/g, '_')}_Expenses_${new Date().toISOString().slice(0, 10)}.pdf`, 'reports', roomName);
}

/**
 * 2. Export Settlements History Statement to Aesthetic PDF
 */
export async function exportSettlementsToPDF(
  settlements: Settlement[],
  roomName: string,
  roomId?: string
): Promise<void> {
  const { jsPDF, autoTable } = await loadPdfTools();
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.width;

  drawAestheticHeader(
    doc,
    'Settlement & Clearance Ledger',
    `Official Debt Settlements & Payment History`,
    roomName,
    roomId
  );

  const totalSettledPaise = settlements.reduce((sum, s) => sum + s.amountPaise, 0);

  // 2-Card KPI Banner
  const cardWidth = (pageWidth - 32) / 2;
  const kpiY = 56;

  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(167, 243, 208);
  doc.roundedRect(14, kpiY, cardWidth, 18, 2, 2, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(5, 150, 105);
  doc.text('TOTAL SETTLED CLEARED', 18, kpiY + 6);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(6, 78, 59);
  doc.text(`Rs. ${(totalSettledPaise / 100).toLocaleString('en-IN')}`, 18, kpiY + 13.5);

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14 + cardWidth + 4, kpiY, cardWidth, 18, 2, 2, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('CLEARED TRANSACTIONS', 18 + cardWidth + 4, kpiY + 6);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(`${settlements.length} Completed Payments`, 18 + cardWidth + 4, kpiY + 13.5);

  const tableData = settlements.map((s, idx) => [
    `#${idx + 1}`,
    s.date,
    s.fromName,
    s.toName,
    s.note || 'Settlement Payment',
    'CLEARED ✓',
    `Rs. ${paiseToRupees(s.amountPaise).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
  ]);

  autoTable(doc, {
    startY: 80,
    head: [['#', 'Date', 'Payer (From)', 'Recipient (To)', 'Purpose / Note', 'Status', 'Settled Amount']],
    body: tableData,
    headStyles: {
      fillColor: [5, 150, 105], // emerald-600
      textColor: 255,
      fontStyle: 'bold',
      fontSize: 8,
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center', textColor: [100, 116, 139] },
      1: { cellWidth: 24 },
      2: { cellWidth: 36, fontStyle: 'bold' },
      3: { cellWidth: 36, fontStyle: 'bold' },
      4: { cellWidth: 38, fontSize: 7.5 },
      5: { cellWidth: 20, halign: 'center', fontSize: 7, textColor: [5, 150, 105], fontStyle: 'bold' },
      6: { cellWidth: 28, halign: 'right', fontStyle: 'bold', textColor: [15, 23, 42] },
    },
    styles: {
      fontSize: 8,
      cellPadding: 3,
      valign: 'middle',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { left: 14, right: 14 },
  });

  const finalY = (doc as any).lastAutoTable.finalY + 8;
  drawSignaturesSection(doc, finalY);

  addAestheticFooters(doc);
  await savePdfToVault(doc, `${roomName.replace(/\s+/g, '_')}_Settlements_${new Date().toISOString().slice(0, 10)}.pdf`, 'reports', roomName);
}

/**
 * 3. Export Monthly Job Attendance & Salary Slip to Aesthetic PDF
 */
export async function exportAttendanceToPDF(
  records: AttendanceRecord[],
  memberName: string,
  monthStr: string,
  roomName: string,
  summary: {
    presentCount: number;
    absentCount: number;
    leaveCount: number;
    weeklyOffCount: number;
    totalWorkingHours: number;
    totalOtHours: number;
    totalBaseSalaryPaise: number;
    totalOtSalaryPaise: number;
    totalSalaryPaise: number;
  },
  roomId?: string
): Promise<void> {
  const { jsPDF, autoTable } = await loadPdfTools();
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.width;

  drawAestheticHeader(
    doc,
    `Job Attendance & Salary Slip`,
    `Employee: ${memberName} • Period: ${monthStr} • Thursday Weekly Off`,
    roomName,
    roomId
  );

  // Executive Salary Overview Card
  const kpiY = 56;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(14, kpiY, pageWidth - 28, 22, 2, 2, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`Present: ${summary.presentCount} Days`, 18, kpiY + 7);
  doc.text(`Weekly Off: ${summary.weeklyOffCount} Days`, 58, kpiY + 7);
  doc.text(`Absent: ${summary.absentCount} Days`, 100, kpiY + 7);
  doc.text(`Leave: ${summary.leaveCount} Days`, 140, kpiY + 7);

  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.text(
    `Regular Work: ${summary.totalWorkingHours}h  |  Overtime (OT): ${summary.totalOtHours}h`,
    18,
    kpiY + 16
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(5, 150, 105);
  doc.text(
    `NET SALARY: Rs. ${(summary.totalSalaryPaise / 100).toLocaleString('en-IN')}`,
    pageWidth - 18,
    kpiY + 16,
    { align: 'right' }
  );

  const tableData = records.map((r) => [
    r.date,
    new Date(r.date).toLocaleDateString('en-US', { weekday: 'short' }),
    r.status === 'P'
      ? 'Present (P)'
      : r.status === 'WO'
      ? 'Weekly Off (WO)'
      : r.status === 'A'
      ? 'Absent (A)'
      : 'Leave (L)',
    `${r.workingHours}h`,
    r.otHours > 0 ? `+${r.otHours}h` : '-',
    `Rs. ${paiseToRupees(r.baseSalaryPaise).toFixed(0)}`,
    r.otSalaryPaise > 0 ? `Rs. ${paiseToRupees(r.otSalaryPaise).toFixed(0)}` : '-',
    `Rs. ${paiseToRupees(r.totalSalaryPaise).toFixed(0)}`,
    r.note || '-',
  ]);

  autoTable(doc, {
    startY: 83,
    head: [['Date', 'Day', 'Status', 'Hours', 'OT', 'Base Pay', 'OT Pay', 'Daily Total', 'Remarks']],
    body: tableData,
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: 255,
      fontStyle: 'bold',
      fontSize: 8,
    },
    columnStyles: {
      0: { cellWidth: 22 },
      1: { cellWidth: 14 },
      2: { cellWidth: 26, fontStyle: 'bold' },
      3: { cellWidth: 14, halign: 'center' },
      4: { cellWidth: 14, halign: 'center', textColor: [217, 119, 6], fontStyle: 'bold' },
      5: { cellWidth: 20, halign: 'right' },
      6: { cellWidth: 20, halign: 'right', textColor: [217, 119, 6] },
      7: { cellWidth: 24, halign: 'right', fontStyle: 'bold', textColor: [5, 150, 105] },
      8: { cellWidth: 28, fontSize: 7, textColor: [100, 116, 139] },
    },
    styles: {
      fontSize: 7.5,
      cellPadding: 2.2,
      valign: 'middle',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { left: 14, right: 14 },
  });

  const finalY = (doc as any).lastAutoTable.finalY + 8;
  drawSignaturesSection(doc, finalY);

  addAestheticFooters(doc);
  await savePdfToVault(doc, `${memberName.replace(/\s+/g, '_')}_SalarySlip_${monthStr}.pdf`, 'salary', roomName);
}

/**
 * 4. Export Monthly Comprehensive Room Report PDF (Aesthetic Master Audit)
 */
export async function exportMonthlyReportToPDF(
  roomName: string,
  roomId: string,
  totalExpensesPaise: number,
  expenses: Expense[],
  settlements: Settlement[],
  memberBalances: { name: string; paidPaise: number; sharePaise: number; netPaise: number }[]
): Promise<void> {
  const { jsPDF, autoTable } = await loadPdfTools();
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.width;

  drawAestheticHeader(
    doc,
    'Monthly Financial Ledger & Audit Statement',
    `Comprehensive Room Khata Account Statement`,
    roomName,
    roomId
  );

  // 1. KPI Highlights Bar
  const kpiY = 56;
  const cardWidth = (pageWidth - 36) / 3;

  // Total Expense
  doc.setFillColor(238, 242, 255);
  doc.setDrawColor(199, 210, 254);
  doc.roundedRect(14, kpiY, cardWidth, 18, 2, 2, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(79, 70, 229);
  doc.text('TOTAL ROOM EXPENSES', 18, kpiY + 6);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(30, 27, 75);
  doc.text(`Rs. ${(totalExpensesPaise / 100).toLocaleString('en-IN')}`, 18, kpiY + 13.5);

  // Equal Fair Share
  const perHeadPaise = memberBalances.length > 0 ? Math.round(totalExpensesPaise / memberBalances.length) : 0;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14 + cardWidth + 4, kpiY, cardWidth, 18, 2, 2, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('EQUAL SHARE / HEAD', 18 + cardWidth + 4, kpiY + 6);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(`Rs. ${(perHeadPaise / 100).toLocaleString('en-IN')}`, 18 + cardWidth + 4, kpiY + 13.5);

  // Settlements Count
  const totalSettledPaise = settlements.reduce((sum, s) => sum + s.amountPaise, 0);
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(167, 243, 208);
  doc.roundedRect(14 + (cardWidth + 4) * 2, kpiY, cardWidth, 18, 2, 2, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(5, 150, 105);
  doc.text('SETTLED TRANSFERS', 18 + (cardWidth + 4) * 2, kpiY + 6);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(6, 78, 59);
  doc.text(`Rs. ${(totalSettledPaise / 100).toLocaleString('en-IN')}`, 18 + (cardWidth + 4) * 2, kpiY + 13.5);

  // 2. Member Balances Table (Section 1)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('1. Member Net Balance Standings & Clearances', 14, 82);

  const balanceData = memberBalances.map((m) => [
    m.name,
    `Rs. ${paiseToRupees(m.paidPaise).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
    `Rs. ${paiseToRupees(m.sharePaise).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
    m.netPaise > 0
      ? `+ Rs. ${paiseToRupees(m.netPaise).toLocaleString('en-IN', { minimumFractionDigits: 2 })} (Gets Back)`
      : m.netPaise < 0
      ? `- Rs. ${paiseToRupees(Math.abs(m.netPaise)).toLocaleString('en-IN', { minimumFractionDigits: 2 })} (Owes Room)`
      : 'Rs. 0.00 (All Settled)',
  ]);

  autoTable(doc, {
    startY: 86,
    head: [['Roommate Name', 'Total Amount Paid', 'Fair Living Share', 'Net Balance Position']],
    body: balanceData,
    headStyles: {
      fillColor: [37, 99, 235], // royal blue
      textColor: 255,
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    columnStyles: {
      0: { cellWidth: 50, fontStyle: 'bold' },
      1: { cellWidth: 42, halign: 'right' },
      2: { cellWidth: 42, halign: 'right' },
      3: { cellWidth: 48, halign: 'right', fontStyle: 'bold' },
    },
    styles: { fontSize: 8, cellPadding: 2.8 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  // 3. Itemized Expenses Breakdown (Section 2)
  const nextY = (doc as any).lastAutoTable.finalY + 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('2. Shared Expenses Itemized Audit Trail', 14, nextY);

  const recentExpenseData = expenses.slice(0, 30).map((e, idx) => [
    `#${idx + 1}`,
    e.date,
    e.title,
    e.category,
    e.paidByName,
    `Rs. ${paiseToRupees(e.amountPaise).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
  ]);

  autoTable(doc, {
    startY: nextY + 4,
    head: [['#', 'Date', 'Expense Title', 'Category', 'Paid By', 'Amount (INR)']],
    body: recentExpenseData,
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: 255,
      fontStyle: 'bold',
      fontSize: 8,
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center', textColor: [100, 116, 139] },
      1: { cellWidth: 24 },
      2: { cellWidth: 62, fontStyle: 'bold' },
      3: { cellWidth: 28 },
      4: { cellWidth: 30 },
      5: { cellWidth: 28, halign: 'right', fontStyle: 'bold', textColor: [15, 23, 42] },
    },
    styles: { fontSize: 7.5, cellPadding: 2.2 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  const finalY = (doc as any).lastAutoTable.finalY + 8;
  drawSignaturesSection(doc, finalY);

  addAestheticFooters(doc);
  await savePdfToVault(doc, `${roomName.replace(/\s+/g, '_')}_Financial_Statement_${new Date().toISOString().slice(0, 10)}.pdf`, 'reports', roomName);
}

export interface NetPocketPDFInput {
  roomName: string;
  roomId?: string;
  memberName: string;
  monthStr: string;
  jobPresentDays: number;
  jobWorkingHours: number;
  jobOtHours: number;
  salaryEarnedPaise: number;
  roomExpenseSharePaise: number;
  roomExpensesCount: number;
  messPresentDays: number;
  messAbsentDays: number;
  messFastDays: number;
  messDailyRateRupees: number;
  messCostPaise: number;
  netPocketSavingsPaise: number;
  monthlyExpenses: Expense[];
  monthlyAttendance: AttendanceRecord[];
}

/**
 * 5. Export Monthly Combined "Net Pocket Report" PDF (Salary - Room Share - Mess Cost = Net Savings)
 */
export async function exportNetPocketReportToPDF(input: NetPocketPDFInput): Promise<void> {
  const { jsPDF, autoTable } = await loadPdfTools();
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.width;

  drawAestheticHeader(
    doc,
    'Monthly Net Pocket & Savings Report',
    `Member: ${input.memberName} • Period: ${input.monthStr} • Job + Room Khata + Mess`,
    input.roomName,
    input.roomId
  );

  // 3-Card Financial Equation Banner
  const kpiY = 56;
  const cardWidth = (pageWidth - 36) / 3;

  // Box 1: Job + OT Earnings
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(167, 243, 208);
  doc.roundedRect(14, kpiY, cardWidth, 18, 2, 2, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(5, 150, 105);
  doc.text('JOB & OT EARNINGS (+)', 18, kpiY + 6);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(6, 78, 59);
  doc.text(`Rs. ${paiseToRupees(input.salaryEarnedPaise).toLocaleString('en-IN')}`, 18, kpiY + 13.5);

  // Box 2: Room Share + Mess Deduction
  const totalDeductedPaise = input.roomExpenseSharePaise + input.messCostPaise;
  doc.setFillColor(255, 247, 237);
  doc.setDrawColor(254, 215, 170);
  doc.roundedRect(14 + cardWidth + 4, kpiY, cardWidth, 18, 2, 2, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(194, 65, 12);
  doc.text('ROOM + MESS COST (-)', 18 + cardWidth + 4, kpiY + 6);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(124, 45, 18);
  doc.text(`Rs. ${paiseToRupees(totalDeductedPaise).toLocaleString('en-IN')}`, 18 + cardWidth + 4, kpiY + 13.5);

  // Box 3: Net Pocket Savings
  const isPositive = input.netPocketSavingsPaise >= 0;
  doc.setFillColor(isPositive ? 238 : 255, isPositive ? 242 : 241, isPositive ? 255 : 242);
  doc.setDrawColor(isPositive ? 199 : 254, isPositive ? 210 : 205, isPositive ? 254 : 211);
  doc.roundedRect(14 + (cardWidth + 4) * 2, kpiY, cardWidth, 18, 2, 2, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(isPositive ? 67 : 190, isPositive ? 56 : 18, isPositive ? 202 : 60);
  doc.text('NET POCKET SAVINGS (=)', 18 + (cardWidth + 4) * 2, kpiY + 6);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(isPositive ? 30 : 136, isPositive ? 27 : 19, isPositive ? 75 : 55);
  const netSign = input.netPocketSavingsPaise < 0 ? '-' : '';
  doc.text(
    `${netSign}Rs. ${paiseToRupees(Math.abs(input.netPocketSavingsPaise)).toLocaleString('en-IN')}`,
    18 + (cardWidth + 4) * 2,
    kpiY + 13.5
  );

  // Section 1: Combined Ledger Equation
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('1. Monthly Net Pocket Breakdown', 14, 82);

  autoTable(doc, {
    startY: 86,
    head: [['Category', 'Activity Summary', 'Direction', 'Amount (INR)']],
    body: [
      [
        'Job & OT Earnings',
        `${input.jobPresentDays} present days · ${input.jobWorkingHours}h total (${input.jobOtHours}h OT)`,
        'Income (+)',
        `+ Rs. ${paiseToRupees(input.salaryEarnedPaise).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
      ],
      [
        'Shared Room Khata Share',
        `Your split across ${input.roomExpensesCount} bills in ${input.monthStr}`,
        'Expense (-)',
        `- Rs. ${paiseToRupees(input.roomExpenseSharePaise).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
      ],
      [
        'Mess Meal Cost',
        `${input.messPresentDays} meal days @ Rs. ${input.messDailyRateRupees}/day (${input.messAbsentDays} absent, ${input.messFastDays} fast)`,
        'Expense (-)',
        `- Rs. ${paiseToRupees(input.messCostPaise).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
      ],
      [
        'True Net Monthly Pocket',
        'Salary minus Room Share minus Mess Cost',
        input.netPocketSavingsPaise >= 0 ? 'Net Saved' : 'Deficit',
        `${input.netPocketSavingsPaise >= 0 ? '' : '- '}Rs. ${paiseToRupees(Math.abs(input.netPocketSavingsPaise)).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
      ],
    ],
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: 255,
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    columnStyles: {
      0: { cellWidth: 46, fontStyle: 'bold' },
      1: { cellWidth: 74 },
      2: { cellWidth: 26, halign: 'center' },
      3: { cellWidth: 36, halign: 'right', fontStyle: 'bold' },
    },
    styles: { fontSize: 8, cellPadding: 3 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  // Section 2: Monthly Room Bills Sample
  let nextY = (doc as any).lastAutoTable.finalY + 9;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`2. Room Bills Included (${input.monthlyExpenses.length})`, 14, nextY);

  const expenseRows =
    input.monthlyExpenses.length > 0
      ? input.monthlyExpenses.slice(0, 15).map((e, idx) => [
          `#${idx + 1}`,
          e.date,
          e.title,
          e.category,
          e.paidByName,
          `Rs. ${paiseToRupees(e.amountPaise).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
        ])
      : [['-', input.monthStr, 'No shared room bills logged in this month', '-', '-', 'Rs. 0.00']];

  autoTable(doc, {
    startY: nextY + 3.5,
    head: [['#', 'Date', 'Expense', 'Category', 'Paid By', 'Total Bill']],
    body: expenseRows,
    headStyles: { fillColor: [20, 61, 46], textColor: 255, fontStyle: 'bold', fontSize: 8 },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 24 },
      2: { cellWidth: 62, fontStyle: 'bold' },
      3: { cellWidth: 26 },
      4: { cellWidth: 30 },
      5: { cellWidth: 30, halign: 'right', fontStyle: 'bold' },
    },
    styles: { fontSize: 7.5, cellPadding: 2.2 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  const finalY = (doc as any).lastAutoTable.finalY + 8;
  drawSignaturesSection(doc, finalY);

  addAestheticFooters(doc);
  await savePdfToVault(doc, `${input.memberName.replace(/\s+/g, '_')}_NetPocket_${input.monthStr}.pdf`, 'salary', input.roomName);
}


