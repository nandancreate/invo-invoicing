import PDFDocument from 'pdfkit';
import type { UserBank, UserBusiness } from '../models/user.js';
import type { InvoiceResponse } from '../services/invoice.js';
import { formatPaise } from './money.js';

export interface PdfOwnerInput {
  name: string;
  email?: string;
  business?: Partial<UserBusiness>;
  bank?: Partial<UserBank>;
}

const PRIMARY = '#2F54EB';
const INK = '#111827';
const MUTED = '#6B7280';
const LINE = '#E5E7EB';
const SURFACE = '#F7F8FA';

function money(paise: number): string {
  return `INR ${formatPaise(paise)}`;
}

function dateLabel(value: string): string {
  return new Date(`${value}T00:00:00.000Z`).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function createInvoicePdf(
  invoice: InvoiceResponse,
  user: PdfOwnerInput,
  stream: NodeJS.WritableStream,
): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const doc = new PDFDocument({
      size: 'A4',
      margin: 0,
      info: {
        Title: `Invoice ${invoice.number}`,
        Author: user.business?.name || user.name,
        Subject: invoice.project || `Invoice ${invoice.number}`,
      },
    });

    const cleanup = () => {
      doc.off('error', onError);
      stream.off('error', onError);
      stream.off('finish', onFinish);
      stream.off('close', onClose);
    };

    const onError = (error: unknown) => {
      if (settled) return;
      settled = true;
      cleanup();
      try {
        doc.unpipe(stream);
      } catch {
        // ignore unpipe failures during error cleanup
      }
      reject(error instanceof Error ? error : new Error(String(error)));
    };

    const onFinish = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };

    const onClose = () => {
      if (settled) return;
      settled = true;
      cleanup();
      try {
        doc.unpipe(stream);
      } catch {
        // ignore unpipe failures during close cleanup
      }
      reject(new Error('PDF output stream closed before completion'));
    };

    doc.on('error', onError);
    stream.on('error', onError);
    stream.on('finish', onFinish);
    stream.on('close', onClose);

    try {
      doc.pipe(stream);

  const pageWidth = 595.28;
  const left = 48;
  const right = pageWidth - 48;
  const contentWidth = right - left;
  let y = 46;

  doc.rect(0, 0, pageWidth, 7).fill(PRIMARY);

  // Slant hairline-outline brand mark (matching invo-favicon.svg, scaled 32 -> 16pt)
  doc.save();
  doc.translate(left, y);
  doc.scale(0.5);
  doc
    .roundedRect(0.8, 0.8, 30.4, 30.4, 6.5)
    .lineWidth(1.6)
    .fillAndStroke('#FFFFFF', '#141413');
  doc
    .moveTo(10, 24.5)
    .lineTo(15.4, 7.5)
    .lineTo(20, 7.5)
    .lineTo(14.6, 24.5)
    .closePath()
    .fill('#141413');
  doc
    .moveTo(18, 24.5)
    .lineTo(21, 15)
    .lineTo(24.6, 15)
    .lineTo(21.6, 24.5)
    .closePath()
    .fill('#2B6B4F');
  doc.restore();

  doc
    .fillColor(PRIMARY)
    .font('Helvetica-Bold')
    .fontSize(12)
    .text('INVO', left + 22, y + 2);
  doc
    .fillColor(MUTED)
    .font('Helvetica')
    .fontSize(8)
    .text('INVOICING WORKSPACE', left, y + 20);

  doc
    .fillColor(INK)
    .font('Helvetica-Bold')
    .fontSize(24)
    .text('INVOICE', 0, y - 2, { align: 'right', width: right });
  doc
    .fillColor(PRIMARY)
    .font('Helvetica-Bold')
    .fontSize(11)
    .text(invoice.number, 0, y + 27, { align: 'right', width: right });

  y = 104;
  doc
    .fillColor(INK)
    .font('Helvetica-Bold')
    .fontSize(14)
    .text(user.business?.name || user.name, left, y);
  y += 19;
  doc.font('Helvetica').fontSize(8.5).fillColor(MUTED);
  const businessLines = [
    user.business?.address,
    user.business?.email || user.email,
    user.business?.phone,
    user.business?.website,
    user.business?.gstin ? `GSTIN ${user.business.gstin}` : '',
  ].filter(Boolean) as string[];
  for (const line of businessLines) {
    doc.text(line, left, y, { width: 230 });
    y += 12;
  }

  const metaX = 350;
  let metaY = 104;
  const meta: Array<[string, string]> = [
    ['Issue date', dateLabel(invoice.issueDate)],
    ['Due date', dateLabel(invoice.dueDate)],
    ['Status', invoice.pastDue ? 'Past due' : invoice.status],
  ];
  for (const [label, value] of meta) {
    doc.fillColor(MUTED).font('Helvetica').fontSize(8).text(label.toUpperCase(), metaX, metaY);
    doc
      .fillColor(INK)
      .font('Helvetica-Bold')
      .fontSize(9)
      .text(value, metaX + 70, metaY - 1, { width: 120, align: 'right' });
    metaY += 17;
  }

  y = Math.max(y, metaY) + 20;
  doc.moveTo(left, y).lineTo(right, y).lineWidth(1).strokeColor(LINE).stroke();
  y += 18;

  const billToTopY = y;
  doc.fillColor(MUTED).font('Helvetica-Bold').fontSize(8).text('BILL TO', left, y);
  y += 13;
  doc.fillColor(INK).font('Helvetica-Bold').fontSize(11).text(invoice.client.name, left, y);
  y += 16;
  doc.font('Helvetica').fontSize(8.5).fillColor(MUTED);
  const clientLines = [
    invoice.client.address,
    invoice.client.email,
    invoice.client.phone,
    invoice.client.gstin ? `GSTIN ${invoice.client.gstin}` : '',
  ].filter(Boolean) as string[];
  for (const line of clientLines) {
    doc.text(line, left, y, { width: 250 });
    y = doc.y + 2;
  }

  if (invoice.project) {
    doc.fillColor(MUTED).font('Helvetica-Bold').fontSize(8).text('PROJECT', 350, billToTopY);
    doc
      .fillColor(INK)
      .font('Helvetica')
      .fontSize(9)
      .text(invoice.project, 350, billToTopY + 13, { width: 190 });
    y = Math.max(y, doc.y + 4);
  }

  y = Math.max(y + 16, 300);
  const columns = [
    { key: 'index', label: '#', x: left, width: 22, align: 'left' as const },
    { key: 'description', label: 'DESCRIPTION', x: left + 22, width: 190, align: 'left' as const },
    { key: 'hsn', label: 'HSN/SAC', x: left + 212, width: 50, align: 'left' as const },
    { key: 'qty', label: 'QTY', x: left + 262, width: 45, align: 'right' as const },
    { key: 'rate', label: 'RATE', x: left + 307, width: 70, align: 'right' as const },
    { key: 'gst', label: 'GST', x: left + 377, width: 36, align: 'right' as const },
    { key: 'amount', label: 'AMOUNT', x: left + 413, width: 86, align: 'right' as const },
  ];

  doc.rect(left, y, contentWidth, 22).fill(SURFACE);
  for (const col of columns) {
    doc
      .fillColor(MUTED)
      .font('Helvetica-Bold')
      .fontSize(7)
      .text(col.label, col.x + 3, y + 8, { width: col.width - 6, align: col.align });
  }
  y += 22;

  invoice.items.forEach((item, index) => {
    if (y > 690) {
      doc.addPage();
      y = 48;
    }
    const rowHeight = 25;
    doc.rect(left, y, contentWidth, rowHeight).strokeColor(LINE).lineWidth(0.5).stroke();
    const lineAmount = Math.round(item.ratePaise * item.quantity);
    const cells: Array<[string, (typeof columns)[number]]> = [
      [String(index + 1), columns[0]!],
      [item.description.slice(0, 62), columns[1]!],
      [item.hsnSac || '—', columns[2]!],
      [String(item.quantity), columns[3]!],
      [money(item.ratePaise), columns[4]!],
      [`${item.gstRate}%`, columns[5]!],
      [money(lineAmount), columns[6]!],
    ];
    for (const [value, col] of cells) {
      doc
        .fillColor(col.key === 'amount' ? INK : MUTED)
        .font(col.key === 'amount' ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(8)
        .text(value, col.x + 3, y + 8, { width: col.width - 6, align: col.align });
    }
    y += rowHeight;
  });

  y += 14;
  const totalsX = 330;
  const totalsWidth = right - totalsX;
  const totalRows: Array<[string, string, boolean?]> = [
    ['Subtotal', money(invoice.subtotalPaise)],
    ...(invoice.gstMode === 'intra'
      ? ([
          ['CGST', money(invoice.cgstPaise)],
          ['SGST', money(invoice.sgstPaise)],
        ] as Array<[string, string]>)
      : invoice.gstMode === 'inter'
        ? ([['IGST', money(invoice.igstPaise)]] as Array<[string, string]>)
        : []),
  ];

  for (const [label, value] of totalRows) {
    doc.fillColor(MUTED).font('Helvetica').fontSize(9).text(label, totalsX, y, { width: 100 });
    doc
      .fillColor(INK)
      .font('Helvetica')
      .fontSize(9)
      .text(value, totalsX + 100, y, { width: totalsWidth - 100, align: 'right' });
    y += 16;
  }

  doc.moveTo(totalsX, y + 2).lineTo(right, y + 2).strokeColor(LINE).stroke();
  y += 11;
  doc
    .fillColor(INK)
    .font('Helvetica-Bold')
    .fontSize(11)
    .text('TOTAL', totalsX, y, { width: 100 });
  doc
    .fillColor(PRIMARY)
    .font('Helvetica-Bold')
    .fontSize(13)
    .text(money(invoice.totalPaise), totalsX + 100, y - 2, {
      width: totalsWidth - 100,
      align: 'right',
    });

  y += 40;
  const bankLines = [
    user.bank?.accountName ? `Account: ${user.bank.accountName}` : '',
    user.bank?.bankName,
    user.bank?.accountNumber ? `A/C: ${user.bank.accountNumber}` : '',
    user.bank?.ifsc ? `IFSC: ${user.bank.ifsc}` : '',
    user.bank?.upiId ? `UPI: ${user.bank.upiId}` : '',
  ].filter(Boolean) as string[];

  if ((invoice.notes || bankLines.length) && y > 670) {
    doc.addPage();
    y = 48;
  }

  const notesTopY = y;
  if (invoice.notes) {
    doc.fillColor(MUTED).font('Helvetica-Bold').fontSize(8).text('NOTES', left, notesTopY);
    doc.fillColor(INK).font('Helvetica').fontSize(8.5).text(invoice.notes, left, notesTopY + 12, {
      width: 300,
      lineGap: 2,
    });
  }

  if (bankLines.length) {
    doc.fillColor(MUTED).font('Helvetica-Bold').fontSize(8).text('PAYMENT DETAILS', 350, notesTopY);
    doc.font('Helvetica').fontSize(8).fillColor(INK);
    let bankY = notesTopY + 12;
    for (const line of bankLines) {
      doc.text(line, 350, bankY, { width: 197 });
      bankY += 11;
    }
  }

  const footerY = 780;
  doc.moveTo(left, footerY).lineTo(right, footerY).strokeColor(LINE).stroke();
  doc
    .fillColor(MUTED)
    .font('Helvetica')
    .fontSize(7.5)
    .text('Generated with Invo · Amounts are stored and calculated in paise.', left, footerY + 10);
  doc
    .fillColor(MUTED)
    .font('Helvetica')
    .fontSize(7.5)
    .text(invoice.number, 0, footerY + 10, { align: 'right', width: right });

      doc.end();
    } catch (error) {
      onError(error);
    }
  });
}
