import { supabase } from '../supabase.js';
import { normalizeAnalysisReport, reportToJson, todayReportDate } from '../utils/analysisReport.js';
const ALLOWED_INTAKE_FILE = /\.(pdf|doc|docx|txt|md|csv|xls|xlsx|png|jpe?g|webp)$/i;
const MAX_INTAKE_FILE_SIZE = 20 * 1024 * 1024;

export const prepareIntakeFiles = (inputFiles) => {
  const additions = [];
  const errors = [];

  Array.from(inputFiles || []).forEach((file) => {
    if (!ALLOWED_INTAKE_FILE.test(file.name)) {
      errors.push(`${file.name} is not a supported intake file.`);
      return;
    }

    if (file.size > MAX_INTAKE_FILE_SIZE) {
      errors.push(`${file.name} is larger than the 20 MB limit.`);
      return;
    }

    additions.push({
      id: globalThis.crypto?.randomUUID?.() ||
        `queue-${Date.now()}-${Math.random()}`,
      kind: 'file',
      file,
      name: file.name,
    });
  });

  return { additions, errors };
};


export const prepareIntakeNote = (draft) => {
  const text = draft.trim();

  if (!text) return null;

  return {
    id: globalThis.crypto?.randomUUID?.() || `note-${Date.now()}`,
    kind: 'text',
    name: 'Text note',
    text,
  };
};

export const prepareIntakeLink = (draft) => {
  const value = String(draft || '').trim();
  if (!value) return null;
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error('Enter a complete website link beginning with https:// or http://.');
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('Only http and https links can be added.');
  }
  return {
    id: globalThis.crypto?.randomUUID?.() || `link-${Date.now()}`,
    kind: 'link',
    name: url.href,
    url: url.href,
  };
};
export const removeIntakeStorageFile = async (storagePath) => {
  if (!storagePath) return;

  const { error } = await supabase.storage
    .from('mercury-documents')
    .remove([storagePath]);

  if (error) throw error;
};

export const deleteSavedIntakeDocument = async (documentId, localPath) => {
  if (documentId) {
    const { error: unlinkError } = await supabase
      .from('enquiries')
      .update({ document_id: null })
      .eq('document_id', documentId);
    if (unlinkError) throw unlinkError;
    const { error } = await supabase.from('documents').delete().eq('id', documentId);
    if (error) throw error;
  }
  if (localPath) {
    const response = await fetch(`/api/intake/file?path=${encodeURIComponent(localPath)}`, { method: 'DELETE' });
    if (!response.ok && response.status !== 404) {
      const result = await response.json().catch(() => ({}));
      throw new Error(result.error || 'Could not remove the saved source file.');
    }
  }
};


export const analyzeIntake = async ({
  intakeQueue,
  intakeMasterId,
  areas,
  vendorProfiles = [],
  retrySaved = false,
}) => {
  const masterId = intakeMasterId ||
    `ME-${(globalThis.crypto?.randomUUID?.() ||
      `${Date.now()}-${Math.random()}`)
      .replace(/-/g, '')
      .slice(0, 8)
      .toUpperCase()}`;

  let response;
  try {
    if (retrySaved) {
      response = await fetch('/api/intake/retry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ master_id: masterId }) });
    } else {
      const body = new FormData();
      body.append('master_id', masterId);
      body.append('vendor_profiles', JSON.stringify(vendorProfiles));
      body.append('text_notes', JSON.stringify(intakeQueue.filter((item) => item.kind === 'text' || item.kind === 'link').map((item) => item.kind === 'link' ? `Source link: ${item.url}` : item.text)));
      intakeQueue.filter((item) => item.kind === 'file').forEach((item) => body.append('files', item.file, item.name));
      response = await fetch('/api/intake/analyze', { method: 'POST', body });
    }
  } catch (cause) {
    // The server saves originals before contacting OpenAI. If the browser
    // connection drops after the upload arrives, retry once from that saved
    // folder instead of asking the admin to upload the files again.
    if (!retrySaved) {
      await new Promise((resolve) => window.setTimeout(resolve, 800));
      try {
        response = await fetch('/api/intake/retry', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ master_id: masterId }),
        });
      } catch (retryCause) {
        const detail = retryCause instanceof Error ? retryCause.message : 'Network request failed.';
        const error = new Error(`The intake connection dropped. The app tried once to analyse saved originals at local-data/enquiries/${masterId}, but could not reconnect. Use Retry AI Analysis to try again without uploading again. ${detail}`);
        error.masterId = masterId;
        error.localDirectoryPath = `local-data/enquiries/${masterId}`;
        error.canRetrySaved = true;
        throw error;
      }
    } else {
      const detail = cause instanceof Error ? cause.message : 'Network request failed.';
      const error = new Error(`The intake request lost its connection. Originals are preserved at local-data/enquiries/${masterId}; retry the analysis from those saved originals without uploading again. ${detail}`);
      error.masterId = masterId;
      error.localDirectoryPath = `local-data/enquiries/${masterId}`;
      error.canRetrySaved = true;
      throw error;
    }
  }

  const result = await response.json().catch(() => ({}));

  if (!response.ok || !result.success || !result.extraction) {
    const location = result.directoryPath
      ? ` Originals are saved at ${result.directoryPath}.`
      : '';

    const detail = response.status === 404
      ? 'Local AI endpoint not found. Restart the app with npm run dev from the project folder; the AI intake server is only available in the local dev app.'
      : result.error || `Local AI service returned ${response.status}.`;

    const error = new Error(`${detail}${location}`);
    error.masterId = result.masterId || masterId;
    error.localDirectoryPath = result.directoryPath || '';
    error.canRetrySaved = Boolean(result.retryAvailable);
    throw error;
  }

  const extraction = result.extraction;

  const asText = (value) =>
    typeof value === 'string'
      ? value
      : Array.isArray(value)
        ? value.join(', ')
        : value == null
          ? ''
          : String(value);

  const divisionValue = String(extraction.division || '').toLowerCase();

  const division = /marine/.test(divisionValue)
    ? areas[0].name
    : /land|boiler|industrial/.test(divisionValue)
      ? areas[1].name
      : /bioenergy|bio/.test(divisionValue)
        ? areas[2].name
        : /solar/.test(divisionValue)
          ? areas[3].name
          : /spare/.test(divisionValue)
            ? areas[4].name
            : areas[5].name;

  const jobTypeValue = String(extraction.job_type || '').toLowerCase();

  const jobType = /spare/.test(jobTypeValue)
    ? 'Spare Parts'
    : /product/.test(jobTypeValue)
      ? 'Products'
      : 'Services';

  const urgencyValue = String(extraction.urgency || '').toLowerCase();

  const urgency = urgencyValue.includes('urgent')
    ? 'Urgent'
    : urgencyValue.includes('high')
      ? 'High'
      : 'Normal';

  return {
    masterId,
    localFiles: result.localFiles || [],
    localDirectoryPath: result.directoryPath || '',
    
  vendorRecommendations: Array.isArray(extraction.vendor_recommendations)
  ? extraction.vendor_recommendations
      .filter((item) => item?.vendor_id)
      .slice(0, 1)
      .map((item) => ({
        vendorId: String(item.vendor_id),
        reason: asText(item.reason),
        confidence: asText(item.confidence),
      }))
  : [],
  selectedVendorIds: Array.isArray(extraction.vendor_recommendations)
  ? extraction.vendor_recommendations
      .filter((item) => item?.vendor_id)
      .slice(0, 1)
      .map((item) => String(item.vendor_id))
  : [],
manualVendorName: "",
manualVendorContact: "",
manualVendorPhone: "",
    client: asText(extraction.company),
    vessel: asText(extraction.vessel_or_site),
    division,
    jobType,
    itemService: asText(extraction.item_or_service),
    specs: asText(extraction.technical_specs),
    urgency,
    summary: asText(extraction.summary),
    clientReference: asText(extraction.client_reference),
    contact: asText(extraction.contact_name),
    email: asText(extraction.email),
    phone: asText(extraction.phone),
    enquiryDate: extraction.enquiry_date || new Date().toISOString().slice(0, 10),
    reportMarkdown: asText(extraction.intake_report_markdown),
    analysisReport: normalizeAnalysisReport({
      ...(extraction.analysis_report || {}),
      createdDate: extraction.analysis_report?.createdDate || todayReportDate(),
      documentDate: extraction.analysis_report?.documentDate || extraction.analysis_report?.quoteDate || todayReportDate(),
      signOff: { ...(extraction.analysis_report?.signOff || {}), date: extraction.analysis_report?.signOff?.date || todayReportDate() },
    }, {
      masterId, client: asText(extraction.company), division, jobType,
      itemService: asText(extraction.item_or_service), specs: asText(extraction.technical_specs),
      urgency, clientReference: asText(extraction.client_reference), vessel: asText(extraction.vessel_or_site),
      email: asText(extraction.email), phone: asText(extraction.phone), enquiryDate: extraction.enquiry_date,
    }),
  };
};

export const retrySavedIntakeAnalysis = ({ intakeMasterId, areas }) => analyzeIntake({ intakeQueue: [], intakeMasterId, areas, retrySaved: true });

export const saveIntakeRecords = async ({
  intakeReview,
  intakeQueue,
  userId,
  savedVendors = [],
}) => {
  const savedDocuments = [];
  const uploadedStoragePaths = [];
  let createdEnquiryId = null;

  try {
    const masterId = intakeReview.masterId;

    if (!masterId || !intakeReview.localFiles?.length) {
      throw new Error(
        'Run AI analysis successfully before creating this enquiry.'
      );
    }

    const queuedText = intakeQueue.filter((item) => item.kind === 'text' || item.kind === 'link');

    for (const localFile of intakeReview.localFiles) {
      const noteIndex =
        Number(localFile.name.match(/^Enquiry_Note_(\d+)\.txt$/i)?.[1] || 0) - 1;

      const extractedText = localFile.isReport
        ? reportToJson(intakeReview.analysisReport)
        : noteIndex >= 0
          ? (queuedText[noteIndex]?.kind === 'link' ? `Source link: ${queuedText[noteIndex].url}` : queuedText[noteIndex]?.text) || null
          : localFile.textExtract || null;

      // Keep source files in Supabase Storage so they remain available from
      // any browser/device. The generated report is stored as structured text.
      let storagePath = null;
      if (!localFile.isReport) {
        const originalInput = intakeQueue.find((item) => item.kind === 'file' && item.name === localFile.name)?.file;
        const sourceFile = originalInput || new File([extractedText || ''], localFile.name, { type: localFile.type || 'text/plain' });
        storagePath = `enquiry-intake/pending/${crypto.randomUUID()}-${localFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
        const { error: uploadError } = await supabase.storage.from('mercury-documents').upload(storagePath, sourceFile, { contentType: sourceFile.type || 'application/octet-stream', upsert: false });
        if (uploadError) throw uploadError;
        uploadedStoragePaths.push(storagePath);
      }

      const { data: document, error: docError } = await supabase
        .from('documents')
        .insert({
          file_name: localFile.name,
          file_path: storagePath || localFile.path,
          category: intakeReview.division,
          summary: localFile.isReport
            ? `AI analysis report · ${masterId}`
            : intakeReview.summary,
          extracted_text: extractedText,
          tags: [`master:${masterId}`],
          processing_status: 'completed',
          uploaded_by: userId,
        })
        .select('id')
        .single();

      if (docError) throw docError;

      savedDocuments.push({
        id: document.id,
        file_name: localFile.name,
        path: localFile.path,
        storagePath,
        isReport: Boolean(localFile.isReport),
        type: localFile.type || 'application/octet-stream',
        size: localFile.size || 0,
        extractedText,
        kind: localFile.isReport ? 'AI Analysis Report' : noteIndex >= 0 ? (queuedText[noteIndex]?.kind === 'link' ? 'Source link' : 'Enquiry note') : 'Client enquiry document',
        externalUrl: noteIndex >= 0 && queuedText[noteIndex]?.kind === 'link' ? queuedText[noteIndex].url : undefined,
      });
    }

    const uploadedFiles = intakeQueue
      .filter((item) => item.kind === 'file')
      .map((item) => {
        const saved = savedDocuments.find((document) => document.file_name === item.name);
        return saved ? {
          name: item.name,
          storagePath: saved.storagePath || null,
          url: null,
          dbDocumentId: saved.id,
          mimeType: item.file?.type || saved.type || 'application/octet-stream',
          size: item.file?.size || saved.size || 0,
        } : null;
      })
      .filter(Boolean);
    const intakeSources = {
      uploadedFiles,
      pastedText: intakeQueue.filter((item) => item.kind === 'text').map((item) => item.text).filter(Boolean).join('\n\n') || null,
      sourceLinks: intakeQueue.filter((item) => item.kind === 'link').map((item) => item.url).filter(Boolean),
    };
    const reportDocument = savedDocuments.find((document) => document.isReport);
    if (reportDocument) {
      const reportPayload = JSON.stringify({
        recordType: 'mercury-intake-report-v1',
        analysisReport: intakeReview.analysisReport,
        intakeSources,
      }, null, 2);
      const { error: reportError } = await supabase.from('documents')
        .update({ extracted_text: reportPayload })
        .eq('id', reportDocument.id);
      if (reportError) throw reportError;
    }

    const message = [
      `Master ID: ${masterId}`,
      intakeReview.summary.trim(),
      intakeReview.vessel.trim()
        ? `Vessel / site: ${intakeReview.vessel.trim()}`
        : '',
      intakeReview.specs.trim()
        ? `Technical specifications: ${intakeReview.specs.trim()}`
        : '',
      intakeReview.clientReference.trim()
        ? `Client reference: ${intakeReview.clientReference.trim()}`
        : '',
      intakeReview.contact.trim()
        ? `Contact: ${intakeReview.contact.trim()}`
        : '',
      `Job type: ${intakeReview.jobType}`,
      intakeReview.division === 'Other' && intakeReview.otherDivision?.trim()
        ? `Other division: ${intakeReview.otherDivision.trim()}`
        : '',
      `Item / service: ${intakeReview.itemService.trim()}`,
      `Attached inputs: ${savedDocuments
        .filter((item) => !item.isReport)
        .map((item) => item.file_name)
        .join(', ')}`,
      intakeQueue.some((item) => item.kind === 'link')
        ? `Source links: ${intakeQueue.filter((item) => item.kind === 'link').map((item) => item.url).join(', ')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    const { data: enquiry, error: enquiryError } = await supabase
      .from('enquiries')
      .insert({
        document_id:
          savedDocuments.find((document) => document.isReport)?.id ||
          savedDocuments[0]?.id ||
          null,
        company: intakeReview.client.trim(),
        contact_name: intakeReview.contact || null,
        email: intakeReview.email || null,
        phone: intakeReview.phone || null,
        subject: intakeReview.itemService.trim(),
        message,
        enquiry_date: intakeReview.enquiryDate || null,
        area: intakeReview.division,
        job_type: intakeReview.jobType,
        urgency: intakeReview.urgency,
        priority: intakeReview.urgency,
        ai_summary: intakeReview.summary.trim(),
        status: 'New',
        created_by: userId,
      })
      .select('id')
      .single();

    if (enquiryError) throw enquiryError;

    createdEnquiryId = enquiry.id;

    // Save selected existing vendors
const selectedVendorIds = Array.isArray(intakeReview.selectedVendorIds)
  ? intakeReview.selectedVendorIds
      .slice(0, 1)
  : [];

const recommendations = Array.isArray(intakeReview.vendorRecommendations)
  ? intakeReview.vendorRecommendations
  : [];

const vendorRows = savedVendors
  .filter((vendor) => selectedVendorIds.includes(vendor.id))
  .map((vendor) => {
    const recommendation = recommendations.find(
      (item) => item.vendorId === vendor.id
    );

    return {
      enquiry_id: enquiry.id,
      vendor_id: vendor.id,
      vendor_name: vendor.name,
      contact_person: vendor.contactPerson || null,
      phone: vendor.phone || null,
      email: vendor.email || null,
      recommendation_reason: recommendation?.reason || null,
      recommendation_confidence: recommendation?.confidence || null,
    };
  });

// Save manually entered vendor separately
const manualVendorName = intakeReview.manualVendorName?.trim();

if (manualVendorName) {
  vendorRows.push({
    enquiry_id: enquiry.id,
    vendor_id: null,
    vendor_name: manualVendorName,
    contact_person: intakeReview.manualVendorContact?.trim() || null,
    phone: intakeReview.manualVendorPhone?.trim() || null,
    email: null,
    recommendation_reason: null,
    recommendation_confidence: null,
  });
}

// Insert vendor assignments only when at least one exists
if (vendorRows.length > 0) {
  const { error: vendorError } = await supabase
    .from('enquiry_vendors')
    .insert(vendorRows);

  if (vendorError) throw vendorError;
}

    for (const doc of savedDocuments) {
      const { error: tagError } = await supabase
        .from('documents')
        .update({
          tags: [`enquiry:${enquiry.id}`, `master:${masterId}`],
        })
        .eq('id', doc.id);

      if (tagError) throw tagError;
    }

    return {
      enquiryId: createdEnquiryId,
      masterId,
      savedDocuments,
      analysisReport: intakeReview.analysisReport,
      intakeSources,
    };
  } catch (error) {
    console.error('Intake save service error:', error);

    if (createdEnquiryId) {
      await supabase.from('enquiries').delete().eq('id', createdEnquiryId);
    }

    if (savedDocuments.length) {
      await supabase
        .from('documents')
        .delete()
        .in('id', savedDocuments.map((doc) => doc.id));
    }

    if (uploadedStoragePaths.length) {
      await supabase.storage.from('mercury-documents').remove(uploadedStoragePaths);
    }

    throw error;
  }
};
