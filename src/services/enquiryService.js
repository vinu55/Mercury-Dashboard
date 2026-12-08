import { supabase } from '../supabase.js';
import { mapEnquiry } from '../utils/enquiryHelpers.js';
import { isLegacyMarineTestEnquiry } from '../marineWorkflowUtils.js';
import { normalizeAnalysisReport } from '../utils/analysisReport.js';
import { createAnalysisReportDocxBlob } from '../utils/analysisReportDownload.js';
import { createAdvancePaymentPdf } from '../utils/advancePaymentPdf.js';
import { createVendorPurchaseOrderPdf } from '../utils/vendorPurchaseOrder.js';

// Fetch enquiries
export const fetchEnquiries = async () => {
  const { data, error } = await supabase
    .from('enquiries')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw error;

  const ids = (data || []).map((item) => item.document_id).filter(Boolean);
  const enquiryTags = (data || []).map((item) => `enquiry:${item.id}`);
  const [linkedResult, taggedResult] = await Promise.all([
    ids.length ? supabase.from('documents').select('id,file_name,file_path,extracted_text,category,summary,tags,created_at').in('id', ids) : Promise.resolve({ data: [], error: null }),
    enquiryTags.length ? supabase.from('documents').select('id,file_name,file_path,extracted_text,category,summary,tags,created_at').overlaps('tags', enquiryTags) : Promise.resolve({ data: [], error: null }),
  ]);
  const docsResult = linkedResult.error ? linkedResult : taggedResult.error ? taggedResult : { data: [...(linkedResult.data || []), ...(taggedResult.data || [])], error: null };
  if (docsResult.error) throw docsResult.error;
  const docs = new Map((docsResult.data || []).map((doc) => [doc.id, doc]));
  return (data || [])
    .map((item) => {
      const row = mapEnquiry(item);
      const reportDocument = docs.get(item.document_id);
      const enquiryDocuments = [...docs.values()].filter((doc) => doc.tags?.includes(`enquiry:${item.id}`));
      // Older records often link the original upload through document_id but
      // do not have enquiry tags. Include that real document instead of
      // creating the non-viewable "Uploaded source enquiry" placeholder.
      if (reportDocument && !/(AI_Analysis_Report|AI_Intake_Report|Intake_Report)/i.test(reportDocument.file_name || '') && !enquiryDocuments.some((doc) => doc.id === reportDocument.id)) {
        enquiryDocuments.push(reportDocument);
      }
      const proposalDocument = enquiryDocuments.find((doc) => /(?:AI|Commercial)_Proposal/i.test(doc.file_name || '') || /commercial proposal/i.test(doc.category || '') || doc.tags?.includes('document:commercial-proposal'));
      if (proposalDocument) {
        try {
          const savedProposal = JSON.parse(proposalDocument.extracted_text || '{}');
          row.aiProposal = savedProposal?.recordType === 'mercury-ai-proposal-v1' || savedProposal?.recordType === 'mercury-commercial-proposal-v1' ? savedProposal.proposal : savedProposal;
          row.proposalStatus = row.proposalStatus || savedProposal?.proposalStatus || '';
          row.aiProposalDocumentId = proposalDocument.id;
        } catch { row.legacyAiProposal = proposalDocument.extracted_text || ''; }
      }
      row.projectDocuments = enquiryDocuments.map((doc) => {
        const path = doc.file_path || '';
        const isLocalPath = /(^|[\\/])local-data[\\/]/.test(path);
        const savedText = doc.extracted_text || '';
        const linkMatch = savedText.match(/(?:Source link:\s*)?(https?:\/\/\S+)/i);
        const isSavedLink = Boolean(linkMatch) && (/link/i.test(doc.file_name || '') || /link/i.test(doc.summary || ''));
        const isSavedNote = /note/i.test(`${doc.summary || ''} ${doc.file_name || ''}`);
        const isSavedProposal = /(?:AI|Commercial)_Proposal/i.test(doc.file_name || '') || /commercial proposal/i.test(doc.category || '') || doc.tags?.includes('document:commercial-proposal');
        const isProforma = /proforma.invoice/i.test(`${doc.file_name || ''} ${doc.category || ''}`) || doc.tags?.includes('document:proforma-invoice');
        const isAdvanceRecord = /advance.payment.record/i.test(doc.category || '') || doc.tags?.includes('document:advance-payment-record');
        const isAdvanceReceipt = /advance.receipt/i.test(doc.category || '') || doc.tags?.includes('document:advance-receipt');
        const isClientPo = /client[\s._-]*(?:(?:purchase[\s._-]*)?order|po)/i.test(`${doc.category || ''} ${doc.file_name || ''}`) || doc.tags?.includes('document:client-po');
        const isVendorPo = /purchase[-\s._]*order/i.test(doc.category || '') || doc.tags?.includes('document:purchase-order');
        const extension = (doc.file_name || '').split('.').pop()?.toLowerCase();
        const mime = ({ pdf: 'application/pdf', txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })[extension] || 'application/octet-stream';
        let savedContent = savedText;
        try { savedContent = JSON.parse(savedText); } catch { /* normal text attachment */ }
        return { id: `intake-document-${doc.id}`, dbDocumentId: doc.id, name: isAdvanceRecord ? `Advance_Payment_${row.id}.pdf` : doc.file_name, kind: isProforma ? 'Proforma Invoice' : isSavedProposal ? 'Commercial Proposal' : isAdvanceRecord ? 'Advance Payment Record' : isAdvanceReceipt ? 'Advance Payment Receipt' : isClientPo ? 'Client Purchase Order' : isVendorPo ? 'Purchase Order' : isSavedLink ? 'Saved link' : isSavedNote ? 'Admin note' : 'Uploaded source enquiry', source: isSavedProposal || isProforma || isVendorPo ? 'Company' : 'Admin', stage: 0, stageName: 'Documents', date: row.date, uploadedAt: doc.created_at, type: isAdvanceRecord || (isVendorPo && extension === 'pdf') ? 'application/pdf' : isSavedLink ? 'text/uri-list' : !path ? 'text/plain' : mime, extension: isAdvanceRecord ? '.pdf' : extension ? `.${extension}` : '', localPath: isLocalPath ? path : null, storageKey: path && !isLocalPath ? path : null, externalUrl: isSavedLink ? linkMatch[1].replace(/[).,]+$/, '') : null, textExtract: savedText, content: savedText, isProposal: isSavedProposal, isProforma, isAdvanceRecord, isAdvanceReceipt, isClientPo, isVendorPo, vendorPoData: savedContent?.recordType === 'mercury-vendor-purchase-order-v1' ? savedContent.vendorPoData : null, vendorPoVendor: savedContent?.recordType === 'mercury-vendor-purchase-order-v1' ? savedContent.vendor : null, advanceRecord: savedContent?.recordType === 'mercury-advance-payment-v1' ? savedContent.record : null, proformaReport: savedContent?.recordType === 'mercury-proforma-invoice-v1' ? savedContent.report : null };
      });
      const proformaDoc = row.projectDocuments.find((doc) => doc.isProforma);
      const advanceRecordDoc = row.projectDocuments.find((doc) => doc.isAdvanceRecord);
      const poDoc = row.projectDocuments.find((doc) => doc.isClientPo);
      if (proformaDoc) { row.proformaInvoice = proformaDoc.proformaReport; row.proformaInvoiceDocumentId = proformaDoc.dbDocumentId; }
      if (advanceRecordDoc) {
        try {
          const parsed = JSON.parse(advanceRecordDoc.textExtract || '{}');
          if (parsed.recordType === 'mercury-advance-payment-v1') {
            if (!Object.keys(row.advanceDetails || {}).length) row.advanceDetails = parsed.record || {};
            row.advanceStatus = row.advanceStatus || parsed.record?.advanceStatus || '';
            row.commercialStatus = row.commercialStatus || (parsed.record?.advanceStatus === 'received' ? 'Advance Received' : '');
          }
        } catch { /* keep mapped column values */ }
      }
      if (poDoc) row.clientPoDocumentId = poDoc.dbDocumentId;
      if (reportDocument && /(AI_Analysis_Report|AI_Intake_Report|Intake_Report)/i.test(reportDocument.file_name || '')) {
        try {
          const saved = JSON.parse(reportDocument.extracted_text || '{}');
          if (saved?.recordType === 'mercury-intake-report-v1') {
            row.analysisReport = normalizeAnalysisReport(saved.analysisReport || {}, { masterId: row.id });
            row.intakeSources = saved.intakeSources || { uploadedFiles: [], pastedText: null, sourceLinks: [] };
          } else {
            row.analysisReport = normalizeAnalysisReport(saved, { masterId: row.id });
          }
        }
        catch { row.legacyAnalysisReport = reportDocument.extracted_text || ''; }
        row.analysisReportDocumentId = reportDocument.id;
      }
      return row;
    })
    .filter((row) => !isLegacyMarineTestEnquiry(row));
};

export const updateAnalysisReport = async (documentId, report, intakeSources, enquiryId) => {
  let existingSources = { uploadedFiles: [], pastedText: null, sourceLinks: [] };
  if (documentId) {
    const { data: current, error: fetchError } = await supabase.from('documents').select('extracted_text').eq('id', documentId).maybeSingle();
    if (fetchError) throw fetchError;
    try { const parsed = JSON.parse(current?.extracted_text || '{}'); existingSources = parsed?.recordType === 'mercury-intake-report-v1' ? parsed.intakeSources || existingSources : existingSources; } catch { /* legacy report */ }
  }
  const payload = { recordType: 'mercury-intake-report-v1', analysisReport: report, intakeSources: intakeSources || existingSources };
  const values = { file_name: `AI_Analysis_Report_${report.masterId}.json`, category: 'AI Analysis Report', extracted_text: JSON.stringify(payload, null, 2), summary: `AI analysis report · ${report.masterId}`, processing_status: 'completed', ...(enquiryId ? { tags: [`enquiry:${enquiryId}`, `master:${report.masterId}`] } : {}) };
  if (documentId) {
    const { data: updated, error } = await supabase.from('documents').update(values).eq('id', documentId).select('id').maybeSingle();
    if (error) throw error;
    if (updated?.id) return updated.id;
  }
  if (!enquiryId) throw new Error('This enquiry is missing its database link; the AI Intake Report cannot be saved.');
  const { data, error } = await supabase.from('documents').insert(values).select('id').single();
  if (error) throw error;
  return data.id;
};

export const saveEnquiryProposal = async ({ enquiryId, masterId, documentId, proposal, proposalStatus = 'Pending' }) => {
  if (!enquiryId) throw new Error('This enquiry is missing its database link. Refresh and try again.');
  const payload = { recordType: 'mercury-commercial-proposal-v1', proposal, proposalStatus };
  let fileName = `Commercial_Proposal_${masterId}.docx`;
  let existingDocumentId = documentId || null;
  let previousStoragePath = null;
  if (existingDocumentId) {
    const { data: existing, error: lookupError } = await supabase.from('documents').select('file_name,file_path').eq('id', existingDocumentId).maybeSingle();
    if (lookupError) throw lookupError;
    if (existing?.file_name) fileName = existing.file_name;
    previousStoragePath = existing?.file_path || null;
  } else {
    const { data: existingProposal, error: lookupError } = await supabase.from('documents')
      .select('id,file_name,file_path')
      .contains('tags', [`enquiry:${enquiryId}`, 'document:commercial-proposal'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (lookupError) throw lookupError;
    existingDocumentId = existingProposal?.id || null;
    previousStoragePath = existingProposal?.file_path || null;
    if (existingProposal?.file_name) fileName = existingProposal.file_name;
  }
  const safeFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `enquiry-intake/${enquiryId}/${crypto.randomUUID()}-${safeFileName}`;
  const docxBlob = await createAnalysisReportDocxBlob(proposal, { documentType: 'proposal', overrides: { documentTitle: 'Commercial Proposal' } });
  const { error: uploadError } = await supabase.storage.from('mercury-documents').upload(storagePath, docxBlob, {
    contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    upsert: false,
  });
  if (uploadError) throw uploadError;
  const values = { file_name: fileName, file_path: storagePath, category: 'Commercial Proposal', summary: `Approved commercial proposal · ${masterId}`, extracted_text: JSON.stringify(payload, null, 2), tags: [`enquiry:${enquiryId}`, `master:${masterId}`, 'document:commercial-proposal'], processing_status: 'completed' };
  let savedDocumentId;
  try {
    if (existingDocumentId) {
      const { data: updated, error } = await supabase.from('documents').update(values).eq('id', existingDocumentId).select('id').maybeSingle();
      if (error) throw error;
      savedDocumentId = updated?.id || null;
    }
    if (!savedDocumentId) {
      const { data, error } = await supabase.from('documents').insert(values).select('id').single();
      if (error) throw error;
      savedDocumentId = data.id;
    }
  } catch (error) {
    await supabase.storage.from('mercury-documents').remove([storagePath]);
    throw error;
  }
  if (previousStoragePath && previousStoragePath !== storagePath) {
    await supabase.storage.from('mercury-documents').remove([previousStoragePath]);
  }
  return savedDocumentId;
};

export const deleteEnquiryProposal = async ({ enquiryId, documentId }) => {
  let query = supabase.from('documents').select('id,file_path');
  if (documentId) query = query.eq('id', documentId);
  else if (enquiryId) query = query.contains('tags', [`enquiry:${enquiryId}`, 'document:commercial-proposal']);
  else return;
  const { data, error: lookupError } = await query;
  if (lookupError) throw lookupError;
  const docs = data || [];
  const paths = docs.map((doc) => doc.file_path).filter(Boolean);
  if (paths.length) {
    const { error } = await supabase.storage.from('mercury-documents').remove(paths);
    if (error) throw error;
  }
  const ids = docs.map((doc) => doc.id);
  if (ids.length) {
    const { error } = await supabase.from('documents').delete().in('id', ids);
    if (error) throw error;
  }
};

export const saveEnquiryProforma = async ({ enquiryId, masterId, documentId, report }) => {
  if (!enquiryId) throw new Error('This enquiry is missing its database link.');
  const payload = { recordType: 'mercury-proforma-invoice-v1', report, status: 'Approved' };
  const fileName = `Proforma_Invoice_${masterId}.docx`;
  let existingId = documentId || null;
  let oldPath = null;
  if (!existingId) {
    const { data, error } = await supabase.from('documents').select('id,file_path').contains('tags', [`enquiry:${enquiryId}`, 'document:proforma-invoice']).limit(1).maybeSingle();
    if (error) throw error;
    existingId = data?.id || null;
    oldPath = data?.file_path || null;
  } else {
    const { data, error } = await supabase.from('documents').select('file_path').eq('id', existingId).maybeSingle();
    if (error) throw error;
    oldPath = data?.file_path || null;
  }
  const storagePath = `enquiry-intake/${enquiryId}/${crypto.randomUUID()}-${fileName}`;
  const blob = await createAnalysisReportDocxBlob(report, { documentType: 'invoice', overrides: { documentTitle: 'Proforma Invoice' } });
  const { error: uploadError } = await supabase.storage.from('mercury-documents').upload(storagePath, blob, { contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  if (uploadError) throw uploadError;
  const values = { file_name: fileName, file_path: storagePath, category: 'Proforma Invoice', summary: `Proforma Invoice · ${masterId}`, extracted_text: JSON.stringify(payload), tags: [`enquiry:${enquiryId}`, `master:${masterId}`, 'document:proforma-invoice'], processing_status: 'completed' };
  try {
    if (existingId) {
      const { data, error } = await supabase.from('documents').update(values).eq('id', existingId).select('id').maybeSingle();
      if (error) throw error;
      if (data?.id) existingId = data.id;
    }
    if (!existingId) {
      const { data, error } = await supabase.from('documents').insert(values).select('id').single();
      if (error) throw error;
      existingId = data.id;
    }
  } catch (error) {
    await supabase.storage.from('mercury-documents').remove([storagePath]);
    throw error;
  }
  if (oldPath && oldPath !== storagePath) await supabase.storage.from('mercury-documents').remove([oldPath]);
  return existingId;
};

export const uploadEnquiryIntakeSources = async ({ enquiryId, masterId, files = [], extractedTexts = {}, summaries = {}, categories = {} }) => {
  const uploaded = [];
  for (const file of files) {
    const storagePath = `enquiry-intake/${enquiryId}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const { error: uploadError } = await supabase.storage.from('mercury-documents').upload(storagePath, file, { contentType: file.type || 'application/octet-stream', upsert: false });
    if (uploadError) throw uploadError;
    const extractedText = extractedTexts[file.name] || null;
    const { data: doc, error: docError } = await supabase.from('documents').insert({ file_name: file.name, file_path: storagePath, category: categories[file.name] || 'intake-source', summary: summaries[file.name] || `Enquiry attachment · ${masterId}`, tags: [`enquiry:${enquiryId}`, `master:${masterId}`], processing_status: 'completed', extracted_text: extractedText }).select('id').single();
    if (docError) { await supabase.storage.from('mercury-documents').remove([storagePath]); throw docError; }
    uploaded.push({ name: file.name, storagePath, dbDocumentId: doc.id, mimeType: file.type || 'application/octet-stream', size: file.size || 0, extractedText });
  }
  return uploaded;
};

export const createEnquiryTextAttachment = async ({ enquiryId, masterId, name, text, kind = 'Admin note' }) => {
  if (!enquiryId || !text?.trim()) throw new Error('Add text before saving this enquiry attachment.');
  const fileName = (name?.trim() || `${kind.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.txt`).replace(/[\\/:*?"<>|]/g, '_');
  const file = new File([text.trim()], fileName, { type: kind === 'Saved link' ? 'text/uri-list' : 'text/plain' });
  const category = kind === 'Purchase Order' ? 'purchase-order' : 'enquiry-attachment';
  const [saved] = await uploadEnquiryIntakeSources({ enquiryId, masterId, files: [file], extractedTexts: { [fileName]: text.trim() }, summaries: { [fileName]: `${kind} · ${masterId}` }, categories: { [fileName]: category } });
  return { id: `text-${saved.dbDocumentId}`, dbDocumentId: saved.dbDocumentId, storageKey: saved.storagePath, name: fileName, kind, source: 'Admin', stage: 0, stageName: 'Documents', date: new Date().toISOString().slice(0, 10), uploadedAt: new Date().toISOString(), type: kind === 'Saved link' ? 'text/uri-list' : 'text/plain', extension: '.txt', size: file.size, content: text.trim(), textExtract: text.trim(), externalUrl: kind === 'Saved link' ? text.trim() : null };
};

export const saveEnquiryAdvance = async ({ enquiryId, advanceStatus, advanceDetails, commercialStatus }) => {
  if (!enquiryId) throw new Error('This enquiry is missing its database link. Refresh and try again.');
  const values = {
    advance_status: advanceStatus || '',
    advance_details: advanceDetails || {},
    ...(commercialStatus !== undefined ? { commercial_status: commercialStatus || null } : {}),
  };
  const { error } = await supabase.from('enquiries').update(values).eq('id', enquiryId);
  if (error && /advance_(status|details)|commercial_status|schema cache|column/i.test(error.message || '')) {
    console.warn('Advance fields are stored in the enquiry workflow and document record until the optional enquiry columns are available.', error.message);
    return false;
  }
  if (error) throw error;
  return true;
};

export const saveEnquiryAdvanceRecord = async ({ enquiryId, masterId, documentId, record, project = {} }) => {
  if (!enquiryId) throw new Error('This enquiry is missing its database link.');
  const fileName = `Advance_Payment_${masterId}.pdf`;
  const storagePath = `enquiry-intake/${enquiryId}/${crypto.randomUUID()}-${fileName}`;
  const blob = createAdvancePaymentPdf(record, { ...project, id: masterId });
  const { error: uploadError } = await supabase.storage.from('mercury-documents').upload(storagePath, blob, { contentType: 'application/pdf' });
  if (uploadError) throw uploadError;
  const values = {
    file_name: fileName, file_path: storagePath, category: 'Advance Payment Record',
    summary: `Client advance payment · ${masterId}`,
    extracted_text: JSON.stringify({ recordType: 'mercury-advance-payment-v1', record: { ...record, masterId } }),
    tags: [`enquiry:${enquiryId}`, `master:${masterId}`, 'document:advance-payment-record'], processing_status: 'completed',
  };
  try {
    if (documentId) {
      const { data: previous, error: lookupError } = await supabase.from('documents').select('file_path').eq('id', documentId).maybeSingle();
      if (lookupError) throw lookupError;
      const { data, error } = await supabase.from('documents').update(values).eq('id', documentId).select('id').maybeSingle();
      if (error) throw error;
      if (data?.id) {
        if (previous?.file_path && previous.file_path !== storagePath) await supabase.storage.from('mercury-documents').remove([previous.file_path]);
        return { id: data.id, storagePath };
      }
    }
    const { data, error } = await supabase.from('documents').insert(values).select('id').single();
    if (error) throw error;
    return { id: data.id, storagePath };
  } catch (error) {
    await supabase.storage.from('mercury-documents').remove([storagePath]);
    throw error;
  }
};

export const saveEnquiryVendorPurchaseOrder = async ({ enquiryId, masterId, documentId, data, vendor, project }) => {
  if (!enquiryId) throw new Error('This enquiry is missing its database link.');
  const fileName = `Vendor_PO_${data.poNumber}.pdf`;
  const storagePath = `enquiry-intake/${enquiryId}/${crypto.randomUUID()}-${fileName}`;
  const blob = await createVendorPurchaseOrderPdf(data);
  const payload = { file_name: fileName, file_path: storagePath, category: 'purchase-order', summary: `Vendor Purchase Order · ${vendor?.name || ''} · ${masterId}`, extracted_text: JSON.stringify({ recordType: 'mercury-vendor-purchase-order-v1', vendorPoData: data, vendor: { id: vendor?.id, name: vendor?.name }, masterId }), tags: [`enquiry:${enquiryId}`, `master:${masterId}`, 'document:purchase-order', `vendor:${vendor?.id || vendor?.name || 'unknown'}`], processing_status: 'completed' };
  const { error: uploadError } = await supabase.storage.from('mercury-documents').upload(storagePath, blob, { contentType: 'application/pdf', upsert: false });
  if (uploadError) throw uploadError;
  try {
    if (documentId) {
      const { data: old, error: oldError } = await supabase.from('documents').select('file_path').eq('id', documentId).maybeSingle();
      if (oldError) throw oldError;
      const { data: saved, error } = await supabase.from('documents').update(payload).eq('id', documentId).select('id').maybeSingle();
      if (error) throw error;
      if (saved?.id) { if (old?.file_path) await supabase.storage.from('mercury-documents').remove([old.file_path]); return { id: saved.id, storagePath, fileName }; }
    }
    const { data: saved, error } = await supabase.from('documents').insert(payload).select('id').single();
    if (error) throw error;
    return { id: saved.id, storagePath, fileName };
  } catch (error) { await supabase.storage.from('mercury-documents').remove([storagePath]); throw error; }
};

export const getEnquirySourceUrl = async (source) => {
  if (source?.url) return source.url;
  if (!source?.storagePath) return source?.localPath ? `/api/intake/file?path=${encodeURIComponent(source.localPath)}` : null;
  const { data, error } = await supabase.storage.from('mercury-documents').createSignedUrl(source.storagePath, 3600);
  if (error) throw error;
  return data?.signedUrl || null;
};

export const deleteEnquiryIntakeSource = async (source) => {
  if (source?.storagePath) {
    const { error } = await supabase.storage.from('mercury-documents').remove([source.storagePath]);
    if (error) throw error;
  }
  if (source?.dbDocumentId) {
    const { error } = await supabase.from('documents').delete().eq('id', source.dbDocumentId);
    if (error) throw error;
  }
};

export const renameEnquiryDocument = async (documentId, fileName) => {
  if (!documentId || !fileName?.trim()) return;
  const { error } = await supabase.from('documents').update({ file_name: fileName.trim() }).eq('id', documentId);
  if (error) throw error;
};

// Update enquiry status
export const updateEnquiryStatus = async (id, status) => {
  const { error } = await supabase
    .from('enquiries')
    .update({ status })
    .eq('id', id);

  if (error) throw error;
};

// Update enquiry details
export const updateEnquiry = async (id, updates) => {
  const { error } = await supabase
    .from('enquiries')
    .update(updates)
    .eq('id', id);

  if (error) throw error;
};

// Delete enquiry and its associated document
export const deleteEnquiry = async (enquiryId, documentId) => {
  const tagged = await supabase.from('documents').select('id,file_path').contains('tags', [`enquiry:${enquiryId}`]);
  if (tagged.error) throw tagged.error;
  const docs = [...(tagged.data || [])];
  if (documentId && !docs.some((doc) => doc.id === documentId)) {
    const linked = await supabase.from('documents').select('id,file_path').eq('id', documentId).maybeSingle();
    if (linked.error) throw linked.error;
    if (linked.data) docs.push(linked.data);
  }
  const paths = docs.map((doc) => doc.file_path).filter(Boolean);
  if (paths.length) {
    const { error: storageError } = await supabase.storage.from('mercury-documents').remove(paths);
    if (storageError) throw storageError;
  }

  // Delete enquiry record
  const { error: enquiryError } = await supabase
    .from('enquiries')
    .delete()
    .eq('id', enquiryId);

  if (enquiryError) throw enquiryError;

  const docIds = docs.map((doc) => doc.id);
  if (docIds.length) {
    const { error: documentError } = await supabase.from('documents').delete().in('id', docIds);
    if (documentError) throw documentError;
  }
};
