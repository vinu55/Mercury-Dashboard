export const REPORT_FIELDS = {
  overview: ['enquiryType', 'division', 'jobType', 'partyName', 'signatory', 'clientRef', 'location', 'email', 'phone', 'address', 'website'],
  equipment: ['maker', 'model', 'serialNumber', 'capacity', 'voltage', 'current', 'speed', 'vesselName', 'imoNumber', 'hullNumber', 'shipyard'],
  commercialTerms: ['paymentTerms', 'taxes', 'workingHours', 'overrunRate', 'deliveryTerms', 'validityQualityPacking'],
};
import { LETTERHEAD_CONFIG, getLetterheadConfig } from '../config/letterheadConfig.js';
export const COMPANY_LETTERHEAD = {
  ...LETTERHEAD_CONFIG, subtitle: LETTERHEAD_CONFIG.tagline,
  offices: [LETTERHEAD_CONFIG.puneAddress, LETTERHEAD_CONFIG.gulbargaAddress],
};
export const REPORT_PALETTE = { primary: '#1E3A6D', navy: '#13274B', tint: '#F1F5FB', rule: '#CBD5E1', orange: '#EA580C' };
export const DEFAULT_REPORT_TABLE_COLUMNS = [
  { key: 'itemNo', label: '#' }, { key: 'description', label: 'Required Item / Service' },
  { key: 'qty', label: 'Qty' }, { key: 'unit', label: 'Unit' }, { key: 'unitRate', label: 'Unit Rate' },
  { key: 'currency', label: 'Currency' }, { key: 'notes', label: 'Billing Basis & Admin Notes' },
];
export const DEFAULT_REPORT_SECTION_HEADINGS = {
  overview: 'Enquiry & Party Summary', equipment: 'Equipment & Technical Details',
  scope: 'Required Scope, Quantities & Quoted Rates', commercialTerms: 'Commercial Terms', signatory: 'Authorized Signatory',
};
export const todayReportDate = (date = new Date()) => date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
const nullFields = (keys) => Object.fromEntries(keys.map((key) => [key, null]));

export const emptyAnalysisReport = (masterId = '') => {
  const today = todayReportDate();
  return {
    masterId, reportTitle: 'AI Analysis Report', subjectLine: null,
    createdDate: today, documentDateLabel: 'Quote Date', documentDate: today,
    quoteRef: null, quoteDate: today, status: 'Admin Review',
    overview: nullFields(REPORT_FIELDS.overview), equipment: nullFields(REPORT_FIELDS.equipment),
    items: [], referenceFootnote: null, commercialTerms: nullFields(REPORT_FIELDS.commercialTerms), commercialTermsPoints: [],
    sectionHeadings: { ...DEFAULT_REPORT_SECTION_HEADINGS }, hiddenSections: [], customSections: [],
    tableColumns: DEFAULT_REPORT_TABLE_COLUMNS.map((column) => ({ ...column })),
    signOff: {
      companyLine: 'Mercury Energy Solutions Private Limited', reviewedBy: null,
      status: 'Admin Review', name: 'Bhimreddy Biradar', designation: 'Director', date: today,
      signatureDataUrl: null, includeStamp: false, stampEnabled: false,
    },
  };
};

const nullable = (value) => value === '' || value === undefined ? null : value;
const display = (value) => value === null || value === undefined || value === '' ? 'Not specified' : String(value);
const has = (object, key) => Object.prototype.hasOwnProperty.call(object || {}, key);

export function normalizeAnalysisReport(raw, fallback = {}) {
  if (typeof raw === 'string') return { ...emptyAnalysisReport(fallback.masterId), legacyMarkdown: raw };
  if (!raw || typeof raw !== 'object') raw = {};
  const base = emptyAnalysisReport(fallback.masterId || raw.masterId || '');
  const overview = raw.overview || {
    enquiryType: raw.enquiry_type, division: raw.division, jobType: raw.job_type,
    partyName: raw.company, location: raw.vessel_or_site, email: raw.email, phone: raw.phone,
    clientRef: raw.client_reference,
  };
  const equipment = raw.equipment || Object.fromEntries(REPORT_FIELDS.equipment.map((key) => [key, raw.equipment_details?.[key.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`)]]));
  const items = (Array.isArray(raw.items) ? raw.items : []).map((item, index) => ({
    itemNo: nullable(item.itemNo ?? item.item_number ?? index + 1), description: nullable(item.description || item.item_or_service || fallback.itemService),
    qty: nullable(item.qty ?? item.quantity), unit: nullable(item.unit), unitRate: nullable(item.unitRate ?? item.unit_rate),
    currency: nullable(item.currency), notes: nullable(item.notes ?? item.remarks ?? item.specifications),
    customValues: item.customValues && typeof item.customValues === 'object' ? item.customValues : {},
  }));
  if (!items.length && (fallback.itemService || raw.item_or_service)) items.push({ itemNo: 1, description: nullable(raw.item_or_service || fallback.itemService), qty: null, unit: null, unitRate: null, currency: null, notes: nullable(raw.technical_specs || fallback.specs) });
  const overviewFallback = { partyName: fallback.client, division: fallback.division, jobType: fallback.jobType, location: fallback.vessel, email: fallback.email, phone: fallback.phone, clientRef: fallback.clientReference };
  const termsMap = { paymentTerms: 'payment_terms', taxes: 'taxes', workingHours: 'working_hours', overrunRate: 'overrun_rate', deliveryTerms: 'delivery', validityQualityPacking: 'quality' };
  const legacyTerms = raw.commercialTerms || raw.client_requirements || {};
  const commercialTermsPoints = Array.isArray(raw.commercialTermsPoints)
    ? raw.commercialTermsPoints.map((point) => typeof point === 'string' ? point : String(point?.text || point?.description || point?.value || '')).filter((point) => point.trim())
    : [...Object.entries(legacyTerms).map(([key, value]) => {
      const resolved = value ?? raw.client_requirements?.[termsMap[key] || key];
      if (resolved === null || resolved === undefined || resolved === '') return '';
      const label = key.replace(/_/g, ' ').replace(/[A-Z]/g, (letter) => ` ${letter}`).replace(/^./, (letter) => letter.toUpperCase());
      return `${label}: ${Array.isArray(resolved) ? resolved.join('; ') : resolved}`;
    }), ...(Array.isArray(raw.customRows?.commercialTerms) ? raw.customRows.commercialTerms.map((row) => row?.label && row?.value ? `${row.label}: ${row.value}` : '') : [])].filter(Boolean);
  const oldSignOff = raw.signOff || {};
  const report = {
    masterId: raw.masterId || fallback.masterId || base.masterId,
    reportTitle: has(raw, 'reportTitle') ? raw.reportTitle : base.reportTitle,
    subjectLine: nullable(raw.subjectLine ?? raw.subject_line ?? raw.summary),
    createdDate: has(raw, 'createdDate') ? raw.createdDate : base.createdDate,
    documentDateLabel: has(raw, 'documentDateLabel') ? raw.documentDateLabel : base.documentDateLabel,
    documentDate: has(raw, 'documentDate') ? raw.documentDate : (raw.quoteDate ?? raw.quote_date ?? base.documentDate),
    quoteRef: has(raw, 'quoteRef') ? nullable(raw.quoteRef) : nullable(raw.quote_ref ?? fallback.clientReference),
    quoteDate: has(raw, 'quoteDate') ? raw.quoteDate : (raw.quote_date ?? base.quoteDate),
    status: raw.status === 'Approved' ? 'Approved' : 'Admin Review',
    overview: Object.fromEntries(REPORT_FIELDS.overview.map((key) => [key, has(overview, key) ? nullable(overview[key]) : nullable(overviewFallback[key])])),
    equipment: Object.fromEntries(REPORT_FIELDS.equipment.map((key) => [key, nullable(equipment?.[key])])),
    items, referenceFootnote: nullable(raw.referenceFootnote ?? raw.reference_footnote),
    commercialTerms: Object.fromEntries(REPORT_FIELDS.commercialTerms.map((key) => [key, nullable(raw.commercialTerms?.[key] ?? raw.client_requirements?.[termsMap[key] || key])])),
    commercialTermsPoints,
    signOff: {
      companyLine: has(oldSignOff, 'companyLine') ? oldSignOff.companyLine : base.signOff.companyLine,
      reviewedBy: nullable(oldSignOff.reviewedBy), status: oldSignOff.status || (raw.status === 'Approved' ? 'Approved' : 'Admin Review'),
      name: has(oldSignOff, 'name') ? oldSignOff.name : 'Bhimreddy Biradar', designation: has(oldSignOff, 'designation') ? oldSignOff.designation : 'Director',
      date: has(oldSignOff, 'date') ? oldSignOff.date : base.signOff.date,
      signatureDataUrl: nullable(oldSignOff.signatureDataUrl),
      includeStamp: Boolean(oldSignOff.includeStamp ?? oldSignOff.stampEnabled),
      stampEnabled: Boolean(oldSignOff.includeStamp ?? oldSignOff.stampEnabled),
    },
    customRows: {
      overview: Array.isArray(raw.customRows?.overview) ? raw.customRows.overview : [],
      equipment: Array.isArray(raw.customRows?.equipment) ? raw.customRows.equipment : [],
      commercialTerms: Array.isArray(raw.customRows?.commercialTerms) ? raw.customRows.commercialTerms : [],
    },
    fieldLabels: {
      overview: { ...(raw.fieldLabels?.overview || {}) },
      equipment: { ...(raw.fieldLabels?.equipment || {}) },
      commercialTerms: { ...(raw.fieldLabels?.commercialTerms || {}) },
    },
    hiddenFields: {
      overview: Array.isArray(raw.hiddenFields?.overview) ? raw.hiddenFields.overview : [],
      equipment: Array.isArray(raw.hiddenFields?.equipment) ? raw.hiddenFields.equipment : [],
      commercialTerms: Array.isArray(raw.hiddenFields?.commercialTerms) ? raw.hiddenFields.commercialTerms : [],
    },
    sectionHeadings: { ...DEFAULT_REPORT_SECTION_HEADINGS, ...(raw.sectionHeadings || {}) },
    hiddenSections: Array.isArray(raw.hiddenSections) ? raw.hiddenSections : [],
    customSections: Array.isArray(raw.customSections) ? raw.customSections.map((section, index) => ({ id: section.id || `custom-${index}`, title: section.title || 'Custom Section', rows: Array.isArray(section.rows) ? section.rows : [] })) : [],
    tableColumns: Array.isArray(raw.tableColumns) && raw.tableColumns.length ? raw.tableColumns.map((column, index) => ({ key: column.key || `column-${index}`, label: column.label || 'Column' })) : DEFAULT_REPORT_TABLE_COLUMNS.map((column) => ({ ...column })),
  };
  // Legacy flags are intentionally discarded. Existing markdown remains viewable.
  if (typeof raw.legacyMarkdown === 'string') report.legacyMarkdown = raw.legacyMarkdown;
  if (typeof raw.intake_report_markdown === 'string' && !raw.overview && !raw.items?.length) report.legacyMarkdown = raw.intake_report_markdown;
  return report;
}

export const reportValue = display;
export const reportSummary = (report) => `${display(report?.overview?.partyName)} · ${report?.items?.length || 0} items`;
export const reportToJson = (report) => JSON.stringify(report, null, 2);

export function sanitizeCommercialProposal(input) {
  const report = normalizeAnalysisReport(input);
  const clean = (value) => {
    if (typeof value === 'string') return value.replace(/\bartificial intelligence\b/gi, '').replace(/\bAI\b/gi, '').replace(/\s{2,}/g, ' ').trim();
    if (Array.isArray(value)) return value.map(clean);
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, clean(item)]));
    return value;
  };
  return clean(report);
}

export function reportMetaItems(report) {
  const items = [
    ['Master ID', report.masterId], ['Created Date', report.createdDate],
    [report.documentDateLabel || 'Quote Date', report.documentDate], ['Quote Ref', report.quoteRef],
  ];
  const seen = new Set();
  return items.filter(([label, value]) => {
    const key = String(label || '').trim().toLowerCase();
    if (!value || seen.has(key)) return false;
    seen.add(key); return true;
  }).map(([label, value]) => ({ label, value }));
}

export function reportHtml(report, { letterhead = true, letterheadConfig = null, documentType = 'intake_report', overrides = {} } = {}) {
  const r = documentType === 'proposal' ? sanitizeCommercialProposal(report) : normalizeAnalysisReport(report);
  const company = { ...getLetterheadConfig(), ...(letterheadConfig || {}), ...overrides };
  const offices = [company.puneAddress, company.gulbargaAddress];
  const esc = (v) => display(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fieldRows = (group, data, custom = []) => [...Object.entries(data || {}).filter(([key]) => !r.hiddenFields?.[group]?.includes(key)).map(([key, value]) => [r.fieldLabels?.[group]?.[key] || String(key).replace(/[A-Z]/g, (m) => ` ${m}`).replace(/^./, (m) => m.toUpperCase()), value]), ...custom.map((x) => [x.label, x.value])].map(([k, v]) => `<tr><th>${esc(String(k))}</th><td>${esc(v)}</td></tr>`).join('');
  const sections = [];
  if (!r.hiddenSections.includes('overview')) sections.push(`<h3>1. ${esc(r.sectionHeadings.overview)}</h3><table class="pair"><tbody>${fieldRows('overview', r.overview, r.customRows.overview)}</tbody></table>`);
  if (!r.hiddenSections.includes('equipment')) sections.push(`<h3>2. ${esc(r.sectionHeadings.equipment)}</h3><table class="pair"><tbody>${fieldRows('equipment', r.equipment, r.customRows.equipment)}</tbody></table>`);
  if (!r.hiddenSections.includes('scope')) {
    const columns = r.tableColumns || DEFAULT_REPORT_TABLE_COLUMNS;
    const rows = (r.items || []).map((item) => `<tr>${columns.map((column) => `<td>${esc(['itemNo','description','qty','unit','unitRate','currency','notes'].includes(column.key) ? item[column.key] : item.customValues?.[column.key])}</td>`).join('')}</tr>`).join('');
    sections.push(`<h3>3. ${esc(r.sectionHeadings.scope)}</h3><table><thead><tr>${columns.map((column) => `<th>${esc(column.label)}</th>`).join('')}</tr></thead><tbody>${rows || `<tr><td colspan="${columns.length}">Not specified</td></tr>`}</tbody></table>${r.referenceFootnote ? `<p>${esc(r.referenceFootnote)}</p>` : ''}`);
  }
  r.customSections.forEach((section) => sections.push(`<h3>${esc(section.title)}</h3><table class="pair"><tbody>${section.rows.map((row) => `<tr><th>${esc(row.label)}</th><td>${esc(row.value)}</td></tr>`).join('')}</tbody></table>`));
  if (!r.hiddenSections.includes('commercialTerms')) sections.push(`<h3>4. ${esc(r.sectionHeadings.commercialTerms)}</h3>${r.commercialTermsPoints.length ? `<ul class="commercial-terms-points">${r.commercialTermsPoints.map((point) => `<li>${esc(point)}</li>`).join('')}</ul>` : '<p>No commercial terms specified.</p>'}`);
  if (!r.hiddenSections.includes('signatory')) sections.push(letterhead
    ? `<h3>5. ${esc(r.sectionHeadings.signatory)}</h3><div class="sign"><div>${r.signOff.signatureDataUrl ? `<img class="signature" src="${esc(r.signOff.signatureDataUrl)}">` : '<div class="signature-space"></div>'}<hr>${esc(r.signOff.name)}<br>${esc(r.signOff.designation)}<br>Date: ${esc(r.signOff.date)}</div><div>${(r.signOff.includeStamp ?? r.signOff.stampEnabled) ? '<img class="stamp" src="/Stamp.png" alt="Company Stamp"><div>Company Stamp</div>' : ''}</div></div>`
    : `<h3>5. ${esc(r.sectionHeadings.signatory)}</h3><div>${esc(r.signOff.companyLine)}</div><div>Reviewed by: ${esc(r.signOff.reviewedBy)} · Sign-off status: ${esc(r.signOff.status)}</div><div class="sign"><div>${r.signOff.signatureDataUrl ? `<img class="signature" src="${esc(r.signOff.signatureDataUrl)}">` : '<div class="signature-space"></div>'}<hr>${esc(r.signOff.name)}<br>${esc(r.signOff.designation)}<br>Date: ${esc(r.signOff.date)}</div><div>${(r.signOff.includeStamp ?? r.signOff.stampEnabled) ? '<img class="stamp" src="/Stamp.png">' : ''}</div></div>`);
  const meta = reportMetaItems(r).map(({ label, value }) => `<div><b>${esc(label)}</b><span>${esc(value)}</span></div>`).join('');
  const title = overrides.documentTitle || r.reportTitle || (documentType === 'invoice' ? 'Invoice' : documentType === 'proposal' ? 'AI Proposal' : 'AI Intake Report');
  const titleStrip = `<section class="report-title-strip"><div><b>${esc(title)}</b>${r.subjectLine ? `<span>${esc(r.subjectLine)}</span>` : ''}</div><div class="report-meta">${meta}</div></section>`;
  const oldShell = `<header class="head"><div><img class="logo" src="${esc(company.logoPath)}" alt="Mercury Energy Solutions"><div class="brand">${esc(company.companyName)}</div><div class="sub">${esc(company.tagline)} · ${esc(company.website)}</div><div class="company-contact"><b>${esc(company.phone)}</b> | ${esc(company.email)}<br>${esc(offices[0])}<br>${esc(offices[1])}</div></div><div class="title">${esc(title)}<span>${esc(r.masterId)} · Created: ${esc(r.createdDate)}</span><span>${esc(r.documentDateLabel)}: ${esc(r.documentDate)}</span><span>Quote reference: ${esc(r.quoteRef)}</span><span>Quote date: ${esc(r.quoteDate)}</span></div></header>${r.subjectLine ? `<p><b>Subject:</b> ${esc(r.subjectLine)}</p>` : ''}`;
  const letterHead = `<div class="top-band" style="background:${esc(company.colors.primaryBlue)}"></div><header class="brand-head"><div class="brand-left"><img class="logo" src="${esc(company.logoPath)}" alt="Mercury Energy Solutions"><b>${esc(company.companyName)}</b><span>${esc(company.tagline)}</span></div><div class="brand-right"><b class="website">${esc(company.website)}</b><span>${esc(company.phone)}  |  ${esc(company.email)}</span><span>${esc(offices[0])}</span><span>${esc(offices[1])}</span></div></header><div class="brand-rule" style="border-color:${esc(company.colors.primaryBlue)}"></div>${titleStrip}`;
  const footer = `<footer class="report-footer" style="border-color:${esc(company.colors.primaryBlue)}"><div><span>${esc(company.companyName)} · ${esc(company.phone)} · ${esc(company.email)} · ${esc(company.website)}</span><span>${esc(offices[0])} | ${esc(offices[1])}</span></div><span class="page-number">Page <i></i> of <i></i></span></footer><div class="bottom-band" style="background:${esc(company.colors.primaryBlue)}"></div>`;
  const pageBody = letterhead ? `${letterHead}${sections.join('')}${footer}` : `${oldShell}${sections.join('')}<footer class="report-footer">Mercury Energy Solutions Private Limited · ${esc(COMPANY_LETTERHEAD.phone)} · ${esc(COMPANY_LETTERHEAD.email)}<br>${esc(COMPANY_LETTERHEAD.offices[0])}<br>${esc(COMPANY_LETTERHEAD.offices[1])}</footer>`;
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(r.reportTitle)} ${esc(r.masterId)}</title><style>@page{size:A4;margin:${letterhead ? '10mm 14mm 13mm' : '17mm 16mm 19mm'};${letterhead ? '' : '@bottom-left{content:"Mercury Energy Solutions Private Limited";font:8px Arial;color:#536478}@bottom-right{content:"Page " counter(page) " of " counter(pages);font:8px Arial;color:#536478}'}}*{box-sizing:border-box}body{font:11px Arial,sans-serif;color:#172b45;margin:0}.sheet{max-width:210mm;margin:auto}.top-band{height:9px;background:#1E3A6D;margin:0 -14mm 13px}.brand-head{display:flex;justify-content:space-between;align-items:center;gap:24px;padding:0 0 11px}.brand-left{display:grid;gap:3px;min-width:48%}.logo{display:block;width:auto;max-width:240px;height:64px;object-fit:contain;object-position:left}.brand-left>b{font-size:15px;color:#13274B;white-space:nowrap}.brand-left>span{font-size:9.5px;color:#475569}.brand-right{display:grid;gap:4px;max-width:50%;text-align:right;font-size:9.5px;line-height:1.4;color:#334155}.brand-right>b{color:#13274B}.brand-rule{border-top:2px solid #1E3A6D;margin-bottom:12px}.report-title-strip{display:flex;justify-content:space-between;gap:18px;padding:10px 12px;background:#F1F5FB;border-left:3px solid #1E3A6D;margin-bottom:13px}.report-title-strip>div:first-child{display:grid;align-content:start;gap:5px;min-width:32%}.report-title-strip>div:first-child>b{font-size:14px;color:#13274B}.report-title-strip>div:first-child>span{font-size:10px;color:#334155}.report-meta{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:5px 14px;max-width:65%}.report-meta div{display:grid;gap:2px;min-width:90px}.report-meta b{font-size:8px;color:#475569;text-transform:uppercase;letter-spacing:.04em}.report-meta span{font-size:9px;color:#13274B}.head{display:flex;justify-content:space-between;gap:20px;border-bottom:2px solid #0F233D;padding:0 0 12px;margin-bottom:11px}.brand{font-weight:700;font-size:17px;letter-spacing:.5px}.brand small{display:block;font-size:12px}.sub{font-size:9px;color:#516174;margin-top:5px}.company-contact{margin-top:7px;color:#475467;font-size:8px;line-height:1.45}.title{text-align:right;font-size:12px;font-weight:bold;line-height:1.8}.title span{font-size:10px;font-weight:normal;display:block}h3{font-size:11px;margin:17px 0 7px;color:#13274B;text-transform:uppercase;letter-spacing:.35px}table{width:100%;border-collapse:collapse;font-size:10px}th,td{border:1px solid #CBD5E1;padding:6px;text-align:left;vertical-align:top}thead th{background:#1E3A6D;color:white}tbody tr:nth-child(even){background:#F1F5FB}.pair th{width:22%;background:#F1F5FB;color:#334155}.sign{display:flex;justify-content:space-between;gap:28px;margin-top:10px}.sign>div:first-child{min-width:230px}.signature-space{height:50px}.signature{display:block;max-width:180px;max-height:60px;object-fit:contain}.stamp{width:85px;height:85px;object-fit:contain}.report-footer{display:flex;justify-content:space-between;gap:20px;margin-top:26px;padding:8px 10px;background:#F1F5FB;border-top:2px solid #1E3A6D;color:#334155;font-size:8px;line-height:1.5}.report-footer>div{display:grid;gap:3px}.page-number{white-space:nowrap;align-self:flex-end;color:#13274B}.bottom-band{height:9px;background:#1E3A6D;margin:0 -14mm}.print{position:fixed;top:10px;right:10px}@media print{.print{display:none}.sheet{max-width:none}.page-number i:first-child:after{content:counter(page)}.page-number i:last-child:after{content:counter(pages)}body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}@media(max-width:700px){.brand-head,.report-title-strip{display:grid}.brand-right{text-align:left;max-width:none}.report-meta{max-width:none;justify-content:flex-start}}</style></head><body><button class="print" onclick="window.print()">Save as PDF</button><main class="sheet">${pageBody}</main></body></html>`;
}
