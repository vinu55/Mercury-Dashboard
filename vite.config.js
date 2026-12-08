import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs/promises';
import path from 'node:path';
import JSZip from 'jszip';
import ExcelJS from 'exceljs';

const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_REQUEST_BYTES = 100 * 1024 * 1024;
const MAX_FILES = 20;
const ALLOWED_EXTENSION = /\.(pdf|doc|docx|txt|md|csv|xls|xlsx|png|jpe?g|webp|ppt|pptx)$/i;
const MIME_BY_EXTENSION = {
  pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp',
  txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};
const safeFilename = (name) => path.basename(name || 'uploaded-file').replace(/[^a-zA-Z0-9._ ()-]/g, '_').slice(0, 150) || 'uploaded-file';
const cleanXml = (xml) => xml.replace(/<\/w:p>/g, '\n').replace(/<\/a:p>/g, '\n').replace(/<\/row>/g, '\n').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/\s+/g, ' ').trim();
const OPENAI_DEFAULT_MODELS = ['gpt-6-luna'];
const OPENAI_RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);
const OPENAI_BACKOFF_MS = [1000, 2500];
const OPENAI_REQUEST_TIMEOUT_MS = 60_000;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const normalizeModelName = (value) => String(value || '').trim().replace(/^models\//, '');
const transientOpenAIError = (status, message = '') => OPENAI_RETRYABLE_STATUS.has(Number(status)) || /rate.?limit|fetch failed|failed to fetch|network|ECONNRESET|ETIMEDOUT|ABORT_ERR|AbortError|timed?\s*out|timeout/i.test(String(message));
const responseText = (result) => result?.output_text || result?.output?.flatMap((item) => item.content || []).map((part) => part.text || '').join('').trim() || '';
function convertToResponsesInput(payload = {}) {
  if (typeof payload.input === 'string' || Array.isArray(payload.input)) return payload.input;
  const parts = payload.contents?.flatMap((content) => content.parts || []) || [];
  return [{ role: 'user', content: parts.map((part) => {
    if (part.text) return { type: 'input_text', text: part.text };
    if (part.inline_data) {
      const { mime_type: mime, data } = part.inline_data;
      const uri = `data:${mime};base64,${data}`;
      return mime?.startsWith('image/') ? { type: 'input_image', image_url: uri, detail: 'auto' } : { type: 'input_file', filename: `source.${mime === 'application/pdf' ? 'pdf' : 'bin'}`, file_data: uri };
    }
    return null;
  }).filter(Boolean) }];
}
function parseOpenAIJson(result, label = 'OpenAI') {
  const text = responseText(result);
  if (!text) throw new Error(`${label} returned an empty result.`);
  try {
    const value = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ''));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected a JSON object.');
    return value;
  } catch { throw new Error(`${label} returned invalid JSON.`); }
}

async function persistLocalIntakeAnalysis({ masterId, directoryPath, localFiles, extraction }) {
  const resultFiles = [...localFiles];
  const report = JSON.stringify(extraction.analysis_report || { masterId, legacyMarkdown: extraction.intake_report_markdown || '' }, null, 2);
  const reportName = `AI_Analysis_Report_${masterId}.json`;
  const reportPath = path.join('local-data', 'enquiries', masterId, reportName);
  await fs.writeFile(path.join(directoryPath, reportName), report, 'utf8');
  if (!resultFiles.some((file) => file.isReport)) resultFiles.push({ name: reportName, path: reportPath, size: Buffer.byteLength(report), type: 'application/json', extension: '.json', source: 'Admin', kind: 'AI Analysis Report', isReport: true });
  await fs.writeFile(path.join(directoryPath, 'extracted-fields.json'), JSON.stringify(extraction, null, 2), 'utf8');
  return resultFiles;
}

export async function generateOpenAIWithFallback(apiKey, payload, configuredModels = '') {
  let lastError;
  const models = [...new Set(String(configuredModels || process.env.OPENAI_MODEL_FALLBACKS || process.env.OPENAI_MODEL || OPENAI_DEFAULT_MODELS.join(',')).split(',').map(normalizeModelName).filter(Boolean))];
  for (const model of models) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const response = await fetch('https://api.openai.com/v1/responses', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({ model, input: convertToResponsesInput(payload), store: true, ...(payload.generationConfig?.responseMimeType === 'application/json' ? { text: { format: { type: 'json_object' } } } : {}) }),
          signal: AbortSignal.timeout(OPENAI_REQUEST_TIMEOUT_MS),
        });
        const result = await response.json().catch(() => ({}));
        const message = result?.error?.message || `OpenAI returned HTTP ${response.status}.`;
        if (response.ok && !result?.error) {
          if (!responseText(result)) throw new Error('OpenAI returned an empty result.');
          console.info(`[OpenAI] ${model} succeeded.`);
          return { ...result, _openaiModel: model };
        }
        lastError = Object.assign(new Error(message), { status: response.status });
        if (response.status === 404 || /model .*not found|model_not_found/i.test(message)) break;
        if (!transientOpenAIError(response.status, message)) throw lastError;
        if (attempt < 2) await wait(OPENAI_BACKOFF_MS[attempt]);
      } catch (error) {
        if (error === lastError) throw error;
        const message = error instanceof Error ? error.message : String(error);
        lastError = error instanceof Error ? error : new Error(message);
        if (!transientOpenAIError(lastError.status, message)) throw lastError;
        if (attempt < 2) await wait(OPENAI_BACKOFF_MS[attempt]);
      }
    }
    if (models.indexOf(model) < models.length - 1) console.warn(`[OpenAI] ${model} unavailable; trying the next configured model.`);
  }
  const masterId = payload?.masterId || payload?.project?.masterId || payload?.project?.id;
  const location = masterId ? ` Original files remain saved at local-data/enquiries/${masterId}.` : '';
  const detail = lastError?.message || 'OpenAI is temporarily unavailable.';
  throw new Error(`${detail}${location} Retry the analysis when the connection is available.`);
}


async function readMultipart(req) {
  const contentType = String(req.headers['content-type'] || '');
  const boundaryText = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i)?.slice(1).find(Boolean)?.trim();
  if (!boundaryText) throw new Error('The local intake request did not include a multipart boundary.');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_REQUEST_BYTES) throw new Error('The total upload is over the 100 MB request limit.');
    chunks.push(chunk);
  }
  const body = Buffer.concat(chunks);
  const boundary = Buffer.from(`--${boundaryText}`);
  const files = [];
  const fields = {};
  let cursor = 0;
  while (true) {
    const start = body.indexOf(boundary, cursor);
    if (start < 0) break;
    let partStart = start + boundary.length;
    if (body.subarray(partStart, partStart + 2).toString() === '--') break;
    if (body.subarray(partStart, partStart + 2).toString() === '\r\n') partStart += 2;
    const next = body.indexOf(boundary, partStart);
    if (next < 0) break;
    let partEnd = next;
    if (body.subarray(partEnd - 2, partEnd).toString() === '\r\n') partEnd -= 2;
    const part = body.subarray(partStart, partEnd);
    const headerEnd = part.indexOf(Buffer.from('\r\n\r\n'));
    if (headerEnd >= 0) {
      const headers = part.subarray(0, headerEnd).toString('utf8');
      const content = part.subarray(headerEnd + 4);
      const fieldName = headers.match(/content-disposition:[^\r\n]*\bname="([^"]+)"/i)?.[1];
      const filename = headers.match(/content-disposition:[^\r\n]*\bfilename="([^"]*)"/i)?.[1];
      if (fieldName && filename) {
        files.push({ name: filename, type: headers.match(/content-type:\s*([^\r\n]+)/i)?.[1]?.trim() || '', buffer: content });
      } else if (fieldName) fields[fieldName] = content.toString('utf8');
    }
    cursor = next;
  }
  return { files, fields };
}

async function officeToText(file) {
  const ext = path.extname(file.name).slice(1).toLowerCase();
  if (ext === 'docx' || ext === 'pptx') {
    const zip = await JSZip.loadAsync(file.buffer);
    const matches = Object.entries(zip.files).filter(([entry, value]) => !value.dir && (ext === 'docx'
      ? /^word\/document\.xml$/i.test(entry)
      : /^ppt\/slides\/slide\d+\.xml$/i.test(entry)));
    const pieces = await Promise.all(matches.map(async ([entry, value]) => `${entry}: ${cleanXml(await value.async('text'))}`));
    return pieces.join('\n').slice(0, 40000);
  }
  if (ext === 'xlsx') {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(file.buffer);
    const lines = [];
    workbook.eachSheet((sheet) => {
      lines.push(`Sheet: ${sheet.name}`);
      sheet.eachRow((row) => lines.push(row.values.slice(1).map((cell) => typeof cell === 'object' && cell?.text ? cell.text : String(cell ?? '')).join(' | ')));
    });
    return lines.join('\n').slice(0, 40000);
  }
  if (ext === 'txt' || ext === 'md' || ext === 'csv') return file.buffer.toString('utf8').slice(0, 30000);
  if (ext === 'doc' || ext === 'xls' || ext === 'ppt') return file.buffer.toString('latin1').replace(/[^\x20-\x7e\r\n]+/g, ' ').replace(/[ \t]{2,}/g, ' ').slice(0, 18000);
  return '';
}

function localIntakeApi(openaiApiKey, configuredModels = '') {
  const handler = (req, res, next) => {
    const remoteAddress = req.socket?.remoteAddress || '';
    if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(remoteAddress)) return next();
    if (req.method === 'POST' && req.url?.split('?')[0] === '/api/enquiry/proposal') {
      void (async () => {
        try {
          if (!openaiApiKey) throw new Error('OPENAI_API_KEY is not configured in the project .env file.');
          const chunks = []; let size = 0;
          for await (const chunk of req) { size += chunk.length; if (size > 500_000) throw new Error('Proposal source material exceeds the 500 KB request limit. Remove unusually large notes or files and try again.'); chunks.push(chunk); }
          const input = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
          const project = input.project || {}; const seed = input.analysisReport || {};
          if (!project.id || !project.client) throw new Error('The enquiry must include a Master ID and client before generating a proposal.');
          const prompt = `Prepare a formal client-facing Commercial Proposal issued by Mercury Energy Solution Private Limited. The generated document is a client document: never write the terms "AI" or "artificial intelligence" anywhere in its title, headings, body, footer, or line items. Return valid JSON only using this shape: {reportTitle,subjectLine,masterId,quoteRef,quoteDate,createdDate,documentDateLabel,documentDate,status,overview:{enquiryType,division,jobType,partyName,signatory,clientRef,location,email,phone,address,website},equipment:{maker,model,serialNumber,capacity,voltage,current,speed,vesselName,imoNumber,hullNumber,shipyard},items:[{itemNo,description,qty,unit,unitRate,currency,notes,customValues:{specRef,billingBasis}}],commercialTermsPoints:[string],signOff:{date,name,designation,signatureDataUrl,includeStamp},sectionHeadings,customRows,customSections,tableColumns,hiddenSections,referenceFootnote}. Set reportTitle to "Commercial Proposal", status to "Admin Review", masterId to the supplied ID, createdDate/documentDate/quoteDate/signOff.date to ${JSON.stringify(input.createdDate || '')}, documentDateLabel to "Proposal Date", overview.partyName to the client, overview.division to the named division, overview.jobType to the offering type, overview.location to site/vessel/plant, and subjectLine to a concise client-facing subject. Set sectionHeadings to "Client & Proposal Details", "Scope of Work & Technical Summary", "Proposed Scope & Pricing Schedule", "Commercial Terms & Conditions", and "Authorized Signatory". Use line items with columns #, Item / Service Description, Spec / Ref., Qty, Unit, Rate (INR), Billing Basis. Preserve verified scope, specs, units, quantities, prices, references, client contacts, and commercial points from the saved intake report and source documents. Do not invent prices, quantities, specs, taxes, payment terms, validity, or delivery dates; mark unavailable values null or "To be confirmed". Do not include urgency or internal analysis commentary. Keep signOff name "Bhimreddy Biradar" and designation "Director".\n\nVERIFIED ENQUIRY AND STORED SOURCE DOCUMENT TEXT / NOTES / LINKS:\n${JSON.stringify(project)}\n\nSAVED AND ADMIN-EDITED INTAKE REPORT:\n${JSON.stringify(seed)}`;
          const result = await generateOpenAIWithFallback(openaiApiKey, { contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json' } }, configuredModels);
          const proposal = parseOpenAIJson(result, 'Commercial Proposal');
          res.statusCode = 200; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify({ success: true, proposal }));
        } catch (error) { console.error('Commercial proposal generation failed:', error); res.statusCode = error?.status || 500; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify({ success: false, error: error instanceof Error ? error.message : 'AI Proposal generation failed.' })); }
      })();
      return;
    }
    if (req.method === 'POST' && req.url?.split('?')[0] === '/api/enquiry/proforma') {
      void (async () => {
        try {
          if (!openaiApiKey) throw new Error('OPENAI_API_KEY is not configured in the project .env file.');
          const chunks = []; let size = 0;
          for await (const chunk of req) { size += chunk.length; if (size > 350_000) throw new Error('Invoice source exceeds the request limit.'); chunks.push(chunk); }
          const input = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
          const project = input.project || {};
          const prompt = `Prepare a formal editable Proforma Invoice issued by Mercury Energy Solution Private Limited. Return valid JSON only using the supplied AnalysisReport-shaped fields: reportTitle,subjectLine,masterId,quoteRef,quoteDate,createdDate,documentDateLabel,documentDate,status,overview,equipment,items,commercialTermsPoints,signOff,sectionHeadings,customRows,customSections,tableColumns,hiddenSections,referenceFootnote. Title Proforma Invoice, status Approved, date fields ${JSON.stringify(input.createdDate || '')}, documentDateLabel Invoice Date, section headings Client & Invoice Details; Equipment & Technical Details; Invoice Scope & Pricing Schedule; Payment Terms & Conditions; Authorized Signatory. Use supplied approved proposal, intake report and enquiry details. Never mention AI/artificial intelligence or urgency. Never invent amounts, quantities, taxes, payment terms or bank data: leave missing values null / To be confirmed. Set signatory Bhimreddy Biradar, Director, and date to supplied date. Preserve proposal pricing and scope when present.\nENQUIRY DATA:\n${JSON.stringify(project)}\nAPPROVED PROPOSAL / INTAKE:\n${JSON.stringify(input.source || {})}`;
          const result = await generateOpenAIWithFallback(openaiApiKey, { contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json' } }, configuredModels);
          const report = parseOpenAIJson(result, 'Proforma Invoice');
          res.statusCode = 200; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify({ success: true, report }));
        } catch (error) { console.error('Proforma Invoice generation failed:', error); res.statusCode = error?.status || 500; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify({ success: false, error: error instanceof Error ? error.message : 'Proforma Invoice generation failed.' })); }
      })();
      return;
    }
    if (req.method === 'POST' && req.url?.split('?')[0] === '/api/enquiry/advance-receipt') {
      void (async () => {
        try {
          if (!openaiApiKey) throw new Error('OPENAI_API_KEY is not configured. Enter the payment details manually.');
          const { files } = await readMultipart(req);
          const file = files[0];
          if (!file || files.length !== 1) throw new Error('Upload one payment receipt image or PDF.');
          if (file.buffer.length > MAX_FILE_BYTES) throw new Error('The receipt is larger than 20 MB.');
          if (!(file.type === 'application/pdf' || /^image\/(png|jpeg|webp)$/i.test(file.type))) throw new Error('Receipt extraction supports PDF, PNG, JPEG, or WebP files.');
          const prompt = `Extract only payment facts visible on this client advance receipt. Return one JSON object with totalOrderValue, advanceAmount, paymentDate (YYYY-MM-DD if clear), paymentMode (one of UPI, NEFT, RTGS, IMPS, Bank Transfer, Cheque, Cash or null), referenceNo, bankOrParty, notes. Use numeric amounts without currency symbols. Use null for any value not clearly shown. Do not infer the order total from the receipt. The result must be reviewed by an administrator before saving.`;
          const result = await generateOpenAIWithFallback(openaiApiKey, { contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: file.type, data: file.buffer.toString('base64') } }] }], generationConfig: { responseMimeType: 'application/json' } }, configuredModels);
          const fields = parseOpenAIJson(result, 'Advance receipt extraction');
          res.statusCode = 200; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify({ success: true, fields }));
        } catch (error) { console.warn('Advance receipt extraction failed; manual entry remains available:', error); res.statusCode = 200; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify({ success: false, error: error instanceof Error ? error.message : 'Receipt extraction failed.' })); }
      })();
      return;
    }
    if (req.method === 'POST' && req.url?.split('?')[0] === '/api/vendors/purchase-order-data') {
      void (async () => {
        try {
          if (!openaiApiKey) throw new Error('OPENAI_API_KEY is not configured in the project .env file.');
          const chunks = []; let size = 0;
          for await (const chunk of req) { size += chunk.length; if (size > 160_000) throw new Error('Purchase Order source details are too large.'); chunks.push(chunk); }
          const input = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
          const project = input.project || {}; const vendor = input.vendor || {};
          if (!project.id || !vendor.name) throw new Error('A project and selected vendor are required.');
          const prompt = `Create structured JSON for a binding Vendor PURCHASE ORDER, not an RFQ. Return only a JSON object with {poNumber,date,currency,vendor:{name,contactPerson,address,referenceNo,referenceDate,phone,email},context:{masterId,site,equipment,maker,serialNumber},items:[{serialNo,itemNo,description,qty,unit,unitPrice,unpriced}],paymentTerms,shippingTerms,deliveryTime,terms:[string],signOff:{name,designation}}. Use the supplied defaultPO and date. Use only known facts. Never invent quantity, price, vendor address, reference, or delivery commitment. Use unitPrice 0 and unpriced true when supplier price is not present. Include item codes exactly as given; normalize obvious description OCR errors such as DISEL to DIESEL, PLAG to PLUG, SCKT to SOCKET without changing item codes. Copy pricing only from supplier/vendor quote sources, never from client proposal, client price, customer commercial terms, or client invoice. Don't include the client's own commercial terms or pricing in this PO. Keep currency among INR, USD, EUR, SGD. Terms should be a list of 13 concise legal clauses covering acceptance, specifications, new/unused/defect-free/asbestos-free materials with declaration, inspection, non-conformance, delivery schedule, packing, required documents, 12-month warranty, 0.5% weekly delay damages capped at 5%, fixed prices, cancellation, and Karnataka India jurisdiction. Don't include blanks made from underscores. If an unknown value is unavoidable use an empty string or 'To be agreed' sparingly. Preserve these vendor and project fields exactly where supplied.\n\nDEFAULT PO: ${JSON.stringify(input.defaults)}\n\nENQUIRY SCOPE AND TECHNICAL FACTS (no customer pricing/terms): ${JSON.stringify(input.scope)}\n\nSUPPLIER QUOTE SOURCES ONLY: ${JSON.stringify(input.vendorSources)}\n\nSELECTED VENDOR: ${JSON.stringify(vendor)}`;
          const result = await generateOpenAIWithFallback(openaiApiKey, { contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json' } }, configuredModels);
          const data = parseOpenAIJson(result, 'Vendor Purchase Order');
          res.statusCode = 200; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify({ success: true, data, model: result._openaiModel }));
        } catch (error) { res.statusCode = error?.status || 400; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify({ success: false, error: error instanceof Error ? error.message : 'Purchase Order generation failed.' })); }
      })();
      return;
    }
    if (req.method === 'POST' && req.url?.split('?')[0] === '/api/vendors/purchase-order') {
      void (async () => {
        try {
          if (!openaiApiKey) throw new Error('OPENAI_API_KEY is not configured in the project .env file.');
          const chunks = []; let size = 0;
          for await (const chunk of req) { size += chunk.length; if (size > 200_000) throw new Error('Purchase Order request is too large.'); chunks.push(chunk); }
          const input = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
          const project = input.project || {}; const vendor = input.vendor || {};
          if (!project.id || !vendor.name) throw new Error('A project and confirmed vendor are required.');
          const prompt = `Draft a formal editable Vendor Purchase Order in clean Markdown for Mercury Energy Solution Private Limited. This is an official company document addressed to the confirmed vendor. Never mention AI or artificial intelligence. Start with a minimal letterhead containing: Mercury Energy Solution Private Limited; Marine & Industrial Engineering; mercuryenergysolutions.com; +91 74836 51445 | enquiries@mercuryenergysolutions.com; Pune: Office No. 529, 5th Floor, A-Wing, Gera’s Imperium Gateway, Pune, Maharashtra - 411034, India.; Gulbarga: 1st Floor, Ghanshyam Complex, Gulbarga, Karnataka - 585103, India.; CIN: U33114KA2025PTC210850. Include title PURCHASE ORDER, a blank PO number, today's date, Master ID, client and site/vessel, vendor name and available contact details. Add an itemized table with item number, item/service description, specifications/reference, quantity, unit, rate (INR), amount, and billing basis. Preserve known requirements and commercial terms from the enquiry; leave unknowns blank or To be confirmed and do not invent price, quantity, tax, specification, or delivery date. Add editable shipping/delivery and commercial terms, and a sign-off area with authorized signature, date, company stamp, plus vendor acceptance/signature/date. Keep a crisp professional hierarchy and concise language. Return only the PO document in Markdown.\n\nPROJECT:\n${JSON.stringify(project)}\n\nCONFIRMED VENDOR:\n${JSON.stringify(vendor)}`;
          const result = await generateOpenAIWithFallback(openaiApiKey, { contents: [{ parts: [{ text: prompt }] }] }, configuredModels);
          const content = responseText(result);
          if (!content) throw new Error('AI returned an empty Purchase Order.');
          res.statusCode = 200; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify({ success: true, content, model: result._openaiModel }));
        } catch (error) { res.statusCode = 400; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify({ success: false, error: error instanceof Error ? error.message : 'Purchase Order generation failed.' })); }
      })();
      return;
    }
    if (req.method === 'POST' && req.url?.split('?')[0] === '/api/vendors/proposal') {
      void (async () => {
        try {
          if (!openaiApiKey) throw new Error('OPENAI_API_KEY is not configured in the project .env file.');
          const chunks = []; let size = 0;
          for await (const chunk of req) { size += chunk.length; if (size > 200_000) throw new Error('Vendor proposal request is too large.'); chunks.push(chunk); }
          const input = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
          const project = input.project || {}; const vendor = input.vendor || {};
          if (!project.id || !vendor.name) throw new Error('A project and selected vendor are required.');
          const prompt = `Prepare an editable vendor request for quotation / proposal in Markdown for Mercury Energy Solutions. Use only these verified facts and leave unknown details as blank placeholders. Do not invent prices, quantities, dates, delivery terms, tax, or specifications. Include project and vendor contact details, exact enquiry scope, parts/service and client technical specs. Preserve every supplied line item, part/drawing number, requested quantity, unit, maker and model. Include a response table with blank cells for technical compliance, unit price, total, lead time, warranty, and payment terms. End with clearly blank vendor signature and company stamp spaces. Return Markdown only.\n\nPROJECT:\n${JSON.stringify(project)}\n\nVENDOR:\n${JSON.stringify(vendor)}`;
          const result = await generateOpenAIWithFallback(openaiApiKey, { contents: [{ parts: [{ text: prompt }] }] }, configuredModels);
          const content = responseText(result);
          if (!content) throw new Error('AI returned an empty vendor proposal.');
          res.statusCode = 200; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify({ success: true, content }));
        } catch (error) { res.statusCode = 400; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify({ success: false, error: error instanceof Error ? error.message : 'Vendor proposal generation failed.' })); }
      })();
      return;
    }
    if (req.method === 'POST' && req.url?.split('?')[0] === '/api/execution/report') {
      void (async () => {
        try {
          if (!openaiApiKey) throw new Error('OPENAI_API_KEY is not configured in the project .env file.');
          const chunks = []; let size = 0;
          for await (const chunk of req) { size += chunk.length; if (size > 200_000) throw new Error('Execution report request is too large.'); chunks.push(chunk); }
          const input = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
          const project = input.project || {};
          if (!project.id) throw new Error('A Marine project is required to generate an execution report.');
          const prompt = `Write a concise, professional internal Payment & Execution Report for Mercury Energy Solutions in Markdown. Summarize verified project facts, fulfillment, assigned vendors and order/confirmation state, client and vendor totals/paid/due, travel costs, payment channels and notes, and attached technical/inspection documents. Clearly call out missing or unreconciled information. Do not invent dates, costs, payment terms, outcomes, or technical facts.

PROJECT DATA:
${JSON.stringify(project)}`;
          const result = await generateOpenAIWithFallback(openaiApiKey, { contents: [{ parts: [{ text: prompt }] }] }, configuredModels);
          const content = responseText(result);
          if (!content) throw new Error('AI returned an empty execution report.');
          res.statusCode = 200; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify({ success: true, content }));
        } catch (error) { res.statusCode = 400; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify({ success: false, error: error instanceof Error ? error.message : 'Execution report generation failed.' })); }
      })();
      return;
    }
    if (req.method === 'POST' && req.url?.split('?')[0] === '/api/case-study/qa') {
      void (async () => {
        try {
          if (!openaiApiKey) throw new Error('The enquiry assistant is not configured.');
          const chunks = []; let size = 0;
          for await (const chunk of req) { size += chunk.length; if (size > 100_000) throw new Error('Enquiry context is too large.'); chunks.push(chunk); }
          const input = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
          const project = input.project || {}; const question = String(input.question || '').trim();
          if (!project.id || !question) throw new Error('Select an enquiry and enter a question.');
          const prompt = `Answer the administrator's question using only the saved data for this single completed enquiry. Do not infer or invent missing values. Cite relevant stage dates, payment amounts/statuses, document names, or activity entries when present. If the record does not contain the answer, say so plainly. Keep the response concise and specific.\n\nQUESTION:\n${question}\n\nSAVED ENQUIRY RECORD:\n${JSON.stringify(project)}`;
          const result = await generateOpenAIWithFallback(openaiApiKey, { contents: [{ parts: [{ text: prompt }] }] }, configuredModels);
          const answer = responseText(result);
          if (!answer) throw new Error('The assistant returned an empty answer.');
          res.statusCode = 200; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify({ success: true, answer }));
        } catch (error) { res.statusCode = 400; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify({ success: false, error: error instanceof Error ? error.message : 'Enquiry Q&A failed.' })); }
      })();
      return;
    }
    if (req.method === 'POST' && req.url?.split('?')[0] === '/api/vendors/extract') {
      void (async () => {
        try {
          if (!openaiApiKey) throw new Error('OPENAI_API_KEY is not configured in the project .env file.');
          const { files, fields } = await readMultipart(req);
          if (files.length > 8) throw new Error('Add no more than 8 vendor files at a time.');
          const sourceParts = [];
          for (const file of files) {
            if (!ALLOWED_EXTENSION.test(file.name)) throw new Error(`${file.name} is not a supported vendor document type.`);
            if (file.buffer.length > MAX_FILE_BYTES) throw new Error(`${file.name} is larger than 20 MB.`);
            const ext = path.extname(file.name).slice(1).toLowerCase();
            const mime = file.type || MIME_BY_EXTENSION[ext] || 'application/octet-stream';
            const text = await officeToText(file);
            if (text) sourceParts.push({ text: `Vendor source document (${safeFilename(file.name)}):\n${text}` });
            else if (['pdf', 'png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
              sourceParts.push({ text: `Read this vendor profile, business card or capability document and extract factual vendor details (${safeFilename(file.name)}).` });
              sourceParts.push({ inline_data: { mime_type: mime, data: file.buffer.toString('base64') } });
            }
          }
          const pastedText = String(fields.text || '').trim().slice(0, 30000);
          if (pastedText) sourceParts.push({ text: `Admin supplied vendor information:\n${pastedText}` });
          let sourceUrls = [];
          try { sourceUrls = JSON.parse(fields.urls || '[]'); } catch { throw new Error('Vendor source links could not be read.'); }
          if (!Array.isArray(sourceUrls)) sourceUrls = [];
          if (String(fields.url || '').trim()) sourceUrls.push(String(fields.url).trim());
          sourceUrls = [...new Set(sourceUrls.map((url) => String(url || '').trim()).filter(Boolean))];
          if (sourceUrls.length > 10) throw new Error('Add no more than 10 vendor links at a time.');
          for (const sourceUrl of sourceUrls) {
            let parsed;
            try { parsed = new URL(sourceUrl); } catch { throw new Error(`Enter a valid vendor website link: ${sourceUrl}`); }
            if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') throw new Error('Vendor links must use HTTP or HTTPS.');
            const host = parsed.hostname.toLowerCase();
            const privateHost = host === 'localhost' || host.endsWith('.local') || host === '::1' || /^10\./.test(host) || /^127\./.test(host) || /^192\.168\./.test(host) || /^169\.254\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host);
            if (privateHost) throw new Error('Private network links cannot be used as vendor sources.');
            const page = await fetch(parsed, { redirect: 'manual', signal: AbortSignal.timeout(8000), headers: { accept: 'text/html,text/plain' } });
            if (!page.ok || page.status >= 300) throw new Error(`Could not read vendor page (HTTP ${page.status}).`);
            const pageText = (await page.text()).slice(0, 80000).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').slice(0, 20000);
            sourceParts.push({ text: `Vendor website ${sourceUrl}:\n${pageText}` });
          }
          if (!sourceParts.length) throw new Error('Paste vendor details, add a file, or enter a vendor website link first.');
          const prompt = `Extract one vendor profile from the provided source materials. Use only explicitly supported details; leave missing fields empty and do not invent. Normalize capabilities only to these categories when supported: Manpower, Service, Product / Spare Parts Supply. Return valid JSON only with keys name, contact_person, phone, email, location, capabilities (array), brands, notes.`;
          const result = await generateOpenAIWithFallback(openaiApiKey, { contents: [{ parts: [{ text: prompt }, ...sourceParts] }], generationConfig: { responseMimeType: 'application/json' } }, configuredModels);
          const profile = parseOpenAIJson(result, 'Vendor extraction');
          res.statusCode = 200; res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ success: true, profile, sourceUrls }));
        } catch (error) {
          res.statusCode = 400; res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ success: false, error: error instanceof Error ? error.message : 'Vendor extraction failed.' }));
        }
      })();
      return;
    }
    if (['GET', 'DELETE'].includes(req.method) && req.url?.split('?')[0] === '/api/intake/file') {
      void (async () => {
        try {
          const rawPath = new URL(req.url, 'http://localhost').searchParams.get('path') || '';
          const root = path.resolve(process.cwd(), 'local-data');
          const requested = path.resolve(process.cwd(), rawPath);
          if (!requested.startsWith(`${root}${path.sep}`)) throw new Error('Invalid local document path.');
          if (req.method === 'DELETE') {
            await fs.rm(requested, { force: true });
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ success: true }));
            return;
          }
          const stat = await fs.stat(requested);
          if (!stat.isFile()) throw new Error('Local document not found.');
          res.statusCode = 200;
          res.setHeader('Content-Type', MIME_BY_EXTENSION[path.extname(requested).slice(1).toLowerCase()] || 'application/octet-stream');
          res.setHeader('Content-Length', stat.size);
          res.setHeader('Content-Disposition', `attachment; filename="${safeFilename(path.basename(requested))}"`);
          const stream = (await import('node:fs')).createReadStream(requested);
          stream.on('error', () => { if (!res.headersSent) res.statusCode = 500; res.end(); });
          stream.pipe(res);
        } catch (error) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: error instanceof Error ? error.message : 'Local file not found.' }));
        }
      })();
      return;
    }
    if (req.method === 'POST' && req.url?.split('?')[0] === '/api/intake/retry') {
      void (async () => {
        let masterId = '';
        try {
          if (!openaiApiKey) throw new Error('OPENAI_API_KEY is not configured in the project .env file.');
          const chunks = []; let size = 0;
          for await (const chunk of req) { size += chunk.length; if (size > 100_000) throw new Error('Retry request is too large.'); chunks.push(chunk); }
          masterId = String(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}').master_id || '').trim().toUpperCase();
          if (!/^ME-[A-Z0-9-]{6,32}$/.test(masterId)) throw new Error('A valid Master ID is required to retry saved source files.');
          const directoryPath = path.join(process.cwd(), 'local-data', 'enquiries', masterId);
          const [manifestText, prompt] = await Promise.all([
            fs.readFile(path.join(directoryPath, 'analysis-sources.json'), 'utf8'),
            fs.readFile(path.join(directoryPath, 'analysis-prompt.txt'), 'utf8'),
          ]);
          const localFiles = JSON.parse(manifestText);
          if (!Array.isArray(localFiles) || !localFiles.length) throw new Error('No saved source files were found for this enquiry.');
          const parts = [];
          for (const source of localFiles) {
            const root = path.resolve(process.cwd(), 'local-data');
            const sourcePath = path.resolve(process.cwd(), source.path || '');
            if (!sourcePath.startsWith(`${root}${path.sep}`)) throw new Error('A saved source path is invalid.');
            const buffer = await fs.readFile(sourcePath);
            const ext = path.extname(source.name).slice(1).toLowerCase();
            if (['txt', 'md', 'csv'].includes(ext)) {
              const label = source.kind === 'Enquiry note' ? 'Admin enquiry note' : 'Document text';
              parts.push({ text: `${label} (${source.name}):\n${buffer.toString('utf8').slice(0, 30000)}` });
            } else if (['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx'].includes(ext)) {
              const text = await officeToText({ name: source.name, buffer, type: source.type });
              parts.push({ text: `Extracted office document content (${source.name}):\n${text || 'No readable text could be extracted from this file.'}` });
            } else if (/^(pdf|png|jpe?g|webp)$/.includes(ext)) {
              parts.push({ text: `Read this client enquiry document and extract its factual details (${source.name}).` });
              parts.push({ inline_data: { mime_type: source.type || MIME_BY_EXTENSION[ext] || 'application/octet-stream', data: buffer.toString('base64') } });
            } else parts.push({ text: `Saved source document ${source.name}.` });
          }
          const result = await generateOpenAIWithFallback(openaiApiKey, { contents: [{ parts: [{ text: prompt }, ...parts] }], generationConfig: { responseMimeType: 'application/json' } }, configuredModels);
          const extraction = parseOpenAIJson(result, 'AI Intake Report');
          const savedFiles = await persistLocalIntakeAnalysis({ masterId, directoryPath, localFiles, extraction });
          res.statusCode = 200; res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ success: true, masterId, directoryPath, localFiles: savedFiles, extraction: { ...extraction, analysis_report: extraction.analysis_report || { masterId, legacyMarkdown: extraction.intake_report_markdown || '' }, intake_report_markdown: extraction.intake_report_markdown || '' } }));
        } catch (error) {
          console.error(`[OpenAI] Saved intake retry failed for ${masterId || 'unknown Master ID'}:`, error);
          res.statusCode = 500; res.setHeader('Content-Type', 'application/json; charset=utf-8');
          const directoryPath = masterId ? path.join(process.cwd(), 'local-data', 'enquiries', masterId) : '';
          const detail = error instanceof Error ? error.message : 'Saved intake retry failed.';
          let retryAvailable = false;
          if (directoryPath) {
            try {
              const sources = JSON.parse(await fs.readFile(path.join(directoryPath, 'analysis-sources.json'), 'utf8'));
              retryAvailable = Array.isArray(sources) && sources.length > 0;
            } catch { retryAvailable = false; }
          }
          const preservation = retryAvailable ? ` Original files remain preserved at local-data/enquiries/${masterId}. You can retry AI Analysis again without re-uploading.` : '';
          res.end(JSON.stringify({ success: false, error: `${detail}${preservation}`, masterId, directoryPath, retryAvailable }));
        }
      })();
      return;
    }
    if (req.method !== 'POST' || req.url?.split('?')[0] !== '/api/intake/analyze') return next();
    void (async () => {
      let localFiles = [];
      let directoryPath = '';
      let masterId = '';
      let retryReady = false;
      try {
        const { files, fields } = await readMultipart(req);
        let vendorProfiles = [];

try {
  vendorProfiles = JSON.parse(fields.vendor_profiles || '[]');
} catch {
  throw new Error('Vendor profiles could not be read.');
}

if (!Array.isArray(vendorProfiles)) {
  vendorProfiles = [];
}

vendorProfiles = vendorProfiles
  .filter((vendor) => vendor?.id && vendor?.name)
  .slice(0, 100)
  .map((vendor) => ({
    id: String(vendor.id),
    name: String(vendor.name),
    capabilities: Array.isArray(vendor.capabilities)
      ? vendor.capabilities.map(String)
      : [],
    brands: String(vendor.brands || ''),
    location: String(vendor.location || ''),
    notes: String(vendor.notes || ''),
  }));
        masterId = String(fields.master_id || '').trim().toUpperCase();
        if (!/^ME-[A-Z0-9-]{6,32}$/.test(masterId)) throw new Error('A valid enquiry Master ID is required.');
        if (files.length > MAX_FILES) throw new Error(`Add no more than ${MAX_FILES} files at a time.`);
        if (!files.length && !String(fields.text_notes || '').trim()) throw new Error('Add a document or text note first.');
        for (const file of files) {
          if (!ALLOWED_EXTENSION.test(file.name)) throw new Error(`${file.name} is not a supported document type.`);
          if (file.buffer.length > MAX_FILE_BYTES) throw new Error(`${file.name} is larger than 20 MB.`);
        }

        directoryPath = path.join(process.cwd(), 'local-data', 'enquiries', masterId);
        const documentsPath = path.join(directoryPath, 'documents');
        await fs.rm(documentsPath, { recursive: true, force: true });
        await Promise.all([`Intake_Report_${masterId}.md`, 'extracted-fields.json'].map((name) => fs.rm(path.join(directoryPath, name), { force: true })));
        await fs.mkdir(documentsPath, { recursive: true });
        const sourceParts = [];
        const analysisParts = [];
        for (let index = 0; index < files.length; index += 1) {
          const file = files[index];
          const name = safeFilename(file.name);
          const targetName = `${String(index + 1).padStart(2, '0')}_${name}`;
          const relativePath = path.join('local-data', 'enquiries', masterId, 'documents', targetName);
          await fs.writeFile(path.join(documentsPath, targetName), file.buffer);
          const ext = path.extname(name).slice(1).toLowerCase();
          const mimeType = file.type || MIME_BY_EXTENSION[ext] || 'application/octet-stream';
          const extractedText = await officeToText(file);
          const record = { name, path: relativePath, size: file.buffer.length, type: mimeType, extension: `.${ext}`, source: 'Admin', kind: 'Client enquiry document', textExtract: extractedText };
          sourceParts.push(record);
          if (extractedText) analysisParts.push({ text: `Document text (${name}):\n${extractedText}` });
          else if (['pdf', 'png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
            analysisParts.push({ text: `Read this client enquiry document and extract its factual details (${name}).` });
            analysisParts.push({ inline_data: { mime_type: mimeType, data: file.buffer.toString('base64') } });
          } else analysisParts.push({ text: `Source document ${name} is stored locally. Some legacy binary content could not be decoded; do not infer details from its filename.` });
        }
        let textNotes = [];
        try { textNotes = JSON.parse(fields.text_notes || '[]'); } catch { throw new Error('The queued text notes could not be read.'); }
        for (let index = 0; index < textNotes.length; index += 1) {
          const note = String(textNotes[index] || '').trim();
          if (!note) continue;
          const name = `Enquiry_Note_${String(index + 1).padStart(2, '0')}.txt`;
          const relativePath = path.join('local-data', 'enquiries', masterId, 'documents', name);
          await fs.writeFile(path.join(documentsPath, name), note, 'utf8');
          sourceParts.push({ name, path: relativePath, size: Buffer.byteLength(note), type: 'text/plain', extension: '.txt', source: 'Admin', kind: 'Enquiry note' });
          analysisParts.push({ text: `Admin enquiry note (${name}):\n${note.slice(0, 20000)}` });
        }
        localFiles = sourceParts;
        if (!openaiApiKey) throw new Error('OPENAI_API_KEY is not configured in the project .env file.');

        

const prompt = `You are the enquiry document analyst for Mercury Energy Solutions.

Analyse all attached documents, images and text notes together. Extract only information supported by the sources. Never invent details. Preserve original part descriptions, quantities, units, references and technical terminology.

Return exactly one valid JSON object using this structure:

{
  "enquiry_type": "Customer Enquiry | Supplier Quotation | General Enquiry",
  "company": "",
  "vessel_or_site": "",
  "email": "",
  "phone": "",
  "client_reference": "",
  "division": "Marine | Land | Bioenergy | Solar | Other",
  "division_other": "",
  "job_type": "Services | Products | Spare Parts | Other",
  "item_or_service": "",
  "urgency": "Normal | High | Urgent",
  "summary": "",
  "equipment_details": {
    "maker": "",
    "model": "",
    "serial_number": "",
    "vessel_name": "",
    "imo_number": "",
    "hull_number": "",
    "shipyard": ""
  },
  "items": [
    {
      "item_number": 1,
      "description": "",
      "maker": "",
      "model": "",
      "part_number": "",
      "drawing_number": "",
      "specifications": "",
      "quantity": "",
      "unit": "",
      "quality_requested": "",
      "remarks": ""
    }
  ],
  "client_requirements": {
    "price": "",
    "delivery": "",
    "quality": "",
    "packing": "",
    "payment_terms": "",
    "other_requirements": []
  },
  "technical_specs": "",
  "source_documents": [],
"vendor_recommendations": [
  {
    "vendor_id": "",
    "reason": "",
    "confidence": "High | Medium | Low"
  }
]
,
  "analysis_report": {
    "masterId": "${masterId}", "quoteRef": null, "quoteDate": null, "status": "Admin Review",
    "reportTitle": "AI Analysis Report", "subjectLine": null, "createdDate": null, "documentDateLabel": "Quote Date", "documentDate": null,
    "overview": {"enquiryType": null,"division": null,"jobType": null,"partyName": null,"signatory": null,"clientRef": null,"location": null,"email": null,"phone": null,"address": null,"website": null},
    "equipment": {"maker": null,"model": null,"serialNumber": null,"capacity": null,"voltage": null,"current": null,"speed": null,"vesselName": null,"imoNumber": null,"hullNumber": null,"shipyard": null},
    "items": [{"itemNo": null,"description": null,"qty": null,"unit": null,"unitRate": null,"currency": null,"notes": null}],
    "commercialTermsPoints": [],
    "referenceFootnote": null, "signOff": {"companyLine": "Mercury Energy Solutions Private Limited","reviewedBy": null,"status": "Admin Review","name": "Bhimreddy Biradar","designation": "Director","date": null,"signatureDataUrl": null,"stampEnabled": false}
  }
}
9. VENDOR RECOMMENDATIONS
- Match the enquiry against the supplied saved vendor profiles.
- Use only vendor IDs present in the supplied vendor list.
- Recommend vendors based on capabilities, brands, location and technical requirements.
- Return multiple suitable vendors when appropriate.
- Never invent vendor names or IDs.
- Do not recommend inactive vendors.
- If no suitable vendor exists, return an empty array.
- Include a short factual reason and confidence level for each recommendation.

EXTRACTION RULES:

1. CLIENT AND CONTACT DETAILS
- Extract company, vessel/site, client reference, email and one primary phone number.
- Do not extract Contact Person or Fax.
- Do not combine multiple phone numbers. Select the primary business contact number when clearly identifiable. Otherwise leave blank.

2. DIVISION
Choose exactly one:
- Marine: ships, vessels, marine boilers and marine equipment.
- Land: industrial boilers and land-based equipment.
- Bioenergy: biomass, biofuel and bioenergy.
- Solar: solar energy and solar equipment.
- Other: anything not covered above.
If Other is selected, populate division_other with the source-supported description.
Never use Spare Parts as a division.

3. JOB TYPE
Classify as Services, Products, Spare Parts or Other based on the actual enquiry.

4. ITEM SCHEDULE
- Extract every requested item separately.
- Never combine different items into one row.
- Preserve the source's original item numbering where available.
- Capture description, maker, model, part number, drawing number, specifications, quantity and unit.
- Extract quality_requested only when the client specifies Genuine, OEM, Copy or another quality standard.
- Do not confuse a part number with a drawing number.
- Leave unavailable values empty.
- Do not invent quantities, units, models or part numbers.

5. CLIENT REQUIREMENTS
Capture all requirements stated by the client, including:
- Price or quotation requirements.
- Delivery terms or delivery time.
- Quality requirements (Genuine / OEM / Copy).
- Packing dimensions and weight.
- Payment terms.
- Other specific instructions.
Do not assume a requirement was requested just because it is common in business. In analysis_report.commercialTermsPoints, return each supported term as its own concise point, never a label/value row object.

6. EQUIPMENT DETAILS
Extract available maker, model, serial number, vessel, IMO, hull and shipyard details. Leave unknown fields empty.

7. IMAGES AND TEXT ENQUIRIES
Read supplied images, scanned documents and pasted text. Extract visible and readable details only. If a value cannot be read confidently, leave it blank.

REPORT FORMATTING:

9. VENDOR RECOMMENDATIONS
- Use only the vendor profiles supplied below.
- Recommend vendors only when their saved capabilities, brands, location or notes are relevant to the enquiry.
- Match the vendor's capabilities to the actual job type and requested scope.
- Prefer relevant technical/brand experience over a broad or generic capability match.
- Return the exact vendor ID from the supplied profiles. Never create, modify or guess a vendor ID or vendor name.
- Do not recommend inactive or unsuitable vendors.
- Return at most 1 best-fit vendor, or an empty array if no suitable profile exists.
- Give a concise reason supported by the vendor profile and enquiry.
- Confidence must be High, Medium or Low.
- If no suitable vendor is found, return an empty vendor_recommendations array.
- Never treat a recommendation as a confirmed vendor assignment.

SAVED VENDOR PROFILES:
${JSON.stringify(vendorProfiles)}

Return analysis_report as the structured JSON document above. Use null for every unspecified scalar (including quantity, duration, rate, and currency); Keep the report overview limited to the defined fields. createdDate and signOff.date will be filled by the application, so return null for them. Never invent values. Return valid JSON only, without Markdown fences.`;

        await fs.writeFile(path.join(directoryPath, 'analysis-prompt.txt'), prompt, 'utf8');
        await fs.writeFile(path.join(directoryPath, 'analysis-sources.json'), JSON.stringify(sourceParts, null, 2), 'utf8');
        retryReady = true;
        const result = await generateOpenAIWithFallback(openaiApiKey, { contents: [{ parts: [{ text: prompt }, ...analysisParts] }], generationConfig: { responseMimeType: 'application/json' } }, configuredModels);
        let extraction;
        try { extraction = parseOpenAIJson(result, 'AI Intake Report'); }
        catch (error) { throw new Error(`${error.message} Your original files have still been saved locally.`); }
        localFiles = await persistLocalIntakeAnalysis({ masterId, directoryPath, localFiles, extraction });
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ success: true, masterId, directoryPath, localFiles, extraction: { ...extraction, analysis_report: extraction.analysis_report || { masterId, legacyMarkdown: extraction.intake_report_markdown || '' }, intake_report_markdown: extraction.intake_report_markdown || '' } }));
      } catch (error) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        const detail = error instanceof Error ? error.message : 'Local AI intake failed.';
        const preservation = retryReady && masterId ? ` Original files remain preserved at local-data/enquiries/${masterId}. Use Retry AI Analysis to try again without re-uploading.` : '';
        res.end(JSON.stringify({ success: false, error: `${detail}${preservation}`, masterId, directoryPath, localFiles, retryAvailable: retryReady }));
      }
    })();
  };
  return {
    name: 'mercury-local-ai-intake',
    configureServer(server) { server.middlewares.use(handler); },
    configurePreviewServer(server) { server.middlewares.use(handler); },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return { plugins: [react(), localIntakeApi(env.OPENAI_API_KEY, env.OPENAI_MODEL_FALLBACKS || env.OPENAI_MODEL || '')] };
});
