const BLUE = '#1E3A6D';
const NAVY = '#13274B';
const MUTED = '#526176';
const BORDER = '#CBD5E1';

const money = (value) => `₹${(Number(value) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const safe = (value, fallback = 'Not provided') => String(value ?? '').trim() || fallback;
const amountWords = (value) => {
  const n = Math.floor(Number(value) || 0);
  if (!n) return 'Zero rupees only';
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const underThousand = (num) => {
    const out = [];
    if (num >= 100) { out.push(`${ones[Math.floor(num / 100)]} Hundred`); num %= 100; }
    if (num >= 20) { out.push(tens[Math.floor(num / 10)]); num %= 10; }
    if (num) out.push(ones[num]);
    return out.join(' ');
  };
  const groups = [[10000000, 'Crore'], [100000, 'Lakh'], [1000, 'Thousand']];
  const parts = [];
  let remaining = n;
  groups.forEach(([size, label]) => { const count = Math.floor(remaining / size); if (count) { parts.push(`${underThousand(count)} ${label}`); remaining %= size; } });
  if (remaining) parts.push(underThousand(remaining));
  return `${parts.join(' ')} rupees only`;
};
const wrap = (ctx, text, maxWidth) => {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  words.forEach((word) => {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxWidth) { lines.push(line); line = word; }
    else line = next;
  });
  if (line) lines.push(line);
  return lines;
};

const canvasToPdf = (canvas) => {
  const jpeg = atob(canvas.toDataURL('image/jpeg', 0.94).split(',')[1]);
  const image = new Uint8Array(jpeg.length);
  for (let i = 0; i < jpeg.length; i += 1) image[i] = jpeg.charCodeAt(i);
  const encoder = new TextEncoder();
  const chunks = [];
  const offsets = [0];
  let length = 0;
  const push = (part) => { const bytes = typeof part === 'string' ? encoder.encode(part) : part; chunks.push(bytes); length += bytes.length; };
  push('%PDF-1.4\n%âãÏÓ\n');
  const object = (id, body) => { offsets[id] = length; push(`${id} 0 obj\n${body}\nendobj\n`); };
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  object(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>');
  offsets[4] = length;
  push(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.length} >>\nstream\n`);
  push(image); push('\nendstream\nendobj\n');
  const stream = 'q\n595.28 0 0 841.89 0 0 cm\n/Im0 Do\nQ';
  object(5, `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  const xref = length;
  push(`xref\n0 6\n0000000000 65535 f \n`);
  for (let i = 1; i <= 5; i += 1) push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(chunks, { type: 'application/pdf' });
};

export const createAdvancePaymentPdf = (record = {}, project = {}) => {
  if (typeof document === 'undefined') throw new Error('PDF generation requires a browser canvas.');
  const canvas = document.createElement('canvas');
  canvas.width = 1240; canvas.height = 1754;
  const ctx = canvas.getContext('2d');
  const scale = canvas.width / 794;
  ctx.scale(scale, scale);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 794, 1123);
  ctx.fillStyle = BLUE; ctx.fillRect(0, 0, 794, 10);
  ctx.fillStyle = NAVY; ctx.font = 'bold 20px Arial'; ctx.fillText('MERCURY ENERGY SOLUTION PRIVATE LIMITED', 48, 62);
  ctx.fillStyle = MUTED; ctx.font = '12px Arial';
  ctx.fillText('Marine & Industrial Engineering · mercuryenergysolutions.com', 48, 84);
  ctx.fillText('Gulbarga / Kalaburagi: 1st Floor, Ghanshyam Complex, Gulbarga, Karnataka - 585103, India.', 48, 106);
  ctx.fillText('+91 74836 51445  |  enquiries@mercuryenergysolutions.com', 48, 128);
  ctx.fillText('CIN: U33114KA2025PTC210850', 48, 150);
  ctx.strokeStyle = BLUE; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(48, 168); ctx.lineTo(746, 168); ctx.stroke();
  ctx.fillStyle = NAVY; ctx.font = 'bold 18px Arial'; ctx.fillText('ADVANCE PAYMENT RECEIPT / RECORD', 48, 205);
  const date = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const total = Number(record.totalOrderValue) || 0;
  const advance = Number(record.advanceAmount) || 0;
  const balance = Math.max(0, total - advance);
  const pct = total > 0 ? `${((advance / total) * 100).toFixed(2)}% of order value` : 'Not specified';
  const cols = [48, 395];
  const metadata = [['Master ID', project.id], ['Record Date', date], ['Client Name', project.client], ['Division / Vessel or Site', `${project.division || 'Marine'} / ${project.vessel || project.site || 'Not provided'}`], ['Client PO Ref', project.clientReference || project.referenceNo || 'Not provided'], ['Status', record.advanceStatus === 'received' ? 'Advance Received' : 'Advance Not Received']];
  let y = 235;
  metadata.forEach(([label, value], i) => {
    const x = cols[i % 2]; if (i % 2 === 0 && i) y += 48;
    ctx.fillStyle = MUTED; ctx.font = '11px Arial'; ctx.fillText(label.toUpperCase(), x, y);
    ctx.fillStyle = NAVY; ctx.font = 'bold 13px Arial';
    wrap(ctx, safe(value), 320).slice(0, 2).forEach((line, lineIndex) => ctx.fillText(line, x, y + 20 + lineIndex * 16));
  });
  y += 96;
  const drawTable = (title, rows, top) => {
    ctx.fillStyle = NAVY; ctx.font = 'bold 14px Arial'; ctx.fillText(title, 48, top);
    let cursor = top + 14;
    rows.forEach(([label, value], index) => {
      cursor += 34;
      ctx.fillStyle = index % 2 ? '#fff' : '#F1F5FB'; ctx.fillRect(48, cursor - 22, 698, 34);
      ctx.strokeStyle = BORDER; ctx.lineWidth = 0.5; ctx.strokeRect(48, cursor - 22, 698, 34);
      ctx.fillStyle = MUTED; ctx.font = '12px Arial'; ctx.fillText(label, 60, cursor);
      ctx.fillStyle = NAVY; ctx.font = 'bold 12px Arial'; ctx.textAlign = 'right'; ctx.fillText(value, 734, cursor); ctx.textAlign = 'left';
    });
    return cursor + 34;
  };
  y = drawTable('Payment Summary', [['Total Order Value', money(total)], ['Advance Paid', `${money(advance)} · ${pct}`], ['Balance Remaining', money(balance)], ['Amount in Words', amountWords(advance)]], y);
  y = drawTable('Transaction Details', [['Payment Date', safe(record.paymentDate)], ['Payment Mode', safe(record.paymentMode)], ['UTR / Reference No.', safe(record.referenceNo)], ['Payer / Bank Name', safe(record.bankOrParty)], ['Linked Receipt File', safe(record.receiptFileName || record.receiptName)]], y + 12);
  ctx.fillStyle = NAVY; ctx.font = 'bold 14px Arial'; ctx.fillText('Notes', 48, y + 12);
  ctx.fillStyle = '#24364B'; ctx.font = '12px Arial';
  wrap(ctx, safe(record.notes, 'No additional notes.'), 690).slice(0, 5).forEach((line, index) => ctx.fillText(line, 48, y + 36 + index * 18));
  const signY = Math.min(1000, y + 145);
  ctx.strokeStyle = BORDER; ctx.beginPath(); ctx.moveTo(48, signY); ctx.lineTo(360, signY); ctx.stroke();
  ctx.fillStyle = NAVY; ctx.font = 'bold 12px Arial'; ctx.fillText('For Mercury Energy Solutions Private Limited', 48, signY + 22);
  ctx.fillStyle = MUTED; ctx.font = '11px Arial'; ctx.fillText('Authorized Signatory', 48, signY + 42);
  ctx.fillStyle = BLUE; ctx.fillRect(0, 1113, 794, 10);
  return canvasToPdf(canvas);
};

export const downloadAdvancePaymentPdf = (record, project) => {
  const blob = createAdvancePaymentPdf(record, project);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = `Advance_Payment_${project.id}.pdf`; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const formatAdvanceMoney = money;
export const advanceAmountInWords = amountWords;
