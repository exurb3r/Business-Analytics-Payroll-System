import PDFDocument from 'pdfkit';

function money(minor) {
  const cents = Number(minor ?? 0);
  const sign = cents < 0 ? '-' : '';
  const value = Math.abs(cents);
  const pesos = Math.floor(value / 100);
  const centavos = String(value % 100).padStart(2, '0');
  return `${sign}PHP ${pesos.toLocaleString('en-US')}.${centavos}`;
}

function safeFilenamePart(value) {
  return String(value ?? '')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'payslip';
}

function line(doc, label, amount) {
  const y = doc.y;
  doc.font('Helvetica').fontSize(10).text(label, 50, y, { width: 360 });
  doc.text(money(amount), 420, y, { width: 120, align: 'right' });
  doc.moveDown(0.35);
}

export function payslipFilename(slip) {
  return `payslip-${safeFilenamePart(slip.periodId?.label)}-${safeFilenamePart(
    slip.snapshot?.employeeNo
  )}.pdf`;
}

export function renderPayslipPdf(res, slip) {
  const doc = new PDFDocument({ size: 'A4', margin: 50, compress: false });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${payslipFilename(slip)}"`
  );
  res.setHeader('Cache-Control', 'no-store');

  doc.on('error', () => {
    if (!res.destroyed) res.destroy();
  });
  doc.pipe(res);

  doc.font('Helvetica-Bold').fontSize(18).text('Payslip');
  doc.moveDown(0.25);
  doc.font('Helvetica').fontSize(10);
  doc.text(`Employee: ${slip.snapshot?.employeeName ?? ''}`);
  doc.text(`Employee no: ${slip.snapshot?.employeeNo ?? ''}`);
  doc.text(
    `Period: ${slip.periodId?.label ?? ''} (${slip.periodId?.startDate
      ?.toISOString()
      .slice(0, 10)} to ${slip.periodId?.endDate?.toISOString().slice(0, 10)})`
  );
  doc.text(`Run status: ${slip.runId?.status ?? ''}`);
  doc.moveDown(0.8);

  doc.font('Helvetica-Bold').fontSize(11).text('Earnings');
  doc.moveDown(0.3);
  for (const earning of slip.earnings ?? []) {
    line(
      doc,
      `${earning.label}${earning.minutes ? ` (${earning.minutes} min)` : ''}`,
      earning.amountMinor
    );
  }
  if (!(slip.earnings ?? []).length) line(doc, 'No earnings', 0);
  doc.moveDown(0.4).font('Helvetica-Bold').text('Total gross', { continued: false });
  line(doc, '', slip.grossMinor);

  doc.moveDown(0.8).font('Helvetica-Bold').fontSize(11).text('Deductions');
  doc.moveDown(0.3);
  for (const deduction of slip.deductions ?? []) {
    line(doc, deduction.label, deduction.amountMinor);
  }
  if (!(slip.deductions ?? []).length) line(doc, 'No deductions', 0);
  doc.moveDown(0.4).font('Helvetica-Bold').text('Total deductions');
  line(doc, '', slip.deductionsMinor ?? 0);

  doc.moveDown(0.8);
  doc.font('Helvetica-Bold').fontSize(13);
  line(doc, 'Net pay', slip.netMinor);

  doc.moveDown(1.2).font('Helvetica-Oblique').fontSize(8);
  doc.text('System generated. This payslip is a snapshot and does not reflect later salary changes.');
  doc.text('No bank details are included.');

  doc.end();
}
