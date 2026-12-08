export const MARINE_PHASES = [
  { id: 'intake', label: 'Intake Review', detail: 'Extract and confirm details', color: '#e0e7ff' },
  { id: 'proposal', label: 'Proposal', detail: 'Prepare client proposal', color: '#ffedd5' },
  { id: 'order', label: 'Order Confirmation', detail: 'Record client acceptance', color: '#e0f2fe' },
  { id: 'vendor', label: 'Vendor Management', detail: 'Material and service fulfilment', color: '#f3e8ff' },
  { id: 'execution', label: 'Execution Details', detail: 'Fulfillment, inspection, and payment tracking', color: '#dcfce7' },
];

export const MARINE_STAGE_OUTPUTS = [
  'AI Intake Brief',
  'AI Proposal',
  'AI Order Sheet',
  'AI Vendor RFQ',
  'AI Execution Report',
];

const markdownLines = (value = '') => String(value).trim() || 'To be confirmed by Admin';
const hideInternalId = (project, value = '') => project.id ? String(value || '').replaceAll(project.id, 'project record') : String(value || '');
const shortDocumentList = (project) => (project.documents || []).map((doc) => `- ${hideInternalId(project, doc.name)} (${doc.source || 'Admin'} · Stage ${(doc.stage ?? project.stageIndex ?? 0) + 1}${doc.kind ? ` · ${doc.kind}` : ''})`).join('\n') || '- No documents attached.';
const stageProgress = (project) => (project.history || []).map((entry) => `- ${hideInternalId(project, entry.title)}${entry.description ? ` — ${hideInternalId(project, entry.description)}` : ''}`).join('\n') || '- Intake review started.';
const documentMetadata = (project, stage, dateLabel) => {
  const isSiteBased = (project.division && project.division !== 'Marine') || (!/marine/i.test(project.area || '') && /land|solar|bioenergy/i.test(project.area || ''));
  const entityName = isSiteBased ? (project.entityLabel?.split('/').pop()?.trim() || 'Site') : 'Vessel';
  const siteOrVessel = isSiteBased ? (project.site || project.plant || project.vessel) : project.vessel;
  return {
  masterId: project.id,
  clientVessel: `${markdownLines(project.client)} · ${markdownLines(siteOrVessel)}`,
  subjectLabel: `${entityName} / Reference No.`,
  clientSubjectLabel: `Client / ${entityName.toLowerCase()}`, 
  stage: `${stage + 1}. ${MARINE_PHASES[stage].label}`,
  urgency: markdownLines(project.urgency),
  date: dateLabel,
  documentType: ['INTAKE REVIEW / TECHNICAL SPECIFICATION', 'COMMERCIAL OFFER', 'ORDER CONFIRMATION / PROFORMA INVOICE', 'VENDOR RFQ / PURCHASE ORDER', 'PROJECT CLOSEOUT REPORT'][stage],
  reference: project.clientReference || project.requisitionNumber || project.referenceNo || project.clientRef || project.extractedDetails?.clientReference || project.extractedDetails?.poReference || project.documentReference || 'Client reference to be confirmed',
  partyRole: stage === 3 ? 'Vendor' : 'Client',
  party: stage === 3 ? project.vendor : project.client,
  partyAddress: stage === 3 ? project.vendorAddress : project.clientAddress,
  partyContactPerson: stage === 3 ? (project.vendorContactPerson || project.vendorContact) : (project.clientContactPerson || project.clientContact),
  partyEmail: stage === 3 ? project.vendorEmail : (project.clientEmail || project.email),
  partyPhone: stage === 3 ? project.vendorPhone : (project.clientPhone || project.phone),
  vesselReference: [siteOrVessel, project.clientReference || project.referenceNo || project.clientRef].filter(Boolean).join(' / ') || 'To be confirmed',
  };
};
const markdownHeader = (metadata) => {
  const partyDetails = [
    metadata.partyAddress && `Address: ${metadata.partyAddress}`,
    metadata.partyContactPerson && `Contact: ${metadata.partyContactPerson}`,
    metadata.partyEmail && `Email: ${metadata.partyEmail}`,
    metadata.partyPhone && `Phone: ${metadata.partyPhone}`,
  ].filter(Boolean).join(' · ');
  return `# MERCURY ENERGY SOLUTIONS PRIVATE LIMITED\n\n1st Floor, Ghanshyam Complex, Opp. Fire Station, Kalaburagi (Gulbarga), Karnataka - 585103, India  \nTel: +91-74836 51445 · Email: mercury@mercuryenergysolutions.com  \nCIN: U33114KA2025PTC210850\n\n## ${metadata.documentType}\n\n| Reference | Date | ${metadata.partyRole} | ${metadata.subjectLabel} |\n|---|---|---|---|\n| ${markdownLines(metadata.reference)} | ${metadata.date} | ${markdownLines(metadata.party)} | ${metadata.vesselReference} |\n${partyDetails ? `\n${partyDetails}\n` : ''}\n---\n\n`;
};

export const generateMarineStageOutput = (project, stageIndex = project.stageIndex, generatedAt = new Date().toISOString()) => {
  const stage = Math.min(4, Math.max(0, Number(stageIndex) || 0));
  const generatedDate = new Date(generatedAt);
  const dateLabel = `${String(generatedDate.getDate()).padStart(2, '0')}-${String(generatedDate.getMonth() + 1).padStart(2, '0')}-${generatedDate.getFullYear()}`;
  const metadata = documentMetadata(project, stage, dateLabel);
  const isSiteBased = (project.division && project.division !== 'Marine') || (!/marine/i.test(project.area || '') && /land|solar|bioenergy/i.test(project.area || ''));
  const siteTerm = isSiteBased ? 'site / facility' : 'vessel';
  const assetTerm = isSiteBased ? 'equipment / system' : 'machinery';
  const equipment = markdownLines(project.extractedDetails?.equipment || project.item || project.job);
  const scope = markdownLines(project.extractedDetails?.requestedWork || project.service || project.item);
  const window = markdownLines(project.extractedDetails?.preferredWindow || project.extractedDetails?.location);
  const vendorContact = [project.vendorContactPerson || project.vendorContact, project.vendorEmail, project.vendorPhone].filter(Boolean).join(' · ');
  const latestNote = hideInternalId(project, project.history?.at(-1)?.title || 'No prior stage note');
  const referenceNote = `_Reference: ${(project.documents || []).length} attached document(s); latest activity: ${latestNote}._`;
  const analysisNote = project.documentAnalysis?.highlights?.length
    ? `\n\n### Document sync\n${project.documentAnalysis.highlights.map((item) => `- ${item}`).join('\n')}\n\n### Readiness notes\n${(project.documentAnalysis.readinessNotes || []).map((item) => `- ${item}`).join('\n')}`
    : '';
  const sourceItems = project.lineItems?.length ? project.lineItems : [{ description: project.extractedDetails?.requestedWork || project.service || project.item || project.job, partNumber: project.extractedDetails?.partNumber || 'To be confirmed', quantity: project.extractedDetails?.quantity || 'To be confirmed', unitPrice: project.extractedDetails?.unitPrice || 'To be confirmed', total: project.extractedDetails?.total || 'To be confirmed' }];
  const itemTable = `| Sr. No. | Description / Items | Part / Dwg No. | Qty | Unit Price (USD) | Total (USD) |\n|---:|---|---|---:|---:|---:|\n${sourceItems.map((item, index) => `| ${index + 1} | ${markdownLines(item.description || item.item || item.scope)} | ${markdownLines(item.partNumber || item.drawingNumber)} | ${markdownLines(item.quantity || item.qty)} | ${markdownLines(item.unitPrice)} | ${markdownLines(item.total)} |`).join('\n')}\n\n**Grand Total: USD ${stage === 0 ? 'Not applicable at intake' : markdownLines(project.grandTotal)}**${stage === 0 ? '' : `  \nIn words: ${markdownLines(project.amountInWords)}`}`;
  const stageTerms = [
    `### Verification Points\n- Confirm ${siteTerm} / project identifiers, ${assetTerm} make/model, serial number where applicable, requisition reference, drawing number, and quantity against client files.\n- Verify technical scope, current revision, urgency, work location, and requested schedule.\n- Resolve missing specifications and document discrepancies with Admin before quotation.`,
    `### Commercial Terms\n- **Delivery / lead time:** ${markdownLines(project.deliveryTerms || window)}\n- **Payment terms:** ${markdownLines(project.paymentTerms)}\n- **Offer validity:** ${markdownLines(project.offerValidity || project.validity)}\n- **Exclusions / assumptions:** ${markdownLines(project.scopeExclusions || scope)}\n- Pricing, taxes, warranty, and final scope require Admin confirmation before issue.`,
    `### Order & Proforma Invoice Terms\n- **Acceptance / client PO:** ${markdownLines(project.poReference || project.acceptanceReference || project.extractedDetails?.poReference)}\n- **Payment terms:** ${markdownLines(project.paymentTerms)}\n- **Delivery / schedule:** ${markdownLines(project.deliveryTerms || window)}\n- **Bank details:** ${project.bankDetails || 'Not supplied; add verified company bank details before issuing the proforma invoice.'}`,
    `### Procurement Conditions\n- **Vendor reference:** ${markdownLines(project.vendorReference)}\n- **Delivery / lead time:** ${markdownLines(project.deliveryTerms || window)}\n- **Payment terms:** ${markdownLines(project.vendorPaymentTerms || project.paymentTerms)}\n- **Warranty / inspection:** ${markdownLines(project.validityWarranty)}\n- Confirm taxes, freight, packing, certificates, delivery point, and approved technical deviations before placing an order.`,
    `### Closeout Notes\n- **PO status:** ${markdownLines(project.poStatus)} · **Invoice status:** ${markdownLines(project.invoiceStatus)}\n- **Delivery / service status:** ${markdownLines(project.deliveryStatus || project.handoverStatus)}\n- **Outstanding actions:** ${markdownLines(project.openActions)}\n- **Final notes:** ${markdownLines(project.completionReason || 'To be completed by Admin')}`,
  ][stage];
  const clientImages = (project.documents || []).filter((doc) => (doc.source === 'Client' || doc.source === 'Client Mid-Process') && /^image\//i.test(doc.type || '')).map((doc) => `- ${hideInternalId(project, doc.name)} · received ${doc.uploadedAt ? new Date(doc.uploadedAt).toLocaleDateString('en-GB') : 'date not recorded'}`).join('\n') || '- No client-supplied images attached.';
  const body = [
    `### Intake Review · Extracted Specifications\n| Field | Detail |\n|---|---|\n| ${metadata.clientSubjectLabel} | ${metadata.clientVessel} |\n| Requisition / client reference | ${markdownLines(project.requisitionNumber || project.clientReference)} |\n| Department / job type | ${markdownLines(project.department || project.jobType || project.job)} |\n| ${isSiteBased ? 'Equipment / system' : 'Machinery / equipment'} | ${equipment} |\n| Maker / model / type | ${markdownLines(project.extractedDetails?.maker)} / ${markdownLines(project.extractedDetails?.model || project.extractedDetails?.equipmentType)} |\n| Serial no. | ${markdownLines(project.extractedDetails?.serialNumber)} |\n| Requested scope | ${scope} |\n\n### Items Requested\n${itemTable}\n\n### Source & Verification\n- Source enquiry: ${hideInternalId(project, (project.documents || [])[0]?.name || 'No source enquiry attached')}.\n- Verify ${isSiteBased ? 'equipment / system details' : 'machinery nameplate'}, maker/model, serial number where applicable, drawing revision, and requested quantity.\n- Confirm urgency, work location, access requirements, and ${isSiteBased ? 'site access window' : 'port-call window'} (${window}).\n- Confirm missing technical and client contact details before proposal.`,
    `### Subject & Scope\n**Subject:** ${scope}  \n**${metadata.subjectLabel.split(' / ')[0]} reference:** ${metadata.vesselReference}\n\n### Commercial Offer\n${itemTable}\n\n### Delivery & Assumptions\n${stageTerms}\n\n${referenceNote}`,
    `### Buyer / Seller & Order Reference\n| Field | Buyer / Client | Seller |\n|---|---|---|\n| Company | ${markdownLines(project.client)} | MERCURY ENERGY SOLUTIONS PRIVATE LIMITED |\n| Contact | ${project.clientContactPerson || project.clientContact || ''} | ${project.adminContactPerson || ''} |\n| Address | ${project.clientAddress || ''} | 1st Floor, Ghanshyam Complex, Kalaburagi, Karnataka - 585103 |\n| Reference | ${markdownLines(project.poReference || project.acceptanceReference || project.extractedDetails?.poReference)} | ${markdownLines(project.clientReference || project.referenceNo || 'Client reference to be confirmed')} |\n\n### Confirmed Order Items\n${itemTable}\n\n### Acceptance, Payment & Schedule\n- Confirm client acceptance and PO reference against the source record.\n- Confirm invoice entity, tax details, bank details, and delivery location before issue.\n- Milestones: order acceptance → supply / service → delivery evidence → handover.\n\n${stageTerms}\n\n${referenceNote}`,
    `### Vendor / Procurement Reference\n| Field | Detail |\n|---|---|\n| Vendor | ${markdownLines(project.vendor)} |\n| Vendor contact | ${vendorContact} |\n| Vendor reference | ${markdownLines(project.vendorReference)} |\n| ${isSiteBased ? 'Equipment / system / make / model' : 'Machinery / maker / model'} | ${equipment} · ${markdownLines(project.extractedDetails?.maker)} · ${markdownLines(project.extractedDetails?.model)} |\n| Part / drawing / revision | ${markdownLines(project.extractedDetails?.partNumber || project.extractedDetails?.drawingNumber)} / ${markdownLines(project.extractedDetails?.drawingRevision)} |\n| Delivery location / target | ${markdownLines(project.deliveryLocation || project.extractedDetails?.location)} / ${window} |\n\n### RFQ / Purchase Order Items\n${itemTable}\n\n${stageTerms}\n\n${referenceNote}`,
    `### Closeout Summary\n| Field | Detail |\n|---|---|\n| ${metadata.clientSubjectLabel} | ${metadata.clientVessel} |\n| Final scope | ${scope} |\n| Client PO | ${markdownLines(project.poReference || project.extractedDetails?.poReference)} |\n| Invoice reference / status | ${markdownLines(project.invoiceReference)} / ${markdownLines(project.invoiceStatus)} |\n| Delivery / service status | ${markdownLines(project.deliveryStatus || project.handoverStatus)} |\n| Outcome | ${markdownLines(project.completionReason || 'Closeout review ready')} |\n\n### Stage History\n${stageProgress(project)}\n\n### Attached Documents\n${shortDocumentList(project)}\n\n### Final Closeout Notes\n${stageTerms}`,
  ][stage] + (stage === 4 ? '' : analysisNote) + `\n\n### Client Supplied Images\n${clientImages}\n\n${stage === 0 ? `${stageTerms}\n\n` : ''}`;
  const header = `![Mercury Energy Solutions](/mercury-logo.png)\n\n${markdownHeader(metadata)}`;
  const content = `${header}${body}\n\n---\n_Mercury Energy Solutions Private Limited_`;
  return {
    id: `stage-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: `${metadata.documentType.replaceAll(/[^a-z0-9]+/gi, '_')}.md`,
    kind: metadata.documentType, stage, stageName: MARINE_PHASES[stage].label,
    date: generatedAt.slice(0, 10), timestamp: generatedAt, uploadedAt: generatedAt,
    size: new TextEncoder().encode(content).length, type: 'text/markdown', extension: '.md', source: 'Admin',
    metadata, bodyMarkdown: body, content,
  };
};
export const hasMarineCloseoutReport = (project) => (project.documents || []).some((doc) => doc.stage === 4 && /closeout/i.test(`${doc.kind} ${doc.name}`));

const MARINE_FILE_DB = 'mercury-marine-file-payloads';
const MARINE_FILE_STORE = 'files';
let marineFileDbPromise;
const openMarineFileDb = () => {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (!marineFileDbPromise) marineFileDbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(MARINE_FILE_DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(MARINE_FILE_STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return marineFileDbPromise;
};
export const saveMarineFilePayload = async (key, blob) => {
  const db = await openMarineFileDb();
  if (!db) throw new Error('Browser file storage is unavailable.');
  await new Promise((resolve, reject) => {
    const request = db.transaction(MARINE_FILE_STORE, 'readwrite').objectStore(MARINE_FILE_STORE).put(blob, key);
    request.onsuccess = () => resolve(); request.onerror = () => reject(request.error);
  });
};
export const getMarineFilePayload = async (key) => {
  const db = await openMarineFileDb();
  if (!db) return null;
  return new Promise((resolve, reject) => {
    const request = db.transaction(MARINE_FILE_STORE, 'readonly').objectStore(MARINE_FILE_STORE).get(key);
    request.onsuccess = () => resolve(request.result || null); request.onerror = () => reject(request.error);
  });
};
export const deleteMarineFilePayload = async (key) => {
  if (!key) return;
  const db = await openMarineFileDb();
  if (!db) return;
  await new Promise((resolve, reject) => {
    const request = db.transaction(MARINE_FILE_STORE, 'readwrite').objectStore(MARINE_FILE_STORE).delete(key);
    request.onsuccess = () => resolve(); request.onerror = () => reject(request.error);
  });
};

export const analyzeMarineProjectDocuments = (project, analyzedAt = new Date().toISOString()) => {
  const documents = project.documents || [];
  const clientFiles = documents.filter((doc) => doc.source === 'Client' || doc.source === 'Client Mid-Process');
  const sourceDocuments = documents.filter((doc) => doc.kind === 'AI Intake Report' || (!doc.stageName && !/^AI\b/i.test(doc.kind || '') && !/case study report/i.test(doc.kind || '')));
  const extractedText = sourceDocuments.map((doc) => doc.textExtract || doc.content || doc.clientNote || '').filter(Boolean).join('\n');
  const lines = extractedText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const readField = (labels) => {
    const labelPattern = labels.join('|');
    const match = [...lines].reverse().find((line) => new RegExp(`^(?:${labelPattern})\\s*[:–-]\\s*`, 'i').test(line));
    return match?.replace(new RegExp(`^(?:${labelPattern})\\s*[:–-]\\s*`, 'i'), '').trim() || '';
  };
  const parsedClient = readField(['client', 'company']);
  const parsedVessel = readField(['vessel', 'ship']);
  const parsedEquipment = readField(['equipment', 'item', 'spares']);
  const parsedScope = readField(['requested work', 'scope', 'service']);
  const parsedUrgency = readField(['urgency', 'priority']);
  const parsedWindow = readField(['preferred window', 'port call', 'schedule', 'delivery window']);
  const referenceLabel = /^(client(?:'s)?\s+(?:id|ref(?:erence)?)|customer\s+(?:id|ref(?:erence)?)|req(?:uisition)?\.?\s*(?:no\.?|number)|enquiry\s*(?:no\.?|number)|reference\s*(?:no\.?|number)|ref\.?\s*no\.?)\s*[:#-]?\s*(.*)$/i;
  const referenceLineIndex = lines.findIndex((line) => referenceLabel.test(line));
  const referenceMatch = referenceLineIndex >= 0 ? lines[referenceLineIndex].match(referenceLabel) : null;
  const referenceValue = referenceMatch?.[2]?.trim() || (referenceLineIndex >= 0 ? lines[referenceLineIndex + 1] : '');
  const parsedClientReference = referenceValue ? `${referenceMatch?.[1] || 'Client reference'} ${referenceValue}`.trim() : '';
  const meaningfulLines = [...new Set(lines.filter((line) => line.length > 12 && !/^#{1,6}\s/.test(line)))].slice(-8);
  const recentNames = documents.slice(-5).map((doc) => `${doc.name}${doc.source === 'Client' || doc.source === 'Client Mid-Process' ? ' (client)' : ''}`);
  const highlights = [
    ...meaningfulLines.slice(-3),
    ...(recentNames.length ? [`Current file set: ${recentNames.join('; ')}`] : ['No files are currently attached.']),
  ].slice(0, 4);
  const readinessNotes = [
    `${documents.length} active attachment${documents.length === 1 ? '' : 's'} reviewed, including ${clientFiles.length} client-sent file${clientFiles.length === 1 ? '' : 's'}.`,
    project.stageIndex === 0 ? ((project.division && project.division !== 'Marine') || (!/marine/i.test(project.area || '') && /land|solar|bioenergy/i.test(project.area || '')) ? 'Confirm site/facility identifiers, equipment/system model, work scope, and access window.' : 'Confirm vessel identifiers, equipment model/nameplate, work scope, and port-call window.') : `Review stage ${project.stageIndex + 1} requirements against the latest client and vendor documents.`,
    extractedText ? 'Text-readable attachments and notes were included in this analysis; verify binary file contents directly in the source attachments.': 'No readable text was available; verify specifications and revisions in the attached files.',
  ];
  const summaryCandidate = meaningfulLines.slice(-2).join(' ').slice(0, 420);
  const overrides = project.adminOverrides || {};
  return {
    ...project,
    ...(summaryCandidate && !overrides.summary ? { summary: summaryCandidate, summaryAutoManaged: true } : {}),
    ...(parsedClient && !overrides.client ? { client: parsedClient } : {}),
    ...(parsedVessel && !overrides.vessel ? { vessel: parsedVessel } : {}),
    ...(parsedUrgency && !overrides.urgency ? { urgency: parsedUrgency } : {}),
    ...(parsedClientReference && !overrides.clientReference ? { clientReference: parsedClientReference } : {}),
    documentAnalysis: { analyzedAt, fileCount: documents.length, clientFileCount: clientFiles.length, highlights, readinessNotes, extractedText: extractedText.slice(0, 12000) },
    extractedDetails: { ...(project.extractedDetails || {}), ...(parsedEquipment && !overrides.equipment ? { equipment: parsedEquipment } : {}), ...(parsedScope && !overrides.scope ? { requestedWork: parsedScope } : {}), ...(parsedWindow ? { preferredWindow: parsedWindow } : {}), documentHighlights: highlights, readinessNotes, analyzedAt },
  };
};


export const normalizeMarineProjects = (projects) => projects.map((project) => {
  if (!project.archived) return project;
  const archiveType = project.archiveType === 'Cancelled' || project.status === 'Cancelled' ? 'Stopped' : project.archiveType || 'Completed';
  return {
    ...project,
    archiveType,
    stoppedAtStage: archiveType === 'Stopped' ? project.stoppedAtStage ?? project.stageIndex ?? 0 : project.stoppedAtStage ?? null,
    stoppedAt: archiveType === 'Stopped' ? project.stoppedAt || project.cancelledAt || null : project.stoppedAt,
    stopReason: archiveType === 'Stopped' ? project.stopReason || project.cancellationReason || 'Reason not recorded in this archived project.' : project.stopReason || '',
    completionReason: archiveType === 'Completed' ? project.completionReason || 'Completed all stages; closeout report generated.' : project.completionReason,
  };
});

export const isLegacyMarineTestEnquiry = (row) => (
  row?.id === 'ME-11B10'
);


export const mapMarineWorkflowRecord = (record) => {
  if (!record) return null;

  const projectData = record.project_data || {};

  return {
    ...projectData,
    dbId: record.enquiry_id,
    workflowRowId: record.id,
    id: record.master_id,
    stageIndex: record.stage_index ?? 0,
    status: record.status || 'Active',
    history: Array.isArray(record.history) ? record.history : [],
  };
};

