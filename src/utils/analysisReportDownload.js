import JSZip from 'jszip';
import { normalizeAnalysisReport, reportValue, sanitizeCommercialProposal } from './analysisReport.js';
import { getLetterheadConfig } from '../config/letterheadConfig.js';

const xml = (value) => reportValue(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const p = (value, style = '') => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}<w:r><w:t xml:space="preserve">${xml(value)}</w:t></w:r></w:p>`;
const table = (headers, rows, branded = false, colors = {}) => `<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders><w:top w:val="single" w:sz="4" w:color="D8E0E9"/><w:left w:val="single" w:sz="4" w:color="D8E0E9"/><w:bottom w:val="single" w:sz="4" w:color="D8E0E9"/><w:right w:val="single" w:sz="4" w:color="D8E0E9"/><w:insideH w:val="single" w:sz="4" w:color="D8E0E9"/><w:insideV w:val="single" w:sz="4" w:color="D8E0E9"/></w:tblBorders></w:tblPr>${[headers, ...rows].map((row, i) => `<w:tr><w:trPr><w:cantSplit/>${i === 0 ? '<w:tblHeader/>' : ''}</w:trPr>${row.map((cell) => `<w:tc><w:tcPr><w:shd w:fill="${i === 0 ? (branded ? (colors.primaryBlue || '#1E3A6D').slice(1) : '0F233D') : i % 2 === 0 ? (branded ? (colors.softBlue || '#F1F5FB').slice(1) : 'F1F5F9') : 'FFFFFF'}"/></w:tcPr>${p(cell)}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>`;
const fieldRows = (report, group, data, custom = []) => [...Object.entries(data || {}).filter(([key]) => !report.hiddenFields?.[group]?.includes(key)).map(([key, value]) => [report.fieldLabels?.[group]?.[key] || `${key.replace(/[A-Z]/g, (m) => ` ${m}`).replace(/^./, (m) => m.toUpperCase())}`, reportValue(value)]), ...custom.map((r) => [r.label, reportValue(r.value)])];
const getImage = async (src) => { try { const response = await fetch(src); if (!response.ok) return null; return await response.blob(); } catch { return null; } };
const dataUrlBlob = async (url) => { if (!url) return null; try { const response = await fetch(url); const original = await response.blob(); if (!('createImageBitmap' in window)) return original; const bitmap = await createImageBitmap(original); const canvas = document.createElement('canvas'); canvas.width = bitmap.width; canvas.height = bitmap.height; canvas.getContext('2d').drawImage(bitmap, 0, 0); return await new Promise((resolve) => canvas.toBlob(resolve, 'image/png')); } catch { return null; } };
const imageRun = (id, name, cx, cy) => `<w:p><w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="${xml(name)}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="${xml(name)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdImage${id}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;

export async function createAnalysisReportDocxBlob(input, { letterheadConfig = null, documentType = 'intake_report', overrides = {} } = {}) {
  const normalizedReport = documentType === 'proposal' || documentType === 'invoice' ? sanitizeCommercialProposal(input) : normalizeAnalysisReport(input);
  const company = { ...getLetterheadConfig(), ...(letterheadConfig || {}), ...overrides };
  const report = { ...normalizedReport, reportTitle: overrides.documentTitle || normalizedReport.reportTitle || (documentType === 'invoice' ? 'Invoice' : documentType === 'proposal' ? 'AI Proposal' : 'AI Intake Report') };
  const offices = [company.puneAddress, company.gulbargaAddress];
  const brandBlue = company.colors.primaryBlue.replace('#', '');
  const legacyProposal = false;
  const zip = new JSZip();
  const imageAssets = [];
  const logo = await getImage(company.logoPath);
  if (logo) imageAssets.push({ id: 1, name: 'Mercury logo', blob: logo, ext: 'png', width: 2331720, height: 610000 });
  const signature = await dataUrlBlob(report.signOff.signatureDataUrl);
  if (signature) imageAssets.push({ id: 2, name: 'Authorized signature', blob: signature, ext: 'png', width: 1800000, height: 650000 });
  const stamp = (report.signOff.includeStamp ?? report.signOff.stampEnabled) ? await getImage(company.stampPath) : null;
  if (stamp) imageAssets.push({ id: 3, name: 'Company stamp', blob: stamp, ext: 'png', width: 900000, height: 900000 });
  imageAssets.forEach((asset) => zip.file(`word/media/image${asset.id}.${asset.ext}`, asset.blob));
  const imageRels = imageAssets.map((asset) => `<Relationship Id="rIdImage${asset.id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image${asset.id}.${asset.ext}"/>`).join('');
  const reportSections = [];
  if (!report.hiddenSections.includes('overview')) reportSections.push(p(`1. ${report.sectionHeadings.overview}`, 'Heading2'), table(['Field', 'Value'], fieldRows(report, 'overview', report.overview, report.customRows.overview), true, company.colors));
  if (!report.hiddenSections.includes('equipment')) reportSections.push(p(`2. ${report.sectionHeadings.equipment}`, 'Heading2'), table(['Field', 'Value'], fieldRows(report, 'equipment', report.equipment, report.customRows.equipment), true, company.colors));
  if (!report.hiddenSections.includes('scope')) {
    const columns = report.tableColumns || [];
    const rows = report.items?.length ? report.items.map((item) => columns.map((column) => ['itemNo','description','qty','unit','unitRate','currency','notes'].includes(column.key) ? item[column.key] : item.customValues?.[column.key])) : [columns.map(() => 'Not specified')];
    reportSections.push(p(`3. ${report.sectionHeadings.scope}`, 'Heading2'), table(columns.map((column) => column.label), rows, true, company.colors), ...(report.referenceFootnote ? [p(report.referenceFootnote)] : []));
  }
  report.customSections.forEach((section) => reportSections.push(p(section.title, 'Heading2'), table(['Field', 'Value'], section.rows.map((row) => [row.label, row.value]), true, company.colors)));
  if (!report.hiddenSections.includes('commercialTerms')) reportSections.push(p(`4. ${report.sectionHeadings.commercialTerms}`, 'Heading2'), ...(report.commercialTermsPoints.length ? report.commercialTermsPoints.map((point) => p(`• ${point}`)) : [p('No commercial terms specified.')]));
  if (!report.hiddenSections.includes('signatory')) reportSections.push(...(legacyProposal ? [
    p(`5. ${report.sectionHeadings.signatory}`, 'Heading2'), p(report.signOff.companyLine),
    signature ? imageRun(2, 'Authorized signature', 1800000, 650000) : p(' '),
    p(`Reviewed by: ${report.signOff.reviewedBy || 'Not specified'} · Status: ${report.signOff.status}`),
    p(`${report.signOff.name} · ${report.signOff.designation} · Date: ${report.signOff.date}`), ...(stamp ? [imageRun(3, 'Company stamp', 900000, 900000)] : []),
  ] : [
    p(`5. ${report.sectionHeadings.signatory}`, 'Heading2'),
    signature ? imageRun(2, 'Authorized signature', 1800000, 650000) : p(' '), p('____________________________________________'),
    p(`${report.signOff.name} · ${report.signOff.designation} · Date: ${report.signOff.date}`), ...(stamp ? [imageRun(3, 'Company stamp', 900000, 900000), p('Company Stamp')] : []),
  ]));
  const band = (color, orangeEdge = false) => `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="172" w:lineRule="exact"/><w:ind w:left="-907" w:right="-907"/><w:shd w:fill="${color}"/>${orangeEdge ? `<w:pBdr><w:bottom w:val="single" w:sz="12" w:color="${company.colors.accentOrange.slice(1)}"/></w:pBdr>` : ''}</w:pPr><w:r><w:rPr><w:color w:val="${color}"/><w:sz w:val="1"/></w:rPr><w:t> </w:t></w:r></w:p>`;
  const metadata = [['Master ID', report.masterId], ['Created Date', report.createdDate], [report.documentDateLabel || 'Quote Date', report.documentDate], ['Quote Ref', report.quoteRef]]
    .filter(([label, value], index, all) => value && all.findIndex(([other]) => other.toLowerCase() === label.toLowerCase()) === index)
    .map(([label, value]) => p(`${label}: ${value}`)).join('');
  const metadataText = [['Master ID', report.masterId], ['Created Date', report.createdDate], [report.documentDateLabel || 'Quote Date', report.documentDate], ['Quote Ref', report.quoteRef]]
    .filter(([label, value], index, all) => value && all.findIndex(([other]) => other.toLowerCase() === label.toLowerCase()) === index)
    .map(([label, value]) => `${label}: ${value}`).join(' · ');
  const contact = `${company.phone}  |  ${company.email}`;
  const rightParagraph = (value, bold = false) => p(value).replace('<w:p>', '<w:p><w:pPr><w:jc w:val="right"/></w:pPr>').replace('<w:r>', `<w:r>${bold ? '<w:rPr><w:b/><w:color w:val="1E3A6D"/><w:sz w:val="18"/></w:rPr>' : ''}`);
  const letterheadRow = `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders></w:tblPr><w:tr><w:tc><w:tcPr><w:tcW w:w="5000" w:type="dxa"/></w:tcPr>${logo ? imageRun(1, 'Mercury logo', 2331720, 610000) : p(company.companyName)}${p(company.companyName, 'Title')}${p(company.tagline)}</w:tc><w:tc><w:tcPr><w:tcW w:w="5000" w:type="dxa"/></w:tcPr>${rightParagraph(company.website, true)}${rightParagraph(contact)}${offices.map((office) => rightParagraph(office)).join('')}</w:tc></w:tr></w:tbl>`;
  const reportStrip = `<w:p><w:pPr><w:shd w:fill="F1F5FB"/><w:pBdr><w:left w:val="single" w:sz="24" w:color="1E3A6D"/></w:pBdr></w:pPr><w:r><w:rPr><w:b/><w:color w:val="13274B"/><w:sz w:val="24"/></w:rPr><w:t>${xml(report.reportTitle)}</w:t></w:r></w:p>${report.subjectLine ? `<w:p><w:pPr><w:shd w:fill="F1F5FB"/><w:pBdr><w:left w:val="single" w:sz="24" w:color="1E3A6D"/></w:pBdr></w:pPr><w:r><w:t>${xml(report.subjectLine)}</w:t></w:r></w:p>` : ''}<w:p><w:pPr><w:shd w:fill="F1F5FB"/><w:pBdr><w:left w:val="single" w:sz="24" w:color="1E3A6D"/></w:pBdr></w:pPr><w:r><w:t>${xml(metadataText)}</w:t></w:r></w:p>`;
  const content = legacyProposal ? [
    logo ? imageRun(1, 'Mercury logo', 1500000, 400000) : p('MERCURY ENERGY SOLUTIONS', 'Title'),
    p('MERCURY ENERGY SOLUTIONS', 'Title'), p('PRIVATE LIMITED'), p(company.tagline), p(contact),
    ...offices.map((office) => p(office)), p(report.reportTitle, 'Heading1'), p(report.subjectLine),
    p(`Master ID: ${report.masterId} · Created: ${report.createdDate} · ${report.documentDateLabel}: ${report.documentDate} · Quote reference: ${report.quoteRef || 'Not specified'} · Status: ${report.status}`), ...reportSections,
  ].join('') : [
    letterheadRow, p('_______________________________________________________________'), reportStrip,
    ...reportSections, p(`${company.companyName} · ${contact} · ${company.website}`), ...offices.map((office) => p(office)), band(brandBlue),
  ].join('');
  const imageDefaults = imageAssets.length ? '<Default Extension="png" ContentType="image/png"/>' : '';
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${imageDefaults}<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>`);
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${content}<w:sectPr><w:headerReference w:type="default" r:id="rId2"/><w:footerReference w:type="default" r:id="rId3"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="963" w:right="907" w:bottom="963" w:left="907" w:header="500" w:footer="500"/></w:sectPr></w:body></w:document>`);
  zip.file('word/styles.xml', '<?xml version="1.0" encoding="UTF-8"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="20"/><w:color w:val="0F233D"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:rPr><w:b/><w:sz w:val="32"/><w:color w:val="0F233D"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:rPr><w:b/><w:sz w:val="28"/><w:color w:val="0F233D"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:rPr><w:b/><w:sz w:val="22"/><w:color w:val="0F233D"/></w:rPr></w:style></w:styles>');
  zip.file('word/header1.xml', `<?xml version="1.0" encoding="UTF-8"?><w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${legacyProposal ? `<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="8" w:color="0F233D"/></w:pBdr></w:pPr><w:r><w:rPr><w:b/><w:color w:val="0F233D"/></w:rPr><w:t>MERCURY ENERGY SOLUTIONS · ${xml(report.reportTitle).toUpperCase()}</w:t></w:r></w:p>` : band('1E3A6D')}</w:hdr>`);
  zip.file('word/footer1.xml', `<?xml version="1.0" encoding="UTF-8"?><w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${legacyProposal ? '' : `<w:p><w:pPr><w:shd w:fill="F1F5FB"/><w:pBdr><w:top w:val="single" w:sz="12" w:color="1E3A6D"/></w:pBdr></w:pPr><w:r><w:t>${xml(company.companyName)} · ${xml(contact)} · mercuryenergysolutions.com</w:t></w:r></w:p><w:p><w:r><w:t>${xml(offices.join(' | '))}</w:t></w:r></w:p>`}<w:p><w:pPr><w:jc w:val="right"/></w:pPr><w:r><w:rPr><w:color w:val="13274B"/><w:sz w:val="16"/></w:rPr><w:t>Page </w:t></w:r><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r><w:r><w:t> of </w:t></w:r><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> NUMPAGES </w:instrText></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>${legacyProposal ? '' : band('1E3A6D')}</w:ftr>`);
  zip.file('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>${imageRels}</Relationships>`);
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}

export async function downloadAnalysisReportDocx(input, { fileNamePrefix = 'AI_Analysis_Report', ...options } = {}) {
  const blob = await createAnalysisReportDocxBlob(input, options);
  const report = normalizeAnalysisReport(input);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${fileNamePrefix}_${report.masterId}.docx`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return blob;
}

export function openAnalysisReportPdf(report, html) {
  const w = window.open('', '_blank');
  if (!w) throw new Error('Allow pop-ups to print the report as PDF.');
  w.document.open(); w.document.write(html); w.document.close();
  w.document.title = `AI_Analysis_Report_${report.masterId}`;
  w.focus(); setTimeout(() => w.print(), 250);
}
