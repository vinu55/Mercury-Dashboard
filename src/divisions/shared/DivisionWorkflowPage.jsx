import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check, ChevronDown, Download, Eye, FileText, Link2, LoaderCircle, MoreHorizontal, Save,
  Pencil, Plus, Search, Ship, Sparkles, Trash2, Upload, X,
} from 'lucide-react';
import { analyzeMarineProjectDocuments, deleteMarineFilePayload, generateMarineStageOutput, getMarineFilePayload, hasMarineCloseoutReport, isLegacyMarineTestEnquiry, MARINE_PHASES, MARINE_STAGE_OUTPUTS, saveMarineFilePayload } from '../../marineWorkflowUtils.js';
import { markdownToPlainText, renderReportHtml } from '../../reportFormatting.js';
import { localIntakeFileUrl } from '../../utils/enquiryHelpers.js';
import { deleteSavedIntakeDocument } from '../../services/intakeService.js';
import DivisionStageCards from './DivisionStageCards.jsx';
import DivisionToolbar from './DivisionToolbar.jsx';
import DivisionEnquiriesTable from './DivisionEnquiriesTable.jsx';
import DivisionDrawer from './DivisionDrawer.jsx';
import { downloadCsv } from './csvExport.js';
import AnalysisReportModal from '../../components/intake/AnalysisReportModal.jsx';
import AIWorkingOverlay from '../../components/common/AIWorkingOverlay.jsx';
import { emptyAnalysisReport, normalizeAnalysisReport } from '../../utils/analysisReport.js';
import { reportHtml as analysisReportHtml } from '../../utils/analysisReport.js';
import { downloadAnalysisReportDocx, openAnalysisReportPdf } from '../../utils/analysisReportDownload.js';
import { advanceAmountInWords, downloadAdvancePaymentPdf, formatAdvanceMoney } from '../../utils/advancePaymentPdf.js';
import { updateAnalysisReport as updateAnalysisReportService, saveEnquiryProposal, deleteEnquiryProposal, saveEnquiryProforma, uploadEnquiryIntakeSources, createEnquiryTextAttachment, deleteEnquiryIntakeSource, getEnquirySourceUrl, renameEnquiryDocument, saveEnquiryAdvance, saveEnquiryAdvanceRecord, saveEnquiryVendorPurchaseOrder } from '../../services/enquiryService.js';
import VendorPurchaseOrderPreview from '../../components/reports/VendorPurchaseOrderPreview.jsx';
import ExecutionProcessReport from '../../components/reports/ExecutionProcessReport.jsx';
import { normalizeVendorPurchaseOrder, vendorPoMoney, vendorPoTotal, downloadVendorPurchaseOrderPdf } from '../../utils/vendorPurchaseOrder.js';
const VENDOR_SCOPES = [
  'Manpower',
  'Service',
  'Product / Spare Parts Supply',
];
const VENDOR_RESPONSE_STATUSES = ['Waiting for Vendor Response', 'Pending', 'Confirmed', 'Declined'];
const displayVendorStatus = (value) => {
  const normalized = String(value || 'Pending').toLowerCase();
  return VENDOR_RESPONSE_STATUSES.find((status) => status.toLowerCase() === normalized) || 'Pending';
};
const getVendorScopes = (vendor) =>
  (Array.isArray(vendor?.capabilities) ? vendor.capabilities : [])
    .map((capability) => String(capability).toLowerCase().trim());

const matchesVendorScope = (vendor, scope) => {
  const capabilities = getVendorScopes(vendor);

  if (!capabilities.length) return false;

  const normalizedScope = scope.toLowerCase();

  return capabilities.some((capability) => {
    if (normalizedScope === 'manpower') {
      return capability.includes('manpower') ||
        capability.includes('labour') ||
        capability.includes('labor');
    }

    if (normalizedScope === 'service') {
      return capability.includes('service') ||
        capability.includes('repair') ||
        capability.includes('maintenance');
    }

    return capability.includes('product') ||
      capability.includes('spare') ||
      capability.includes('supply');
  });
};

const AI_ACTIONS = MARINE_STAGE_OUTPUTS;
const AI_BUTTON_LABELS = ['AI Intake', 'AI Proposal', 'AI Order', 'AI RFQ', 'AI Execution'];
const ALLOWED_FILE = /\.(pdf|doc|docx|ppt|pptx|xls|xlsx|csv|png|jpe?g|webp|txt|md)$/i;
const canPreviewInline = (doc) => /^image\//i.test(doc.type || '') || /^text\//i.test(doc.type || '') || doc.type === 'application/pdf' || /\.(csv|txt|md)$/i.test(doc.name || '');
const isClientSource = (source) => source === 'Client' || source === 'Client Mid-Process';

const stageIndexFromStatus = (status) => ({ New: 0, 'Processing Failed': 0, 'Awaiting admin review': 0, Quoted: 1, 'Quotation Sent': 1, 'Proposal approved': 1, 'Order Confirmed': 2, 'Client order confirmed': 2, 'In progress': 3, 'In Progress': 3, 'Vendor fulfilment confirmed': 3, 'Vendor fulfillment confirmed': 3, 'Ready for invoicing & closing': 4, Closed: 4 })[status] ?? 0;
const formatDate = (value) => {
  if (!value || value === '—') return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};
const toLiveProject = (row, division = 'Marine', isMarine = division === 'Marine') => ({
  id: row.id, dbId: row.dbId, area: row.area, job: row.job, client: row.client, vessel: row.vessel || row.site || row.plant || row.client,
  site: row.site || row.plant || row.vessel || row.client,
  jobType: row.jobType || row.job || 'To confirm', service: row.service || row.item || row.job || `${division} enquiry`, category: row.category || 'Service', item: row.item || row.job || `${division} enquiry`,
  urgency: row.urgency || 'Normal', status: row.status, stageIndex: stageIndexFromStatus(row.status), summary: row.summary,
  analysisReport: row.analysisReport || null, legacyAnalysisReport: row.legacyAnalysisReport || null,
  aiProposal: row.aiProposal || null, aiProposalDocumentId: row.aiProposalDocumentId || null, proposalStatus: row.proposalStatus || null,
  proformaInvoice: row.proformaInvoice || null, proformaInvoiceDocumentId: row.proformaInvoiceDocumentId || null, commercialStatus: row.commercialStatus || '',
  advanceStatus: row.advanceStatus || '', advanceDetails: row.advanceDetails || {}, clientPoDocumentId: row.clientPoDocumentId || row.projectDocuments?.find((doc) => doc.isClientPo)?.dbDocumentId || null, clientPoStepComplete: Boolean(row.clientPoStepComplete || row.clientPoDocumentId || row.projectDocuments?.some((doc) => doc.isClientPo)),
  intakeSources: row.intakeSources || { uploadedFiles: [], pastedText: null, sourceLinks: row.sourceLinks || [] },
  analysisReportDocumentId: row.analysisReportDocumentId || null,
  createdAt: row.date, documents: [
    ...(row.projectDocuments || []),
    ...(!row.projectDocuments?.length && row.documentId && !row.analysisReportDocumentId ? [{ id: row.documentId, name: 'Uploaded source enquiry', kind: 'Client enquiry', date: row.date, reference: row.documentId }] : []),
    ...(row.sourceLinks || []).map((url, index) => ({ id: `source-link-${row.id}-${index}`, name: `Source link ${index + 1}`, kind: 'Client enquiry link', source: 'Client', date: row.date, stage: 0, stageName: 'Client Enquiry', externalUrl: url, content: `Source link: ${url}`, type: 'text/uri-list' })),
  ],
  extractedDetails: {
  equipment: row.job || 'To confirm',
  requestedWork: row.summary || 'To confirm',
  location: 'To confirm',
  preferredWindow: 'To confirm',
},
});
export default function DivisionWorkflowPage({ rows = [], isAdmin, projects = [], onProjectsChange, onOpenCaseStudy, onDeleteProject, notify, homeEnquiryTarget, divisionConfig }) {
  const divisionLabel = divisionConfig?.name || 'Marine';
  const isMarineWorkflow = divisionLabel === 'Marine';
  const isSiteBased = divisionLabel !== 'Marine';
  const clientSiteLabel = divisionConfig?.entityLabel?.toUpperCase() || 'CLIENT / VESSEL';
  const DivisionIcon = divisionConfig?.icon || Ship;
  const stages = divisionConfig?.stages || MARINE_PHASES;
  const matchesDivision = (value) => String(value || '').toLowerCase().includes(divisionLabel.toLowerCase());
  const [activeStage, setActiveStage] = useState('all');
  const [query, setQuery] = useState('');
  const [selectedVendorIdsDraft, setSelectedVendorIdsDraft] = useState([]);
  const [vendorSelecting, setVendorSelecting] = useState(false);
  const [vendorPoGeneratingId, setVendorPoGeneratingId] = useState(null);
  const [vendorPoDraft, setVendorPoDraft] = useState(null);
  const [vendorPoSaving, setVendorPoSaving] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [documentsProjectId, setDocumentsProjectId] = useState(null);
  const [pendingFiles, setPendingFiles] = useState([]);
  const [documentNote, setDocumentNote] = useState('');
  const [documentName, setDocumentName] = useState('');
  const [documentLink, setDocumentLink] = useState('');
  const [documentLinkName, setDocumentLinkName] = useState('');
  const [documentBusy, setDocumentBusy] = useState(false);
  const [documentPreview, setDocumentPreview] = useState(null);
  const documentInputRef = useRef(null);
  const [drawerTab, setDrawerTab] = useState('Details');
  const [menuId, setMenuId] = useState(null);
  const [menuPosition, setMenuPosition] = useState({ top: 0, right: 12 });
  const menuTriggerRef = useRef(null);
  const menuPopoverRef = useRef(null);
  const [stopProject, setStopProject] = useState(null);
  const [stopReason, setStopReason] = useState('');
  const [stopNote, setStopNote] = useState('');
  const [reportPreview, setReportPreview] = useState(null);
  const [editingReport, setEditingReport] = useState(false);
const [reportDraft, setReportDraft] = useState('');
  const [reportSource, setReportSource] = useState(null);
  const [reportImagePreviews, setReportImagePreviews] = useState([]);
  const [openDocumentId, setOpenDocumentId] = useState(null);
  const [analysisReportState, setAnalysisReportState] = useState(null);
  const [proposalGeneratingId, setProposalGeneratingId] = useState(null);
  const [proformaGeneratingId, setProformaGeneratingId] = useState(null);
  const [proposalActionId, setProposalActionId] = useState(null);
  const [outcomePrompt, setOutcomePrompt] = useState(null);
  const [dropReasonDraft, setDropReasonDraft] = useState('');
  const [deleteMasterConfirm, setDeleteMasterConfirm] = useState('');
  const [celebrationId, setCelebrationId] = useState(null);
  const [advancePrompt, setAdvancePrompt] = useState(null);
  const [advanceRecordModal, setAdvanceRecordModal] = useState(null);
  const [advanceForm, setAdvanceForm] = useState({ totalOrderValue: '', advanceAmount: '', balanceAmount: '', paymentDate: '', paymentMode: 'UPI', referenceNo: '', bankOrParty: '', notes: '' });
  const [advanceReceipt, setAdvanceReceipt] = useState(null);
  const [advanceAiBusy, setAdvanceAiBusy] = useState(false);
  const [advanceAiNotice, setAdvanceAiNotice] = useState('');
  const [advanceSaving, setAdvanceSaving] = useState(false);
  const [poUploadingId, setPoUploadingId] = useState(null);
  const [clientPoEntry, setClientPoEntry] = useState(null);
  const [clientPoForm, setClientPoForm] = useState({ name: '', text: '', link: '', file: null });
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(null);
  const allProjects = useMemo(() => {
    const byId = new Map(rows.filter((row) => matchesDivision(row.area || row.solution) && (isMarineWorkflow || !isLegacyMarineTestEnquiry(row))).map((row) => { const project = toLiveProject(row, divisionLabel, isMarineWorkflow); const site = row.site || row.plant || row.vessel || row.client; return [project.id, { ...project, division: divisionLabel, entityLabel: divisionConfig?.entityLabel, area: project.area || divisionConfig?.areaName || divisionLabel, ...(!isMarineWorkflow ? { site, plant: site, vessel: site } : {}) }]; }));
    projects.filter((project) => matchesDivision(project.division || project.area || (divisionLabel === 'Marine' ? 'Marine' : ''))).forEach((project) => byId.set(project.id, project));
    return [...byId.values()];
  }, [projects, rows, divisionLabel, isMarineWorkflow, divisionConfig?.areaName]);
  const activeProjects = allProjects.filter((project) => !project.archived && !project.executionActive);
  const filteredProjects = activeProjects.filter((project) => {
    const matchesStage = activeStage === 'all' || project.stageIndex === activeStage;
    const text = `${project.id} ${project.client} ${project.vessel} ${project.service} ${project.item}`.toLowerCase();
    return matchesStage && text.includes(query.trim().toLowerCase());
  });
  
  const selected = allProjects.find((project) => project.id === selectedId) || null;
  const documentsProject = allProjects.find((project) => project.id === documentsProjectId) || null;
  const stageCounts = stages.map((_, index) => activeProjects.filter((project) => project.stageIndex === index).length);
  const updateProject = (project, callback) => {
    const normalizeDivisionProject = (current) => callback({
      ...current,
      division: current.division || divisionLabel,
      entityLabel: current.entityLabel || divisionConfig?.entityLabel,
      area: current.area || divisionConfig?.areaName || divisionLabel,
    });
    onProjectsChange?.(projects.some((item) => item.id === project.id)
      ? projects.map((item) => item.id === project.id ? normalizeDivisionProject(item) : item)
      : [...projects, callback({ ...project, division: divisionLabel, entityLabel: divisionConfig?.entityLabel, area: project.area || divisionConfig?.areaName || divisionLabel, workflowManaged: true })]);
    notify?.(`${divisionLabel} project updated`);
  };
  const toggleMenu = (event, id) => {
    if (menuId === id) { setMenuId(null); return; }
    menuTriggerRef.current = event.currentTarget;
    const rect = event.currentTarget.getBoundingClientRect();
    const width = 224; const height = 248;
    const right = Math.min(Math.max(8, window.innerWidth - rect.right), Math.max(8, window.innerWidth - width - 8));
    const top = rect.bottom + height + 8 > window.innerHeight ? Math.max(8, rect.top - height - 6) : rect.bottom + 6;
    setMenuPosition({ top, right });
    setMenuId(id);
  };
  const moreActionsMenu = (project) => <div className="marine-more-wrap"><button className="marine-more-button" aria-label={`More actions for ${project.id}`} aria-expanded={menuId === project.id} onClick={(event) => toggleMenu(event, project.id)}><MoreHorizontal size={16}/></button>{menuId === project.id && createPortal(<div className="marine-more-menu" ref={menuPopoverRef} role="menu" style={{ top: menuPosition.top, right: menuPosition.right }}><button role="menuitem" onClick={() => { setMenuId(null); openDrawer(project); if (isMarineWorkflow) { setEditing(true); setDraft({ client: project.client, vessel: project.vessel, service: project.service, category: project.category, summary: project.summary }); } }}>{isSiteBased ? 'Open Drawer' : 'Edit Enquiry'}</button>{project.advanceStatus && isAdmin && <button role="menuitem" onClick={() => { setMenuId(null); openAdvancePrompt(project, project.advanceStatus === 'received' ? 'received' : 'not_received'); }}>Edit Advance</button>}{project.stageIndex === 1 && project.proposalStatus === 'Accepted' && isAdmin && <button role="menuitem" onClick={() => { setMenuId(null); const timestamp = new Date().toISOString(); updateProject(project, (current) => ({ ...current, proposalStatus: 'Pending', proposalNextStepReady: false, history: [...(current.history || []), { timestamp, date: timestamp.slice(0, 10), title: 'Proposal acceptance reversed', description: 'Admin reversed the Accepted outcome; the saved proposal remains available for review.' }] })); notify?.('Proposal outcome reset. You can now choose Accepted, Not Accepted, or Dropped.'); }}>Undo Accepted</button>}{project.stageIndex > 0 && <button role="menuitem" onClick={() => { setMenuId(null); backProject(project); }}>← Back to Previous Stage</button>}<button role="menuitem" onClick={() => { setMenuId(null); openDocuments(project); }}>Documents <small>{project.documents?.length || 0}</small></button>{isAdmin && <button role="menuitem" className="danger" onClick={() => { setMenuId(null); setStopProject(project); setStopReason(''); setStopNote(''); }}>Stop</button>}{!isMarineWorkflow && isAdmin && <button role="menuitem" className="danger" onClick={() => { setMenuId(null); void deleteProject(project); }}>Delete</button>}</div>, document.body)}</div>;
  useEffect(() => {
    if (!menuId) return undefined;
    const closeOnOutside = (event) => {
      if (menuPopoverRef.current?.contains(event.target) || menuTriggerRef.current?.contains(event.target)) return;
      setMenuId(null);
    };
    const closeOnEscape = (event) => { if (event.key === 'Escape') setMenuId(null); };
    document.addEventListener('pointerdown', closeOnOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [menuId]);
  useEffect(() => {
    const closeDrawerOnEscape = (event) => {
      if (event.key !== 'Escape') return;
      if (documentPreview) closeDocumentPreview();
      else if (reportPreview) setReportPreview(null);
      else if (stopProject) setStopProject(null);
      else if (documentsProjectId) setDocumentsProjectId(null);
      else if (selectedId) { setSelectedId(null); setEditing(false); }
    };
    window.addEventListener('keydown', closeDrawerOnEscape);
    return () => window.removeEventListener('keydown', closeDrawerOnEscape);
  }, [documentPreview, reportPreview, stopProject, documentsProjectId, selectedId]);
  useEffect(() => {
    let active = true;
    const urls = [];
    const loadClientImages = async () => {
      const docs = (reportSource?.documents || []).filter((doc) => isClientSource(doc.source) && /^image\//i.test(doc.type || '') && doc.storageKey);
      const previews = await Promise.all(docs.map(async (doc) => {
        const blob = await getMarineFilePayload(doc.storageKey);
        if (!blob) return null;
        const src = URL.createObjectURL(blob); urls.push(src);
        return { src, name: doc.name, date: doc.uploadedAt || doc.date };
      }));
      if (active) setReportImagePreviews(previews.filter(Boolean));
    };
    setReportImagePreviews([]);
    if (reportPreview && reportSource) loadClientImages();
    return () => { active = false; urls.forEach((url) => URL.revokeObjectURL(url)); };
  }, [reportPreview?.id, reportSource?.id]);
  const openDrawer = (project) => { setSelectedId(project.id); setSelectedVendorIdsDraft(project.assignedVendorIds || []); setDrawerTab('Details'); setEditing(false); setDraft(null); };
  const openAIReport = (project, startEditing = false, sourceDoc = null) => {
    const savedDoc = sourceDoc || (project.documents || []).find((doc) => doc.isReport || /AI_Analysis_Report/i.test(doc.name || '') || /AI Analysis Report/i.test(doc.kind || ''));
    let parsed = null;
    if (savedDoc?.content) { try { parsed = JSON.parse(savedDoc.content); } catch { /* show saved legacy report text below */ } }
    const raw = parsed?.recordType === 'mercury-intake-report-v1'
      ? parsed.analysisReport
      : parsed && typeof parsed === 'object' ? parsed.analysisReport || parsed : project.analysisReport || project.legacyAnalysisReport || savedDoc?.content || '';
    const report = normalizeAnalysisReport(raw, { masterId: project.id });
    setAnalysisReportState({
      project, report, startEditing, reportKind: 'intake', reportLabel: 'AI Intake Report',
      intakeSources: parsed?.intakeSources || project.intakeSources || { uploadedFiles: [], pastedText: null, sourceLinks: [] },
      doc: savedDoc || { id: `saved-report-${project.id}`, dbDocumentId: project.analysisReportDocumentId },
    });
  };
  const readReportDocument = (project, doc, startEditing = false, reportKind = 'intake') => {
    let parsed;
    try { parsed = JSON.parse(doc.content || '{}'); } catch { parsed = null; }
    const raw = parsed?.recordType === 'mercury-intake-report-v1' ? parsed.analysisReport : ['mercury-ai-proposal-v1','mercury-commercial-proposal-v1'].includes(parsed?.recordType) ? parsed.proposal : parsed?.recordType === 'mercury-proforma-invoice-v1' ? parsed.report : parsed || doc.content || '';
    const report = normalizeAnalysisReport(raw, { masterId: project.id });
    setAnalysisReportState({ project, doc, report, startEditing, reportKind, reportLabel: reportKind === 'proposal' ? 'Commercial Proposal' : reportKind === 'invoice' ? 'Proforma Invoice' : 'AI Intake Report', intakeSources: parsed?.intakeSources || project.intakeSources || { uploadedFiles: [], pastedText: null, sourceLinks: [] } });
  };
  const downloadReportDocument = (project, doc, format, reportKind = 'intake') => {
    let parsed;
    try { parsed = JSON.parse(doc.content || '{}'); } catch { parsed = null; }
    const raw = parsed?.recordType === 'mercury-intake-report-v1' ? parsed.analysisReport : ['mercury-ai-proposal-v1','mercury-commercial-proposal-v1'].includes(parsed?.recordType) ? parsed.proposal : parsed?.recordType === 'mercury-proforma-invoice-v1' ? parsed.report : parsed || (reportKind === 'proposal' ? project.aiProposal : reportKind === 'invoice' ? project.proformaInvoice : project.analysisReport);
    const report = normalizeAnalysisReport(raw || project.legacyAnalysisReport || '', { masterId: project.id });
    try {
      if (format === 'docx') void downloadAnalysisReportDocx(report, { fileNamePrefix: reportKind === 'proposal' ? 'Commercial_Proposal' : reportKind === 'invoice' ? 'Proforma_Invoice' : 'AI_Analysis_Report', documentType: reportKind === 'proposal' ? 'proposal' : reportKind === 'invoice' ? 'invoice' : 'intake_report', overrides: reportKind === 'proposal' ? { documentTitle: 'Commercial Proposal' } : reportKind === 'invoice' ? { documentTitle: 'Proforma Invoice' } : {} });
      else openAnalysisReportPdf(report, analysisReportHtml(report, { documentType: reportKind === 'proposal' ? 'proposal' : reportKind === 'invoice' ? 'invoice' : 'intake_report', overrides: reportKind === 'proposal' ? { documentTitle: 'Commercial Proposal' } : reportKind === 'invoice' ? { documentTitle: 'Proforma Invoice' } : {} }));
    } catch (error) { window.alert(error.message || 'Could not open the report PDF.'); }
  };
  const openProposal = (project, startEditing = false) => {
    if (!project.aiProposal) return;
    setSelectedId(project.id);
    setDrawerTab('Documents');
    const savedProposalDoc = (project.documents || []).find((doc) => doc.isProposal || /(?:AI|Commercial)_Proposal/i.test(doc.name || ''));
    setOpenDocumentId(savedProposalDoc?.id || `proposal-${project.id}`);
    const content = JSON.stringify({ recordType: 'mercury-commercial-proposal-v1', proposal: project.aiProposal }, null, 2);
    readReportDocument(project, { id: `proposal-${project.id}`, dbDocumentId: project.aiProposalDocumentId, name: `Commercial_Proposal_${project.id}.docx`, kind: 'Commercial Proposal', content }, startEditing, 'proposal');
  };
  const generateProposal = async (project) => {
    if (!isAdmin || proposalGeneratingId) return;
    setProposalGeneratingId(project.id);
    try {
      const createdDate = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
      // Source files can contain extracted text or signed URLs. Send useful excerpts
      // only, never file blobs, local storage paths, or full signed URLs to the model.
      let sourceTextBudget = 36000;
      const sourceDocuments = (project.documents || []).slice(0, 30).map((doc) => {
        const text = String(doc.textExtract || doc.content || doc.bodyMarkdown || '');
        const summary = String(doc.summary || '');
        const excerpt = [summary, text].filter(Boolean).join('\n').slice(0, Math.min(4000, sourceTextBudget));
        sourceTextBudget = Math.max(0, sourceTextBudget - excerpt.length);
        return { name: String(doc.name || '').slice(0, 180), kind: String(doc.kind || '').slice(0, 80), excerpt, link: doc.externalUrl ? String(doc.externalUrl).slice(0, 500) : null };
      }).filter((doc) => doc.excerpt || doc.link);
      const context = { id: project.id, division: project.division || divisionLabel, client: project.client, clientContactPerson: project.clientContactPerson || project.clientContact, vessel: project.vessel, site: project.site, service: project.service, item: project.item, jobType: project.jobType, category: project.category, summary: String(project.summary || '').slice(0, 4000), clientReference: project.clientReference || project.referenceNo, email: project.email, phone: project.phone, extractedDetails: project.extractedDetails, sourceDocuments, intakeSources: { pastedText: String(project.intakeSources?.pastedText || '').slice(0, Math.max(0, sourceTextBudget)), sourceLinks: (project.intakeSources?.sourceLinks || []).slice(0, 20).map((link) => String(link).slice(0, 500)), uploadedFiles: (project.intakeSources?.uploadedFiles || []).slice(0, 30).map(({ name, mimeType, size }) => ({ name: String(name || '').slice(0, 180), mimeType, size })) } };
      const analysisReport = project.analysisReport ? { ...project.analysisReport, signOff: Object.fromEntries(Object.entries(project.analysisReport.signOff || {}).filter(([key]) => key !== 'signatureDataUrl')) } : null;
      const response = await fetch('/api/enquiry/proposal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project: context, analysisReport, createdDate }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success || !result.proposal) throw new Error(result.error || 'AI Proposal could not be generated.');
      const proposal = normalizeAnalysisReport({ ...result.proposal, reportTitle: 'Commercial Proposal', status: 'Admin Review', masterId: project.id, createdDate: result.proposal.createdDate || createdDate, documentDateLabel: 'Proposal Date', documentDate: result.proposal.documentDate || createdDate, quoteDate: result.proposal.quoteDate || createdDate, sectionHeadings: { overview: 'Client & Proposal Details', equipment: 'Scope of Work & Technical Summary', scope: 'Proposed Scope & Pricing Schedule', commercialTerms: 'Commercial Terms & Conditions', signatory: 'Authorized Signatory', ...(result.proposal.sectionHeadings || {}) }, tableColumns: [{ key: 'itemNo', label: '#' }, { key: 'description', label: 'Item / Service Description' }, { key: 'specRef', label: 'Spec / Ref.' }, { key: 'qty', label: 'Qty' }, { key: 'unit', label: 'Unit' }, { key: 'unitRate', label: 'Rate (INR)' }, { key: 'billingBasis', label: 'Billing Basis' }], signOff: { ...result.proposal.signOff, name: result.proposal.signOff?.name || 'Bhimreddy Biradar', designation: result.proposal.signOff?.designation || 'Director', date: result.proposal.signOff?.date || createdDate, includeStamp: Boolean(result.proposal.signOff?.includeStamp ?? result.proposal.signOff?.stampEnabled) } }, { masterId: project.id });
      setAnalysisReportState({ project, doc: { id: `proposal-${project.id}`, dbDocumentId: null }, report: proposal, reportKind: 'proposal', reportLabel: 'Commercial Proposal', startEditing: true, intakeSources: { uploadedFiles: [], pastedText: null, sourceLinks: [] } });
    } catch (error) {
      const context = { masterId: project.id, client: project.client, division: project.division || divisionLabel, jobType: project.jobType || project.category || '', vessel: project.vessel || project.site || '', email: project.email, phone: project.phone, clientReference: project.clientReference || project.referenceNo, itemService: project.service || project.item || project.job || 'Scope to be confirmed', specs: project.summary || project.extractedDetails?.technicalSpecs || '' };
      const base = emptyAnalysisReport(project.id);
      const proposal = normalizeAnalysisReport({ ...base, reportTitle: 'Commercial Proposal', subjectLine: `Commercial proposal for ${context.client}`, documentDateLabel: 'Proposal Date', status: 'Admin Review', overview: { ...base.overview, partyName: context.client, division: context.division, jobType: context.jobType, location: context.vessel, email: context.email, phone: context.phone, clientRef: context.clientReference }, items: [{ itemNo: 1, description: context.itemService, qty: null, unit: null, unitRate: null, currency: 'INR', notes: context.specs, customValues: { specRef: 'To be confirmed', billingBasis: 'To be confirmed' } }], commercialTermsPoints: ['Scope, quantities, pricing, delivery schedule, and payment terms to be confirmed by Admin.'], sectionHeadings: { overview: 'Client & Proposal Details', equipment: 'Scope of Work & Technical Summary', scope: 'Proposed Scope & Pricing Schedule', commercialTerms: 'Commercial Terms & Conditions', signatory: 'Authorized Signatory' }, tableColumns: [{ key: 'itemNo', label: '#' }, { key: 'description', label: 'Item / Service Description' }, { key: 'specRef', label: 'Spec / Ref.' }, { key: 'qty', label: 'Qty' }, { key: 'unit', label: 'Unit' }, { key: 'unitRate', label: 'Rate (INR)' }, { key: 'billingBasis', label: 'Billing Basis' }] }, context);
      setAnalysisReportState({ project, doc: { id: `proposal-${project.id}`, dbDocumentId: null }, report: proposal, reportKind: 'proposal', reportLabel: 'Commercial Proposal', startEditing: true, intakeSources: { uploadedFiles: [], pastedText: null, sourceLinks: [] } });
      notify?.('AI service is temporarily unavailable. An editable proposal draft is ready for review.');
    }
    finally { setProposalGeneratingId(null); }
  };
  const hasSavedProposal = (project) => Boolean(project.aiProposal && (project.aiProposalDocumentId || (project.documents || []).some((doc) => doc.isProposal || /(?:AI|Commercial)_Proposal/i.test(doc.name || ''))));
  const primaryReportAction = (project) => {
    if (project.stageIndex === 0) return { label: 'View AI Intake Report', run: () => openAIReport(project) };
    if (project.stageIndex === 1 && project.aiProposal) return { label: 'View Proposal Report', run: () => openProposal(project) };
    if (project.stageIndex === 1) return { label: proposalGeneratingId === project.id ? 'Generating…' : 'AI Proposal', disabled: Boolean(proposalGeneratingId) || !isAdmin, run: () => void generateProposal(project) };
    return null;
  };
  useEffect(() => {
    if (!homeEnquiryTarget?.id) return;
    const project = allProjects.find((item) => item.id === homeEnquiryTarget.id);
    if (project) {
      if (homeEnquiryTarget.openDocuments) openDocuments(project);
      else openDrawer(project);
    }
    else setQuery(homeEnquiryTarget.id);
  }, [homeEnquiryTarget?.token]);
  const openDocuments = (project) => { setDocumentsProjectId(project.id); setPendingFiles([]); setDocumentNote(''); setDocumentName(''); setDocumentLink(''); setDocumentLinkName(''); };
  const closeDocumentPreview = () => { if (documentPreview?.url) URL.revokeObjectURL(documentPreview.url); setDocumentPreview(null); };
  const saveAttachmentEdits = () => {
    if (!isAdmin || !documentsProject || !documentPreview?.doc) return;
    const { doc, draftName, draftContent, draftNote } = documentPreview;
    const now = new Date().toISOString();
    const updatedDoc = { ...doc, name: String(draftName || doc.name).trim() || doc.name, ...(doc.storageKey ? { adminEditedNote: draftNote || '' } : { content: draftContent || '', textExtract: draftContent || '' }), updatedAt: now };
    updateProject(documentsProject, (current) => ({ ...current, documents: (current.documents || []).map((item) => item.id === doc.id ? updatedDoc : item), history: [...(current.history || []), { timestamp: now, date: now.slice(0, 10), title: 'Project document edited', description: `Admin updated ${updatedDoc.name}.` }] }));
    setDocumentPreview((current) => ({ ...current, doc: updatedDoc, editing: false }));
    notify?.('Document changes saved');
  };
  const previewAttachment = async (doc) => {
    if (doc.externalUrl) { setDocumentPreview({ doc }); return; }
    if (doc.localPath) {
      try {
        const response = await fetch(localIntakeFileUrl(doc.localPath));
        if (!response.ok) throw new Error('Saved intake file could not be loaded.');
        const blob = await response.blob();
        setDocumentPreview({ doc, url: URL.createObjectURL(blob) });
      } catch (error) {
        setDocumentPreview({ doc, error: error.message || 'Preview could not be loaded.' });
      }
      return;
    }
    if (doc.dbDocumentId && doc.storageKey) {
      try {
        const url = await getEnquirySourceUrl({ storagePath: doc.storageKey });
        const response = await fetch(url);
        if (!response.ok) throw new Error('Saved project file could not be loaded.');
        const blob = await response.blob();
        setDocumentPreview({ doc, url: URL.createObjectURL(blob) });
      } catch (error) { setDocumentPreview({ doc, error: error.message || 'Preview could not be loaded.' }); }
      return;
    }
    if (!doc.storageKey) { setDocumentPreview({ doc }); return; }
    const blob = await getMarineFilePayload(doc.storageKey);
    if (blob) setDocumentPreview({ doc, url: URL.createObjectURL(blob) });
  };
  const downloadDocument = async (doc, format = 'txt') => {
    if (doc.externalUrl) {
      const blob = new Blob([`${doc.name || 'Source link'}\n${doc.externalUrl}\n`], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob); const link = document.createElement('a');
      link.href = url; link.download = `${(doc.name || 'source-link').replace(/[^a-z0-9-_]+/gi, '-')}.txt`; link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      return;
    }
    if (doc.localPath) {
      const response = await fetch(localIntakeFileUrl(doc.localPath));
      if (!response.ok) throw new Error('Saved intake file could not be downloaded.');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob); const link = document.createElement('a');
      link.href = url; link.download = doc.name || 'intake-source'; link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      return;
    }
    if (doc.storageKey) {
      if (doc.dbDocumentId) {
        const sourceUrl = await getEnquirySourceUrl({ storagePath: doc.storageKey });
        const response = await fetch(sourceUrl);
        if (!response.ok) throw new Error('Saved project file could not be downloaded.');
        const blob = await response.blob(); const url = URL.createObjectURL(blob); const link = document.createElement('a');
        link.href = url; link.download = doc.name || 'project-file'; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); return;
      }
      const blob = await getMarineFilePayload(doc.storageKey);
      if (blob) { const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = doc.name; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); }
      return;
    }
    const mime = format === 'md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8';
    const raw = doc.content || `${doc.kind}\nReference: ${doc.reference || doc.id}`;
    const body = format === 'txt' ? markdownToPlainText(raw) : raw;
    const blob = new Blob([body], { type: mime });
    const url = URL.createObjectURL(blob); const link = document.createElement('a');
    const baseName = (doc.name || doc.kind || 'marine-document').replace(/\.(md|txt)$/i, '');
    link.href = url; link.download = `${baseName}.${format}`; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const printDocument = async (doc, project = reportSource) => {
    const popup = window.open('', '_blank', 'width=900,height=700');
    if (!popup) return;
    const metadata = doc.metadata || { clientVessel: (project?.client || '') + ' · ' + (project?.vessel || ''), party: project?.client || '', date: formatDate(doc.date) };
    const escape = (value) => String(value || '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
    const bodyHtml = renderReportHtml(doc.bodyMarkdown || doc.content || '');
    const safeTitle = String(metadata.documentType || doc.kind || 'Project document').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    const readAsDataUrl = (blob) => new Promise((resolve) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => resolve(''); reader.readAsDataURL(blob); });
    const projectImages = (project?.documents || []).filter((item) => isClientSource(item.source) && /^image\//i.test(item.type || ''));
    const imageMarkup = (await Promise.all(projectImages.map(async (item) => {
      const blob = item.storageKey ? await getMarineFilePayload(item.storageKey) : null;
      const url = blob ? await readAsDataUrl(blob) : item.previewUrl || '';
      return url ? '<figure><img src="' + url + '" alt="' + escape(item.name) + '"><figcaption>' + escape(item.name) + ' · Client supplied · ' + escape(formatDate(item.uploadedAt || item.date)) + '</figcaption></figure>' : '';
    }))).filter(Boolean).join('');
    const signatureMarkup = doc.signatureDataUrl ? '<img src="' + doc.signatureDataUrl + '" alt="Signature">' : '';
    const detailRows = [
      metadata.partyAddress && '<tr><th>Address</th><td colspan="3">' + escape(metadata.partyAddress) + '</td></tr>',
      (metadata.partyContactPerson || metadata.partyEmail || metadata.partyPhone) && '<tr><th>Contact</th><td colspan="3">' + escape([metadata.partyContactPerson, metadata.partyEmail, metadata.partyPhone].filter(Boolean).join(' · ')) + '</td></tr>',
    ].filter(Boolean).join('');
    const html = '<!doctype html><html><head><meta charset="utf-8"><title>' + safeTitle + '</title><style>' +
      '@page{size:A4;margin:16mm}*{box-sizing:border-box}body{font:11px/1.5 Arial,sans-serif;color:#18181b;max-width:850px;margin:26px auto;padding:0 24px}body:before{content:"";position:fixed;inset:22% 8%;background:url("/mercury-logo.png") center/300px auto no-repeat;opacity:.055;pointer-events:none;z-index:-1}.brand{display:grid;grid-template-columns:150px 1fr;align-items:center;gap:14px;border-bottom:2px solid #193663;padding:0 0 12px}.brand img{width:140px;height:auto;object-fit:contain}.company h1{margin:0;color:#193663;font-size:15px}.company p{margin:2px 0;color:#475467;font-size:9px}.doc-title{margin:15px 0 7px;color:#193663;font-size:14px;letter-spacing:.5px}.ref{margin:0;color:#475467;font-size:9px}table{width:100%;border-collapse:collapse;margin:11px 0}th,td{text-align:left;padding:7px;border:1px solid #d0d5dd;font-size:9px;vertical-align:top}th{background:#f6f7fb;color:#475467}.report-body h1,.report-body h2{display:none}.report-body h3{margin:15px 0 6px;color:#193663;font-size:11px}.report-body p,.report-body li{font-size:9px;line-height:1.5}.report-body ul,.report-body ol{padding-left:18px}.report-body table{margin:6px 0 10px}.report-body th{background:#f6f7fb}.client-images{margin-top:15px;break-inside:avoid}.client-images h3{color:#193663;font-size:11px}.client-images figure{display:inline-block;max-width:46%;margin:5px 2%;vertical-align:top}.client-images img{display:block;max-width:100%;max-height:230px;object-fit:contain}.client-images figcaption{font-size:8px;color:#667085;margin-top:4px}.approval-marks{display:flex;align-items:flex-end;justify-content:space-between;gap:32px;min-height:145px;margin-top:32px;padding-top:12px;border-top:1px solid #d0d5dd;break-inside:avoid}.approval-signature{width:58%;height:92px;display:flex;align-items:flex-end;border-bottom:1px solid #344054}.approval-signature img{max-width:220px;max-height:82px;object-fit:contain}.approval-stamp{width:120px;height:120px;object-fit:contain}.footer{margin-top:18px;padding-top:8px;border-top:1px solid #eaecf0;color:#667085;font-size:8px}@media print{body{max-width:none;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}.client-images,.approval-marks{break-inside:avoid}}' +
      '</style></head><body><header class="brand"><img src="/mercury-logo.png" alt="Mercury Energy Solutions"><div class="company"><h1>MERCURY ENERGY SOLUTIONS PRIVATE LIMITED</h1><p>1st Floor, Ghanshyam Complex, Opp. Fire Station, Kalaburagi (Gulbarga), Karnataka - 585103, India</p><p>Tel: +91-74836 51445 · Email: mercury@mercuryenergysolutions.com · CIN: U33114KA2025PTC210850</p></div></header>' +
      '<h2 class="doc-title">' + escape(metadata.documentType || doc.kind || 'PROJECT DOCUMENT') + '</h2><p class="ref">Reference: ' + escape(metadata.reference || 'Client reference to be confirmed') + ' · Date: ' + escape(metadata.date) + '</p>' +
      '<table><tbody><tr><th>' + escape(metadata.partyRole || 'Client / Vendor') + '</th><td>' + escape(metadata.party || 'To be confirmed') + '</td><th>Vessel / Reference</th><td>' + escape(metadata.vesselReference || 'To be confirmed') + '</td></tr>' + detailRows + '</tbody></table>' +
      '<article class="report-body">' + bodyHtml + '</article>' +
      (imageMarkup ? '<section class="client-images"><h3>Client Supplied Images</h3>' + imageMarkup + '</section>' : '') +
      '<section class="approval-marks"><div class="approval-signature">' + signatureMarkup + '</div><img class="approval-stamp" src="/Stamp.png" alt="Mercury company stamp"></section>' +
      '<div class="footer">Mercury Energy Solutions Private Limited</div></body></html>';
    popup.addEventListener('load', () => popup.print(), { once: true });
    popup.document.write(html);
    popup.document.close();
  };
  const createArtifact = (project) => {
    if (!isAdmin) return;
    const stage = project.stageIndex;
    const now = new Date().toISOString();
    const analyzed = analyzeMarineProjectDocuments(project, now);
    const doc = generateMarineStageOutput(analyzed, stage, now);
    updateProject(project, (current) => ({ ...analyzeMarineProjectDocuments(current, now), documents: [...(current.documents || []), doc], history: [...(current.history || []), { date: now.slice(0, 10), timestamp: now, title: `Analyzed ${current.documents?.length || 0} attached file${current.documents?.length === 1 ? '' : 's'} and updated ${stages[stage].label} readiness`, description: current.documentAnalysis?.highlights?.join(' · ') || 'No readable text available in the attached documents.' }, { date: now.slice(0, 10), timestamp: now, title: `${stages[stage].label} output generated`, description: doc.name }] }));
    setOpenDocumentId(doc.id);
    setSelectedId(project.id); setDocumentsProjectId(project.id);
    setReportSource(project);
setReportPreview(doc);
setReportDraft(doc.bodyMarkdown || doc.content || '');
setEditingReport(false);
  }; 


  const createVendorDocument = async (project, type, selectedVendor = null) => {
    if (!isAdmin) return;

    const assignedVendors = [
      ...availableVendors.filter((vendor) =>
        (project.assignedVendorIds || []).includes(vendor.id)
      ),
      ...(project.assignedManualVendors || []),
    ];

    if (assignedVendors.length === 0) {
      window.alert('Please assign at least one vendor first.');
      return;
    }

    if (type === 'PO' && !selectedVendor) {
      window.alert('Please select a vendor for the Purchase Order.');
      return;
    }

    if (type === 'RFQ') {
      if (!project.vendorSelectionSubmitted) {
        window.alert('Submit the vendor selection before creating the vendor proposal.');
        return;
      }
      selectedVendor = selectedVendor || assignedVendors.find((vendor) => vendor.id === project.selectedVendorId) || (assignedVendors.length === 1 ? assignedVendors[0] : null);
      if (!selectedVendor) {
        window.alert('Select one vendor and confirm the selection before creating a vendor proposal.');
        return;
      }
      const existingRfq = (project.documents || []).find((doc) => doc.kind === 'Request for Quotation' && doc.vendorId === selectedVendor.id);
      if (existingRfq) {
        const timestamp = new Date().toISOString();
        updateProject(project, (current) => ({ ...current, assignedVendorIds: project.assignedVendorIds || current.assignedVendorIds || [], selectedVendorId: selectedVendor.id, vendorSelectionSubmitted: true, history: [...(current.history || []), { date: timestamp.slice(0, 10), timestamp, title: 'Vendor selected and verified', description: `${selectedVendor.name} · Existing AI proposal opened for review.` }] }));
        setOpenDocumentId(existingRfq.id); setSelectedId(project.id); setDocumentsProjectId(project.id); setReportSource(project); setReportPreview(existingRfq); setReportDraft(existingRfq.bodyMarkdown || existingRfq.content || ''); setEditingReport(false);
        return;
      }
    }

    let content = '';
    if (type === 'PO') {
      try {
        const defaults = normalizeVendorPurchaseOrder({}, { project, vendor: selectedVendor });
        const report = project.analysisReport || {};
        const vendorSources = (project.documents || []).filter((doc) => /quote|quotation|vendor/i.test(`${doc.name || ''} ${doc.kind || ''} ${doc.source || ''}`)).map((doc) => ({ name: doc.name, text: String(doc.textExtract || doc.content || '').slice(0, 3500) })).filter((doc) => doc.text);
        const response = await fetch('/api/vendors/purchase-order-data', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            project: { id: project.id, division: divisionLabel, site: project.site || project.vessel, service: project.service || project.item, category: project.category, summary: project.summary, equipment: report.equipment || {}, items: (report.items || []).map(({ itemNo, description, qty, unit, notes }) => ({ itemNo, description, qty, unit, notes })),
              clientPo: (project.documents || []).filter((doc) => doc.isClientPo).map((doc) => ({ name: doc.name, text: String(doc.textExtract || doc.content || '').slice(0, 2500) })) },
            vendor: selectedVendor, defaults, scope: project.summary || report.subject || '', vendorSources,
          }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok || !result.success || !result.data) throw new Error(result.error || 'Could not create the vendor Purchase Order.');
        const data = normalizeVendorPurchaseOrder(result.data, { project, vendor: selectedVendor });
        setVendorPoDraft({ project, vendor: selectedVendor, data, savedDocument: null, edit: true });
        return;
      } catch (error) {
        window.alert(error.message || 'Could not create the vendor Purchase Order.');
        return;
      }
    }

    const now = new Date().toISOString();
    const date = now.slice(0, 10);

    const vendorDetails = type === 'RFQ'
      ? (selectedVendor ? [selectedVendor] : assignedVendors).map((vendor) =>
          `### ${vendor.name}\n- Contact: ${vendor.contactPerson || 'To be confirmed'}\n- Phone: ${vendor.phone || 'To be confirmed'}\n- Email: ${vendor.email || 'To be confirmed'}`
        ).join('\n\n')
      : `- **Vendor:** ${selectedVendor.name}\n- **Contact:** ${selectedVendor.contactPerson || 'To be confirmed'}\n- **Phone:** ${selectedVendor.phone || 'To be confirmed'}\n- **Email:** ${selectedVendor.email || 'To be confirmed'}`;

    content = type === 'RFQ'
      ? `# REQUEST FOR QUOTATION (RFQ)

**Master ID:** ${project.id}
**Date:** ${date}
**Client:** ${project.client || '—'}
${isSiteBased ? `**${divisionConfig?.entityLabel?.split('/').pop()?.trim() || 'Site'}:**` : '**Vessel:**'} ${isSiteBased ? (project.site || project.plant || project.vessel || '—') : (project.vessel || '—')}

## Project Requirements

**Service / Item:** ${project.service || project.itemService || project.item || '—'}

**Description:**
${project.summary || 'Please refer to the attached project documents.'}

## Vendor Proposal Request

${vendorDetails}

## Quotation Details

| Description | Vendor Response |
|---|---|
| Scope of supply / service | |
| Technical specifications | |
| Quantity | |
| Unit price | |
| Total quotation value | |
| Delivery / execution timeline | |
| Warranty | |
| Payment terms | |
| Quotation validity | |

## Additional Notes

${project.vendorNotes || 'To be completed by the vendor.'}

## Authorization

**Prepared By:** __________________________

**Signature:** ____________________________

**Company Stamp:**

<br><br><br>
`
      : `# PURCHASE ORDER (PO)

**Master ID:** ${project.id}
**PO Number:** __________________
**Date:** ${date}

## Buyer / Project Details

- **Client:** ${project.client || '—'}
- ${isSiteBased ? `**${divisionConfig?.entityLabel?.split('/').pop()?.trim() || 'Site'}:**` : '**Vessel:**'} ${isSiteBased ? (project.site || project.plant || project.vessel || '—') : (project.vessel || '—')}
- **Service / Item:** ${project.service || project.itemService || project.item || '—'}

## Vendor Details

${vendorDetails}

## Order Details

| Description | Quantity | Unit Price | Total |
|---|---:|---:|---:|
| ${project.service || project.itemService || project.item || 'To be specified'} | | | |
| **Grand Total** | | | |

## Commercial Terms

- Delivery / execution location: __________________
- Expected completion date: __________________
- Payment terms: __________________
- Warranty: __________________
- Other conditions: __________________

## Authorization

**Authorized Signatory:** __________________________

**Signature:** ____________________________________

**Company Stamp:**

<br><br><br>

**Vendor Acceptance**

Name: __________________________

Signature: _____________________

Date: __________________________`;

    if (type === 'RFQ') {
      try {
        content = await divisionConfig.verifyVendor({ ...project, division: divisionLabel }, selectedVendor);
      } catch (error) {
        window.alert(error.message || 'Could not create the vendor proposal.');
        return;
      }
    }

    const doc = {
      id: `VENDOR-${type}-${Date.now()}`,
      name: `Vendor Proposal - ${project.id} - ${selectedVendor.name}.md`,
      kind: 'Request for Quotation',
      stageName: 'Vendor Management',
      date,
      content,
      bodyMarkdown: content,
      vendorName: selectedVendor?.name || '',
      vendorId: selectedVendor?.id || '',
      source: 'Admin',
      createdAt: now,
    };

    updateProject(project, (current) => ({
      ...current,
      ...(type === 'RFQ' ? { assignedVendorIds: project.assignedVendorIds || current.assignedVendorIds || [], selectedVendorId: selectedVendor.id, vendorSelectionSubmitted: true } : {}),
      ...(type === 'PO' ? { selectedVendorId: selectedVendor.id, commercialStatus: 'Vendor PO Issued' } : {}),
      documents: [...(current.documents || []), doc],
      ...(type === 'RFQ' ? {
        vendorStatus: 'Waiting for Vendor Response',
        vendorProposalDocId: doc.id,
        vendorConfirmations: [
          ...(current.vendorConfirmations || []).filter((item) => item.vendorId !== selectedVendor.id),
          { vendorId: selectedVendor.id, vendorName: selectedVendor.name, status: 'Waiting for Vendor Response', date: '', reference: '', notes: '', updatedAt: now },
        ],
      } : {}),
      history: [
        ...(current.history || []),
        ...(type === 'RFQ' ? [{ date, timestamp: now, title: 'Vendor selected and verified', description: `${selectedVendor.name} · AI vendor proposal prepared for review.` }] : []),
        {
          date,
          timestamp: now,
          title: `${type === 'RFQ' ? 'RFQ' : 'Purchase Order'} generated`,
          description: doc.name,
        },
      ],
    }));

    setOpenDocumentId(doc.id);
    setSelectedId(project.id);
    setDocumentsProjectId(project.id);
    setReportSource(project);
    setReportPreview(doc);
    setReportDraft(content);
    setEditingReport(false);
  };

  
  const saveReportDraft = () => {
  if (!isAdmin || !reportPreview || !reportSource) return;

  const now = new Date().toISOString();
  const latest = allProjects.find(
    (project) => project.id === reportSource.id
  ) || reportSource;

  const updatedDocument = {
    ...reportPreview,
    bodyMarkdown: reportDraft,
    content: reportDraft,
    updatedAt: now,
  };

  updateProject(latest, (current) => ({
    ...current,
    documents: (current.documents || []).map((doc) =>
      doc.id === reportPreview.id ? updatedDocument : doc
    ),
    history: [
      ...(current.history || []),
      {
        date: now.slice(0, 10),
        timestamp: now,
        title: `${reportPreview.stageName || 'Project'} document edited`,
        description: `Admin updated ${reportPreview.name}.`,
      },
    ],
  }));

  setReportPreview(updatedDocument);
  setReportSource(latest);
  setEditingReport(false);
};
  const saveStructuredExecutionReport = () => {
    if (!isAdmin || !reportPreview?.structuredReport || !reportSource) return;
    const now = new Date().toISOString();
    const latest = allProjects.find((project) => project.id === reportSource.id) || reportSource;
    const updatedDocument = { ...reportPreview, name: `${latest.id}_Execution_Process_Report`, structuredReport: reportPreview.structuredReport, updatedAt: now, timestamp: now };
    updateProject(latest, (current) => ({
      ...current,
      documents: (current.documents || []).map((doc) => doc.id === reportPreview.id ? updatedDocument : doc),
      history: [...(current.history || []), { date: now.slice(0, 10), timestamp: now, title: 'Execution report edited', description: `Admin updated ${updatedDocument.name}.` }],
    }));
    setReportPreview(updatedDocument);
    setReportSource(latest);
    setEditingReport(false);
  };
  const backProject = async (project) => {
    if (!isAdmin || project.stageIndex <= 0) return;
    const now = new Date().toISOString(); const previous = project.stageIndex - 1;
    const removeProposal = previous <= 1 && Boolean(project.aiProposal || project.aiProposalDocumentId || project.documents?.some((doc) => doc.isProposal));
    try {
      if (removeProposal) await deleteEnquiryProposal({ enquiryId: project.dbId, documentId: project.aiProposalDocumentId || project.documents?.find((doc) => doc.isProposal)?.dbDocumentId });
      updateProject(project, (current) => ({ ...current, stageIndex: previous, status: ['Awaiting admin review', 'Proposal approved', 'Client order confirmed', 'Vendor fulfilment confirmed', 'Ready for invoicing & closing'][previous], ...(removeProposal ? { aiProposal: null, aiProposalDocumentId: null, proposalStatus: '', proposalNextStepReady: false, documents: (current.documents || []).filter((doc) => !doc.isProposal && !/AI_Proposal|Commercial_Proposal/i.test(doc.name || '')) } : {}), history: [...(current.history || []), { date: now.slice(0, 10), timestamp: now, title: `Moved back to Stage ${previous + 1}`, description: removeProposal ? `Admin returned the project to ${stages[previous].label}; the saved proposal document was removed so it can be generated again.` : `Admin returned the project from ${stages[project.stageIndex].label} to ${stages[previous].label}.` }] }));
      if (removeProposal) notify?.('Moved back. The saved proposal was removed; you can create a new AI Proposal.');
    } catch (error) {
      notify?.(`Could not remove the saved proposal, so the stage was not changed: ${error.message}`);
    }
  };
  const openAdvancePrompt = (project, mode = 'received') => {
    const details = project.advanceDetails || {};
    setAdvanceForm({ totalOrderValue: details.totalOrderValue ?? '', advanceAmount: details.advanceAmount ?? '', balanceAmount: details.balanceAmount ?? '', paymentDate: details.paymentDate || '', paymentMode: details.paymentMode || 'UPI', referenceNo: details.referenceNo || '', bankOrParty: details.bankOrParty || '', notes: details.notes || '' });
    setAdvanceReceipt(null); setAdvanceAiNotice(''); setAdvancePrompt({ project, mode });
  };
  const openAdvanceRecord = (project, doc, edit = false) => {
    const record = doc.advanceRecord || project.advanceDetails || {};
    setAdvanceForm({ totalOrderValue: record.totalOrderValue ?? '', advanceAmount: record.advanceAmount ?? '', balanceAmount: Math.max(0, Number(record.totalOrderValue || 0) - Number(record.advanceAmount || 0)), paymentDate: record.paymentDate || '', paymentMode: record.paymentMode || 'UPI', referenceNo: record.referenceNo || '', bankOrParty: record.bankOrParty || '', notes: record.notes || '' });
    setAdvanceRecordModal({ project, doc, record, edit });
  };
  const saveAdvanceRecordEdit = async (event) => {
    event.preventDefault();
    if (!advanceRecordModal || !isAdmin) return;
    const { project, doc, record } = advanceRecordModal;
    const totalOrderValue = Number(advanceForm.totalOrderValue) || 0;
    const advanceAmount = Number(advanceForm.advanceAmount) || 0;
    const updated = { ...record, ...advanceForm, totalOrderValue, advanceAmount, balanceAmount: Math.max(0, totalOrderValue - advanceAmount), advanceStatus: project.advanceStatus || record.advanceStatus || 'received' };
    setAdvanceSaving(true);
    try {
      const saved = await saveEnquiryAdvanceRecord({ enquiryId: project.dbId, masterId: project.id, documentId: doc.dbDocumentId, record: updated, project });
      await saveEnquiryAdvance({ enquiryId: project.dbId, advanceStatus: updated.advanceStatus, advanceDetails: updated, commercialStatus: project.commercialStatus });
      const now = new Date().toISOString();
      const updatedDoc = { ...doc, dbDocumentId: saved.id, id: `intake-document-${saved.id}`, name: `Advance_Payment_${project.id}.pdf`, kind: 'Advance Payment Record', type: 'application/pdf', extension: '.pdf', storageKey: saved.storagePath, isAdvanceRecord: true, advanceRecord: updated, content: JSON.stringify({ recordType: 'mercury-advance-payment-v1', record: updated }), textExtract: JSON.stringify({ recordType: 'mercury-advance-payment-v1', record: updated }), date: now.slice(0, 10), uploadedAt: now };
      updateProject(project, (current) => ({ ...current, advanceStatus: updated.advanceStatus, advanceDetails: updated, documents: (current.documents || []).map((item) => item.dbDocumentId === doc.dbDocumentId || item.isAdvanceRecord ? updatedDoc : item), history: [...(current.history || []), { timestamp: now, date: now.slice(0, 10), title: 'Advance payment record updated', description: 'Admin edited the structured advance payment record.' }] }));
      setAdvanceRecordModal(null);
      notify?.('Advance payment record updated.');
    } catch (error) { window.alert(`Could not update the advance payment record: ${error.message || error}`); }
    finally { setAdvanceSaving(false); }
  };
  const persistAdvanceDecision = async (project, advanceStatus, advanceDetails = {}) => {
    const timestamp = new Date().toISOString();
    // Keep a not-received decision at Order Confirmation so the admin can
    // review it and explicitly continue to Vendor Management with Next.
    const keepAtOrderConfirmation = advanceStatus === 'not_received' && project.stageIndex === 2;
    const nextStageIndex = keepAtOrderConfirmation ? 2 : 3;
    const nextStageStatus = keepAtOrderConfirmation ? 'Client order confirmed' : 'Vendor fulfilment confirmed';
    const commercialStatus = advanceStatus === 'received' ? 'Advance Received' : project.commercialStatus === 'Advance Received' ? (project.clientPoDocumentId || project.documents?.some((doc) => doc.isClientPo) ? 'Client PO Received' : '') : project.commercialStatus;
    try {
      const oldReceipts = advanceStatus === 'not_received' ? (project.documents || []).filter((doc) => doc.isAdvanceReceipt || doc.kind === 'Advance Payment Receipt') : [];
      await Promise.all(oldReceipts.filter((doc) => doc.dbDocumentId || doc.storageKey).map((doc) => deleteEnquiryIntakeSource({ dbDocumentId: doc.dbDocumentId, storagePath: doc.storageKey })));
      const existingAdvanceDoc = (project.documents || []).find((doc) => doc.isAdvanceRecord || doc.kind === 'Advance Payment Record');
      const savedRecord = await saveEnquiryAdvanceRecord({ enquiryId: project.dbId, masterId: project.id, documentId: existingAdvanceDoc?.dbDocumentId, record: { ...advanceDetails, advanceStatus }, project });
      const recordText = JSON.stringify({ recordType: 'mercury-advance-payment-v1', record: { ...advanceDetails, advanceStatus } }, null, 2);
      const recordDoc = { id: `intake-document-${savedRecord.id}`, dbDocumentId: savedRecord.id, name: `Advance_Payment_${project.id}.pdf`, kind: 'Advance Payment Record', source: 'Admin', stage: 2, stageName: 'Order Confirmation', date: timestamp.slice(0, 10), uploadedAt: timestamp, type: 'application/pdf', extension: '.pdf', storageKey: savedRecord.storagePath, content: recordText, textExtract: recordText, isAdvanceRecord: true, advanceRecord: { ...advanceDetails, advanceStatus } };
      await saveEnquiryAdvance({ enquiryId: project.dbId, advanceStatus, advanceDetails, commercialStatus });
      updateProject(project, (current) => ({ ...current, advanceStatus, advanceDetails, advanceStepComplete: true, stageIndex: nextStageIndex, status: nextStageStatus, commercialStatus, documents: [...(current.documents || []).filter((doc) => !doc.isAdvanceRecord && doc.kind !== 'Advance Payment Record' && !oldReceipts.some((receipt) => receipt.dbDocumentId ? receipt.dbDocumentId === doc.dbDocumentId : receipt.id === doc.id)), recordDoc], history: [...(current.history || []), { timestamp, date: timestamp.slice(0, 10), title: `Client advance ${advanceStatus.replace('_', ' ')}`, description: advanceDetails.notes || (advanceStatus === 'received' ? `Advance recorded · ₹${Number(advanceDetails.advanceAmount || 0).toLocaleString('en-IN')}` : 'Client advance not received.') }, ...(!keepAtOrderConfirmation && project.stageIndex < 3 ? [{ timestamp, date: timestamp.slice(0, 10), title: 'Moved to Vendor Management', description: 'Order Confirmation details were saved; the enquiry is ready for vendor assignment.' }] : [])] }));
      notify?.(keepAtOrderConfirmation ? 'Not Received saved. Use Next when ready to continue to Vendor Management.' : project.stageIndex < 3 ? 'Advance decision saved. Moved to Vendor Management.' : 'Advance decision updated. The enquiry is in Vendor Management.');
      return true;
    } catch (error) { window.alert(`Could not save advance details: ${error.message || error}`); return false; }
  };
  const handlePoUpload = async (project, event) => {
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file) return;
    if (!project.dbId) { window.alert('This enquiry is missing its database link. Refresh and try again.'); return; }
    setPoUploadingId(project.id);
    try {
      const [saved] = await uploadEnquiryIntakeSources({ enquiryId: project.dbId, masterId: project.id, files: [file], categories: { [file.name]: 'client-po' }, summaries: { [file.name]: `Client Purchase Order · ${project.id}` } });
      const doc = { id: `intake-document-${saved.dbDocumentId}`, dbDocumentId: saved.dbDocumentId, name: saved.name, kind: 'Client Purchase Order', source: 'Client', stage: 2, stageName: 'Order Confirmation', date: new Date().toISOString().slice(0, 10), uploadedAt: new Date().toISOString(), type: saved.mimeType, extension: `.${file.name.split('.').pop() || ''}`, size: saved.size, storageKey: saved.storagePath, textExtract: saved.extractedText || '', content: saved.extractedText || '', isClientPo: true };
      const nextCommercialStatus = ['Advance Received', 'Vendor PO Issued', 'Tax Invoice Sent'].includes(project.commercialStatus) ? project.commercialStatus : 'Client PO Received';
      // The PO is a document workflow step. Keep it independent from optional
      // advance-payment columns so a missing schema migration cannot undo upload.
      updateProject(project, (current) => ({ ...current, clientPoDocumentId: saved.dbDocumentId, clientPoStepComplete: true, commercialStatus: nextCommercialStatus, documents: [...(current.documents || []).filter((item) => item.dbDocumentId !== saved.dbDocumentId), doc], history: [...(current.history || []), { timestamp: new Date().toISOString(), date: new Date().toISOString().slice(0, 10), title: 'Client PO uploaded', description: file.name }] }));
      notify?.('Client PO saved to Project Documents.');
    } catch (error) { window.alert(`Could not upload the Client PO: ${error.message || error}`); }
    finally { setPoUploadingId(null); }
  };
  const skipClientPo = (project) => {
    const timestamp = new Date().toISOString();
    updateProject(project, (current) => ({ ...current, clientPoStepComplete: true, history: [...(current.history || []), { timestamp, date: timestamp.slice(0, 10), title: 'Client PO step skipped', description: 'Admin continued to the advance payment decision without attaching a Client PO.' }] }));
    notify?.('Client PO step skipped. Vendor PO creation is now available.');
  };
  const openClientPoEntry = (project) => { setClientPoForm({ name: '', text: '', link: '', file: null }); setClientPoEntry(project); };
  const saveClientPoEntry = async (event) => {
    event.preventDefault();
    const project = clientPoEntry;
    if (!project || (!clientPoForm.file && !clientPoForm.text.trim() && !clientPoForm.link.trim())) return;
    if (!project.dbId) { window.alert('This enquiry is missing its database link. Refresh and try again.'); return; }
    setPoUploadingId(project.id);
    try {
      const name = (clientPoForm.name.trim() || clientPoForm.file?.name || `Client_PO_${project.id}`).replace(/[\\/:*?"<>|]/g, '_');
      const sourceFile = clientPoForm.file || new File([clientPoForm.link.trim() ? `Client PO link: ${clientPoForm.link.trim()}\n${clientPoForm.text.trim()}` : clientPoForm.text.trim()], `${name}${clientPoForm.link.trim() ? '.url.txt' : '.txt'}`, { type: clientPoForm.link.trim() ? 'text/plain' : 'text/plain' });
      const [saved] = await uploadEnquiryIntakeSources({ enquiryId: project.dbId, masterId: project.id, files: [sourceFile], extractedTexts: !clientPoForm.file ? { [sourceFile.name]: clientPoForm.link.trim() ? `Client PO link: ${clientPoForm.link.trim()}\n${clientPoForm.text.trim()}` : clientPoForm.text.trim() } : {}, categories: { [sourceFile.name]: 'client-po' }, summaries: { [sourceFile.name]: `Client Purchase Order · ${project.id}${clientPoForm.link.trim() ? ' · saved link' : ''}` } });
      const timestamp = new Date().toISOString();
      const doc = { id: `intake-document-${saved.dbDocumentId}`, dbDocumentId: saved.dbDocumentId, name: clientPoForm.file ? saved.name : name, kind: 'Client Purchase Order', source: 'Client', stage: 2, stageName: 'Order Confirmation', date: timestamp.slice(0, 10), uploadedAt: timestamp, type: saved.mimeType, extension: `.${(sourceFile.name.split('.').pop() || 'txt')}`, size: saved.size, storageKey: saved.storagePath, textExtract: saved.extractedText || (!clientPoForm.file ? sourceFile.size ? await sourceFile.text() : '' : ''), content: saved.extractedText || (!clientPoForm.file ? await sourceFile.text() : ''), isClientPo: true, externalUrl: clientPoForm.link.trim() || null };
      const nextCommercialStatus = ['Advance Received', 'Vendor PO Issued', 'Tax Invoice Sent'].includes(project.commercialStatus) ? project.commercialStatus : 'Client PO Received';
      updateProject(project, (current) => ({ ...current, clientPoDocumentId: saved.dbDocumentId, clientPoStepComplete: true, commercialStatus: nextCommercialStatus, documents: [...(current.documents || []).filter((item) => item.dbDocumentId !== saved.dbDocumentId), doc], history: [...(current.history || []), { timestamp, date: timestamp.slice(0, 10), title: 'Client PO saved', description: doc.name }] }));
      setClientPoEntry(null);
      notify?.('Client PO saved to Project Documents. Vendor PO creation is now available.');
    } catch (error) { window.alert(`Could not save the Client PO: ${error.message || error}`); }
    finally { setPoUploadingId(null); }
  };
  const extractAdvanceReceipt = async (file) => {
    setAdvanceReceipt(file); setAdvanceAiNotice('');
    if (!file) return;
    setAdvanceAiBusy(true);
    if (!(file.type === 'application/pdf' || /^image\/(png|jpeg|webp)$/i.test(file.type))) {
      setAdvanceAiBusy(false); setAdvanceAiNotice('File saved for attachment. AI prefill supports PDF and image receipts; complete the form manually.'); return;
    }
    try {
      const formData = new FormData(); formData.append('file', file); formData.append('masterId', advancePrompt?.project?.id || '');
      const response = await fetch('/api/enquiry/advance-receipt', { method: 'POST', body: formData });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) throw new Error(result.error || 'Receipt extraction is unavailable.');
      const extracted = result.fields || {};
      setAdvanceForm((current) => ({ ...current, ...Object.fromEntries(['totalOrderValue', 'advanceAmount', 'paymentDate', 'paymentMode', 'referenceNo', 'bankOrParty', 'notes'].filter((key) => extracted[key] != null && extracted[key] !== '').map((key) => [key, extracted[key]])) }));
      setAdvanceAiNotice('Receipt details extracted. Review and edit every field before saving.');
    } catch (error) { setAdvanceAiNotice(`${error.message || 'Receipt extraction failed.'} You can enter the details manually.`); }
    finally { setAdvanceAiBusy(false); }
  };
  const saveAdvanceReceived = async (event) => {
    event.preventDefault();
    const project = advancePrompt?.project; if (!project) return;
    const total = Number(advanceForm.totalOrderValue) || 0; const amount = Number(advanceForm.advanceAmount) || 0;
    if (amount <= 0) { window.alert('Enter an advance amount greater than zero.'); return; }
    setAdvanceSaving(true);
    try {
      let receiptDoc = null;
      if (advanceReceipt) {
        const [savedReceipt] = await uploadEnquiryIntakeSources({ enquiryId: project.dbId, masterId: project.id, files: [advanceReceipt], categories: { [advanceReceipt.name]: 'advance-receipt' }, summaries: { [advanceReceipt.name]: `Client advance receipt · ${project.id}` } });
        receiptDoc = { id: `intake-document-${savedReceipt.dbDocumentId}`, dbDocumentId: savedReceipt.dbDocumentId, name: savedReceipt.name, kind: 'Advance Payment Receipt', source: 'Client', stage: 2, stageName: 'Order Confirmation', date: new Date().toISOString().slice(0, 10), uploadedAt: new Date().toISOString(), type: savedReceipt.mimeType, extension: `.${advanceReceipt.name.split('.').pop() || ''}`, size: savedReceipt.size, storageKey: savedReceipt.storagePath, content: '', textExtract: '' };
      }
      const details = { ...advanceForm, totalOrderValue: total, advanceAmount: amount, balanceAmount: Math.max(0, total - amount), receiptDocumentId: receiptDoc?.dbDocumentId || project.advanceDetails?.receiptDocumentId || null, receiptFileName: receiptDoc?.name || project.advanceDetails?.receiptFileName || '', advanceStatus: 'received' };
      const existingAdvanceDoc = (project.documents || []).find((doc) => doc.isAdvanceRecord || doc.kind === 'Advance Payment Record');
      const savedRecord = await saveEnquiryAdvanceRecord({ enquiryId: project.dbId, masterId: project.id, documentId: existingAdvanceDoc?.dbDocumentId, record: details, project });
      const recordText = JSON.stringify({ recordType: 'mercury-advance-payment-v1', record: details }, null, 2);
      const recordDoc = { id: `intake-document-${savedRecord.id}`, dbDocumentId: savedRecord.id, name: `Advance_Payment_${project.id}.pdf`, kind: 'Advance Payment Record', source: 'Admin', stage: 2, stageName: 'Order Confirmation', date: new Date().toISOString().slice(0, 10), uploadedAt: new Date().toISOString(), type: 'application/pdf', extension: '.pdf', storageKey: savedRecord.storagePath, content: recordText, textExtract: recordText, isAdvanceRecord: true, advanceRecord: details };
      const timestamp = new Date().toISOString();
      await saveEnquiryAdvance({ enquiryId: project.dbId, advanceStatus: 'received', advanceDetails: details, commercialStatus: 'Advance Received' });
      updateProject(project, (current) => ({ ...current, advanceStatus: 'received', advanceDetails: details, advanceStepComplete: true, stageIndex: 3, status: 'Vendor fulfilment confirmed', commercialStatus: 'Advance Received', documents: [...(current.documents || []).filter((doc) => !doc.isAdvanceRecord && doc.kind !== 'Advance Payment Record'), ...(receiptDoc ? [receiptDoc] : []), recordDoc], history: [...(current.history || []), { timestamp, date: timestamp.slice(0, 10), title: 'Client advance received', description: `Advance recorded · ₹${amount.toLocaleString('en-IN')}` }, { timestamp, date: timestamp.slice(0, 10), title: 'Moved to Vendor Management', description: 'Advance payment was saved; the enquiry is ready for vendor assignment.' }] }));
      if (amount > total) notify?.('Advance saved. The advance amount is greater than the total order value; please review the balance.');
      else notify?.('Advance payment approved. Moved to Vendor Management.');
      setAdvancePrompt(null);
    } catch (error) { window.alert(`Could not save the advance record: ${error.message || error}`); }
    finally { setAdvanceSaving(false); }
  };
  const saveNotReceivedAdvance = async (event) => {
    event.preventDefault(); const project = advancePrompt?.project; if (!project || !advanceForm.notes.trim()) return;
    const details = { notes: advanceForm.notes.trim() };
    if (await persistAdvanceDecision(project, 'not_received', details)) setAdvancePrompt(null);
  };
  const advanceProject = async (project) => {
  if (!isAdmin) return;

  if (project.stageIndex === 1 && project.proposalStatus !== 'Accepted') {
    window.alert('Record the proposal outcome first. Use Accepted to move this enquiry to Order Confirmation.');
    return;
  }

  if (project.stageIndex === 2 && !project.clientPoDocumentId && !project.documents?.some((doc) => doc.isClientPo) && !['received', 'not_received'].includes(project.advanceStatus)) {
    if (!window.confirm('No Client PO or advance is recorded. Continue to Vendor Management anyway?')) return;
  }
    const timestamp = new Date().toISOString(); const now = timestamp.slice(0, 10);
    if (project.stageIndex === 4) {
      updateProject(project, (current) => ({ ...current, executionActive: true, division: divisionLabel, status: 'In execution', convertedAt: timestamp, fulfillmentStatus: current.fulfillmentStatus || (/product|spare|supply/i.test(`${current.jobType} ${current.category} ${current.service}`) ? 'Inventory / Sourcing' : 'Mobilizing / Travelling'), paymentStatus: current.paymentStatus || 'Pending Advance', vendorStatus: current.vendorStatus || 'Waiting for Vendor Response', history: [...(current.history || []), { date: now, timestamp, title: 'Converted to Execution Details', description: `${divisionLabel} client confirmation and vendor management complete; project is now active for fulfillment.` }] }));
      setSelectedId(null); return;
    }
    const next = project.stageIndex + 1;
    updateProject(project, (current) => ({ ...current, stageIndex: next, proposalStatus: project.stageIndex === 0 && !current.proposalStatus ? 'Pending' : current.proposalStatus, status: ['Awaiting admin review', 'Proposal approved', 'Client order confirmed', 'Vendor fulfilment confirmed', 'Ready for invoicing & closing'][next], history: [...(current.history || []), { date: now, timestamp, title: `${stages[project.stageIndex].label} approved`, description: `Advanced to ${stages[next].label}.` }] }));
  };
  const saveOutcome = async (project, proposalStatus, patch = {}) => {
    if (!isAdmin || !project || proposalActionId) return;
    setProposalActionId(project.id);
    try {
      const timestamp = new Date().toISOString();
      updateProject(project, (current) => ({ ...current, proposalStatus, ...patch, history: [...(current.history || []), { timestamp, date: timestamp.slice(0, 10), title: `Proposal ${proposalStatus.toLowerCase()}`, description: patch.dropReason ? `Proposal dropped · ${patch.dropReason}` : `Proposal outcome recorded as ${proposalStatus}.` }] }));
      return true;
    } catch (error) { notify?.(`Could not save proposal outcome: ${error.message}`); return false; }
    finally { setProposalActionId(null); }
  };
  const archiveProposalOutcome = async (project, outcome, reason = '') => {
    const timestamp = new Date().toISOString();
    const tag = outcome === 'Not Accepted' ? 'Proposal Not Accepted' : 'Dropped';
    const saved = await saveOutcome(project, outcome, { ...(reason ? { dropReason: reason } : {}), archived: true, archiveType: 'Stopped', status: tag, caseStudyTag: tag, stoppedAt: timestamp, stoppedAtStage: project.stageIndex });
    if (saved) { setOutcomePrompt(null); setDropReasonDraft(''); onOpenCaseStudy?.(); }
  };
  const recordDropped = async (project) => {
    const reason = dropReasonDraft.trim();
    if (!reason) return;
    await archiveProposalOutcome(project, 'Dropped', reason);
  };
  const recordAccepted = async (project) => {
    const saved = await saveOutcome(project, 'Accepted', { proposalNextStepReady: false });
    if (!saved) return;
    setCelebrationId(project.id);
    window.setTimeout(() => setCelebrationId((current) => current === project.id ? null : current), 2600);
  };
  const skipProforma = async (project) => {
    const timestamp = new Date().toISOString();
    updateProject(project, (current) => ({ ...current, stageIndex: 2, status: 'Client order confirmed', commercialStatus: current.commercialStatus || 'Awaiting Client PO', history: [...(current.history || []), { timestamp, date: timestamp.slice(0, 10), title: 'Accepted proposal · PI skipped', description: 'Admin chose to skip the Proforma Invoice and continue to Order Confirmation.' }] }));
  };
  const startProforma = async (project) => {
    if (!isAdmin || proformaGeneratingId) return;
    setProformaGeneratingId(project.id);
    try {
    const base = emptyAnalysisReport(project.id);
    const proposal = project.aiProposal || project.analysisReport || base;
    const items = proposal.items?.length ? proposal.items : [{ itemNo: 1, description: project.service || project.item || project.job || 'Supply / services as agreed', qty: null, unit: null, unitRate: null, currency: 'INR', notes: project.summary || '' }];
    let generated = null;
    try {
      const compactProject = { id: project.id, division: divisionLabel, client: project.client, site: project.site, vessel: project.vessel, service: project.service, item: project.item, jobType: project.jobType, category: project.category, referenceNo: project.referenceNo, clientReference: project.clientReference, email: project.email, phone: project.phone, summary: project.summary, documents: (project.documents || []).map((doc) => ({ name: doc.name, kind: doc.kind, content: String(doc.textExtract || doc.content || '').slice(0, 3000) })).slice(0, 12) };
      const response = await fetch('/api/enquiry/proforma', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project: compactProject, source: proposal, createdDate: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) }) });
      const result = await response.json();
      if (!response.ok || !result.report) throw new Error(result.error || 'Proforma Invoice generation failed.');
      generated = result.report;
    } catch (error) { notify?.(`A prefilled editable PI draft is ready (${error.message}).`); }
    const invoice = normalizeAnalysisReport({ ...base, ...proposal, ...(generated || {}), masterId: project.id, reportTitle: 'Proforma Invoice', subjectLine: `Proforma Invoice for ${project.client}`, status: 'Approved', overview: { ...base.overview, ...(proposal.overview || {}), ...(generated?.overview || {}), partyName: project.client, division: divisionLabel, jobType: project.jobType || project.category, location: project.site || project.vessel }, items: generated?.items?.length ? generated.items : items, commercialTermsPoints: generated?.commercialTermsPoints?.length ? generated.commercialTermsPoints : proposal.commercialTermsPoints?.length ? proposal.commercialTermsPoints : ['Payment due as per the agreed commercial terms.', 'This proforma invoice is subject to final order confirmation.'], sectionHeadings: { overview: 'Client & Invoice Details', equipment: 'Equipment & Technical Details', scope: 'Invoice Scope & Pricing Schedule', commercialTerms: 'Payment Terms & Conditions', signatory: 'Authorized Signatory', ...(generated?.sectionHeadings || {}) } }, { masterId: project.id });
    setAnalysisReportState({ project, doc: { id: `proforma-${project.id}`, dbDocumentId: project.proformaInvoiceDocumentId || null }, report: invoice, reportKind: 'invoice', reportLabel: 'Proforma Invoice', startEditing: true, intakeSources: { uploadedFiles: [], pastedText: null, sourceLinks: [] } });
    } finally {
      setProformaGeneratingId(null);
    }
  };
  const confirmStop = (event) => {
    event.preventDefault();
    if (!stopProject || !stopReason.trim() || !isAdmin) return;
    const timestamp = new Date().toISOString(); const now = timestamp.slice(0, 10);
    updateProject(stopProject, (current) => ({ ...current, archived: true, archiveType: 'Stopped', status: 'Stopped', stoppedAtStage: current.stageIndex, stoppedAt: timestamp, stopReason: stopReason.trim(), stopNote: stopNote.trim(), history: [...(current.history || []), { date: now, timestamp, title: `Stopped at Stage ${current.stageIndex + 1} and sent to Case Study`, description: `${stopReason.trim()}${stopNote.trim() ? ` · ${stopNote.trim()}` : ''}` }] }));
    setStopProject(null); setStopReason(''); setStopNote(''); setSelectedId(null); onOpenCaseStudy?.();
  };
  const deleteProject = async (project) => {
    if (!isAdmin || !project || !onDeleteProject) return;
    const deleted = await onDeleteProject(project);
    if (!deleted) return;
    await Promise.allSettled((project.documents || []).filter((doc) => doc.storageKey).map((doc) => deleteMarineFilePayload(doc.storageKey)));
    setSelectedId(null); setDocumentsProjectId(null); setMenuId(null);
  };

    const saveClientConfirmation = (event) => {
    event.preventDefault();
    if (!isAdmin || !selected) return;

    const form = event.currentTarget;
    const data = new FormData(form);
    const status = event.nativeEvent.submitter?.value || 'Pending';
    const timestamp = new Date().toISOString();

    const confirmation = {
      source: String(data.get('source') || ''),
      date: String(data.get('date') || ''),
      reference: String(data.get('reference') || '').trim(),
      link: String(data.get('link') || '').trim(),
      notes: String(data.get('notes') || '').trim(),
      status,
      updatedAt: timestamp,
    };

    updateProject(selected, (current) => ({
      ...current,
      clientConfirmation: confirmation,
      history: [
        ...(current.history || []),
        {
          date: timestamp.slice(0, 10),
          timestamp,
          title: status === 'Confirmed'
            ? 'Client confirmation recorded'
            : 'Client confirmation details saved',
          description: `${confirmation.source} · ${confirmation.notes || confirmation.reference || 'No additional details'}`,
        },
      ],
    }));
  };

  const openClientConfirmationDocuments = (project) => {
    openDocuments(project);
  };

  const saveDraft = (event) => {
    event.preventDefault();
    if (!selected || !draft) return;
    const timestamp = new Date().toISOString();
    updateProject(selected, (current) => ({ ...current, ...draft, ...(isSiteBased ? { site: draft.vessel } : {}), division: divisionLabel, adminOverrides: { ...(current.adminOverrides || {}), client: true, vessel: true, summary: true, service: true }, extractedDetails: { ...current.extractedDetails, requestedWork: draft.service, category: draft.category }, history: [...(current.history || []), { date: timestamp.slice(0, 10), timestamp, title: 'Admin edited project details', description: `Confirmed client, ${divisionConfig?.entityLabel?.split('/').pop()?.trim() || 'vessel'}, category, and scope.` }] }));
    setEditing(false); setDraft(null);
  };
  const addProjectDocuments = async (event) => {
    event.preventDefault();
    if (!documentsProject || !isAdmin || documentBusy) return;
    const note = documentNote.trim();
    const link = documentLink.trim();
    if (!pendingFiles.length && !note && !link) return;
    const unsupportedFile = pendingFiles.find(({ file }) => !ALLOWED_FILE.test(file.name));
    if (unsupportedFile) { window.alert(`${unsupportedFile.file.name} is not a supported file type.`); return; }
    setDocumentBusy(true);
    try {
      const timestamp = new Date().toISOString();
      const additions = [];
      for (const pending of pendingFiles) {
        const { file } = pending;
        if (!documentsProject.dbId) throw new Error('This enquiry is missing its database link, so the document cannot be stored permanently. Refresh the page and try again.');
        const [savedFile] = await uploadEnquiryIntakeSources({ enquiryId: documentsProject.dbId, masterId: documentsProject.id, files: [file] });
        const id = `file-${savedFile.dbDocumentId}`;
        const storageKey = savedFile.storagePath;
        const extension = `.${file.name.split('.').pop()?.toLowerCase() || ''}`;
        const textExtract = /\.(txt|md|csv)$/i.test(file.name) ? await file.text() : '';
        additions.push({ id, dbDocumentId: savedFile.dbDocumentId, storageKey, name: file.name, size: file.size, type: file.type || 'application/octet-stream', extension, uploadedAt: timestamp, date: timestamp.slice(0, 10), stage: documentsProject.stageIndex, source: 'Admin', kind: 'Project attachment', textExtract, content: textExtract });
      }
      if (note) {
        const savedNote = await createEnquiryTextAttachment({ enquiryId: documentsProject.dbId, masterId: documentsProject.id, name: documentName, text: note, kind: 'Admin note' });
        additions.push({ ...savedNote, stage: documentsProject.stageIndex, source: 'Admin' });
      }
      if (link) {
        if (!/^https?:\/\//i.test(link)) throw new Error('Enter a valid link starting with http:// or https://.');
        const savedLink = await createEnquiryTextAttachment({ enquiryId: documentsProject.dbId, masterId: documentsProject.id, name: documentLinkName || 'Saved enquiry link.txt', text: link, kind: 'Saved link' });
        additions.push({ ...savedLink, stage: documentsProject.stageIndex, source: 'Admin', type: 'text/uri-list', externalUrl: link });
      }
      const latest = allProjects.find((project) => project.id === documentsProject.id) || documentsProject;
      const docs = [...(latest.documents || []), ...additions];
      updateProject(latest, (current) => ({ ...current, documents: [...(current.documents || []), ...additions], history: [...(current.history || []), { date: timestamp.slice(0, 10), timestamp, title: `Added ${additions.length} enquiry attachment${additions.length === 1 ? '' : 's'}`, description: additions.map((doc) => doc.name).join(', ') }] }));
      setPendingFiles([]); setDocumentNote(''); setDocumentName(''); setDocumentLink(''); setDocumentLinkName('');
    } catch (error) {
      console.error('Enquiry attachment save failed:', error);
      window.alert(error.message || 'Could not save the attachments. Please try again.');
    } finally { setDocumentBusy(false); }
  };
  const renameProjectDocument = (project, doc) => {
    if (!isAdmin) return;
    const name = window.prompt('Rename project document', doc.name || '');
    if (!name?.trim() || name.trim() === doc.name) return;
    const timestamp = new Date().toISOString();
    if (doc.dbDocumentId) void renameEnquiryDocument(doc.dbDocumentId, name.trim()).catch((error) => notify?.(error.message || 'Could not rename saved document.'));
    updateProject(project, (current) => ({ ...current, documents: (current.documents || []).map((item) => item.id === doc.id ? { ...item, name: name.trim(), updatedAt: timestamp } : item), history: [...(current.history || []), { timestamp, date: timestamp.slice(0, 10), title: 'Project document renamed', description: `${doc.name} → ${name.trim()}` }] }));
  };
  const removeProjectDocument = async (project, doc) => {
    if (!isAdmin) return;
    try {
      if (doc.dbDocumentId && doc.storageKey) await deleteEnquiryIntakeSource({ dbDocumentId: doc.dbDocumentId, storagePath: doc.storageKey });
      else if (doc.dbDocumentId) await deleteSavedIntakeDocument(doc.dbDocumentId, doc.localPath);
      else if (doc.localPath) {
        const response = await fetch(localIntakeFileUrl(doc.localPath), { method: 'DELETE' });
        if (!response.ok && response.status !== 404) throw new Error('Could not delete the saved intake file.');
      }
      if (doc.storageKey) await deleteMarineFilePayload(doc.storageKey);
    } catch (error) {
      window.alert(error.message || 'Could not delete this document.');
      return;
    }
    const timestamp = new Date().toISOString();
    const docs = (project.documents || []).filter((item) => item.id !== doc.id);
    const analyzed = analyzeMarineProjectDocuments({ ...project, documents: docs }, timestamp);
    updateProject(project, (current) => ({ ...analyzeMarineProjectDocuments({ ...current, documents: docs }, timestamp), history: [...(current.history || []), { date: timestamp.slice(0, 10), timestamp, title: 'Removed and re-synced project document', description: `${doc.name} removed; project scope refreshed from ${docs.length} remaining attachment${docs.length === 1 ? '' : 's'}. ${analyzed.documentAnalysis.highlights.join(' · ')}` }] }));
  };
  const exportCsv = () => {
    const headings = ['Master ID', 'Client', divisionConfig?.entityLabel || 'Vessel', 'Service / Item', 'Stage', 'Status', 'Date'];
    const records = filteredProjects.map((project) => [project.id, project.client, isSiteBased ? (project.site || project.plant || project.vessel) : project.vessel, project.service, stages[project.stageIndex]?.label, project.status, project.createdAt]);
    downloadCsv(`mercury-${divisionLabel.toLowerCase().replaceAll(' ', '-')}-enquiries.csv`, headings, records);
  };
  const [availableVendors, setAvailableVendors] = useState(() => {
  try {
    const saved = JSON.parse(
      localStorage.getItem('mercury-vendors') || '[]'
    );
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
});
useEffect(() => {
  const loadVendors = () => {
    try {
      const saved = JSON.parse(
        localStorage.getItem('mercury-vendors') || '[]'
      );
      setAvailableVendors(Array.isArray(saved) ? saved : []);
    } catch {
      setAvailableVendors([]);
    }
  };

  loadVendors();
  window.addEventListener('storage', loadVendors);

  return () => window.removeEventListener('storage', loadVendors);
}, []);

const divisionVendors = divisionConfig?.listVendors?.(availableVendors) || availableVendors;
const filteredVendors = divisionVendors.filter((vendor) => {
  const isAssigned = (selected?.assignedVendorIds || []).includes(vendor.id);
  const isActive = vendor.status === 'Active' || isAssigned;

  return isActive;
});

const [manualVendorDraft, setManualVendorDraft] = useState({
  name: '',
  contactPerson: '',
  phone: '',
  email: '',
});
const [vendorAddOpen, setVendorAddOpen] = useState(false);
const [vendorAddMode, setVendorAddMode] = useState('ai');
const [vendorSourceText, setVendorSourceText] = useState('');
const [vendorSourceUrl, setVendorSourceUrl] = useState('');
const [vendorSourceFiles, setVendorSourceFiles] = useState([]);
const vendorSourceFileInputRef = useRef(null);
const [vendorExtracting, setVendorExtracting] = useState(false);
const [vendorExtractError, setVendorExtractError] = useState('');
const [vendorReviewDraft, setVendorReviewDraft] = useState(null);

const addVendorSourceFiles = (inputFiles) => {
  const additions = Array.from(inputFiles || []);
  if (vendorSourceFiles.length + additions.length > 8) { setVendorExtractError('Add no more than 8 vendor files at a time.'); return; }
  const tooLarge = additions.find((file) => file.size > 20 * 1024 * 1024);
  if (tooLarge) { setVendorExtractError(`${tooLarge.name} is larger than the 20 MB limit.`); return; }
  setVendorExtractError('');
  setVendorSourceFiles((current) => [...current, ...additions]);
};


const addManualProjectVendor = (project, vendorValues = manualVendorDraft, sourceDocuments = [], sourceProfile = {}) => {
  if (!isAdmin || !vendorValues.name.trim()) return;

  const timestamp = new Date().toISOString();
  const clean = {
    name: vendorValues.name.trim(), contactPerson: (vendorValues.contactPerson || '').trim(),
    phone: (vendorValues.phone || '').trim(), email: (vendorValues.email || '').trim(),
    location: (vendorValues.location || '').trim(), capabilities: Array.isArray(vendorValues.capabilities) ? vendorValues.capabilities : [],
    brands: (vendorValues.brands || '').trim(), notes: (vendorValues.notes || '').trim(), status: 'Active',
    ...sourceProfile,
  };
  let stored = [];
  try { stored = JSON.parse(localStorage.getItem('mercury-vendors') || '[]'); if (!Array.isArray(stored)) stored = []; } catch { stored = []; }
  const existing = stored.find((vendor) => vendor.name?.trim().toLowerCase() === clean.name.toLowerCase() && ((!clean.email && !vendor.email) || vendor.email?.trim().toLowerCase() === clean.email.toLowerCase()));
  const vendor = existing
    ? { ...existing, ...Object.fromEntries(Object.entries(clean).filter(([, value]) => value !== '' && (!Array.isArray(value) || value.length))), updatedAt: timestamp }
    : { ...clean, id: `VEN-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, createdAt: timestamp, updatedAt: timestamp };
  const nextVendors = existing ? stored.map((item) => item.id === existing.id ? vendor : item) : [vendor, ...stored];
  localStorage.setItem('mercury-vendors', JSON.stringify(nextVendors));
  setAvailableVendors(nextVendors);
  updateProject(project, (current) => ({
    ...current,
    documents: [...(current.documents || []), ...sourceDocuments],
    history: [
      ...(current.history || []),
      {
        date: timestamp.slice(0, 10),
        timestamp,
        title: existing ? 'Vendor profile updated in Vendors directory' : 'Vendor profile saved to Vendors directory',
        description: `${vendor.name} · Ready for project assignment`,
      },
    ],
  }));

  setManualVendorDraft({
    name: '',
    contactPerson: '',
    phone: '',
    email: '',
  });
};

const extractVendorProfile = async (overrides = {}) => {
  if (!isAdmin || vendorExtracting) return;
  setVendorExtracting(true); setVendorExtractError('');
  try {
    const body = new FormData();
    const sourceText = overrides.text ?? vendorSourceText;
    const sourceUrls = overrides.urls ?? (overrides.url !== undefined ? (overrides.url ? [overrides.url] : []) : vendorSourceUrl.split(/[\n]+/).map((url) => url.trim()).filter(Boolean));
    const sourceFiles = overrides.files ?? vendorSourceFiles;
    body.append('text', sourceText);
    body.append('urls', JSON.stringify(sourceUrls));
    sourceFiles.forEach((file) => body.append('files', file, file.name));
    const response = await fetch('/api/vendors/extract', { method: 'POST', body });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.success || !result.profile) throw new Error(result.error || `Vendor extraction returned ${response.status}.`);
    const p = result.profile;
    setVendorReviewDraft({ name: p.name || '', contactPerson: p.contact_person || '', phone: p.phone || '', email: p.email || '', location: p.location || '', capabilities: Array.isArray(p.capabilities) ? p.capabilities : [], brands: p.brands || '', notes: p.notes || '' });
  } catch (error) { setVendorExtractError(error.message || 'Could not extract vendor details.'); }
  finally { setVendorExtracting(false); }
};

const saveExtractedVendor = async (project) => {
  if (!vendorReviewDraft?.name?.trim() || !isAdmin) return;
  const now = new Date().toISOString();
  const sourceDocuments = [];
  try {
    for (const file of vendorSourceFiles) {
      const id = `vendor-source-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const storageKey = `${project.id}/${id}`;
      await saveMarineFilePayload(storageKey, file);
      sourceDocuments.push({ id, name: file.name, kind: 'Vendor profile source', stage: 3, stageName: 'Vendor Management', date: now.slice(0, 10), uploadedAt: now, type: file.type || 'application/octet-stream', extension: `.${file.name.split('.').pop()}`, size: file.size, source: 'Admin', storageKey });
    }
    const sourceUrls = vendorSourceUrl.split(/[\n]+/).map((url) => url.trim()).filter(Boolean);
    const profileSourceDocuments = [];
    for (const [index, file] of vendorSourceFiles.entries()) {
      const id = `VENDOR-SOURCE-${Date.now()}-${index}`;
      const storageKey = `vendor-directory/${project.id}/${id}`;
      await saveMarineFilePayload(storageKey, file);
      profileSourceDocuments.push({ id, name: file.name, type: file.type || 'application/octet-stream', size: file.size, storageKey, addedAt: now });
    }
    if (vendorSourceText.trim() || sourceUrls.length) {
      const content = [vendorSourceText.trim() && `Source text:\n${vendorSourceText.trim()}`, ...sourceUrls.map((url) => `Source link: ${url}`)].filter(Boolean).join('\n\n');
      sourceDocuments.push({ id: `vendor-source-note-${Date.now()}`, name: 'Vendor_Profile_Source.txt', kind: 'Vendor profile source', stage: 3, stageName: 'Vendor Management', date: now.slice(0, 10), uploadedAt: now, type: 'text/plain', extension: '.txt', size: new Blob([content]).size, source: 'Admin', content, reference: sourceUrls[0] || undefined });
    }
    sourceUrls.forEach((url, index) => sourceDocuments.push({ id: `vendor-source-link-${Date.now()}-${index}`, name: `Vendor source link ${index + 1}`, kind: 'Vendor profile link', stage: 3, stageName: 'Vendor Management', date: now.slice(0, 10), uploadedAt: now, type: 'text/uri-list', source: 'Admin', content: `Source link: ${url}`, externalUrl: url }));
    addManualProjectVendor(project, vendorReviewDraft, sourceDocuments, { sourceLinks: sourceUrls, sourceText: vendorSourceText.trim(), sourceDocuments: profileSourceDocuments });
    setVendorReviewDraft(null); setVendorSourceText(''); setVendorSourceUrl(''); setVendorSourceFiles([]); setVendorAddOpen(false);
  } catch (error) { setVendorExtractError(error.message || 'Could not save vendor source documents.'); }
};

const removeManualProjectVendor = (project, vendorId) => {
  if (!isAdmin) return;

  const timestamp = new Date().toISOString();

  updateProject(project, (current) => {
    const removed = (current.assignedManualVendors || [])
      .find((vendor) => vendor.id === vendorId);

    return {
      ...current,
      assignedManualVendors: (current.assignedManualVendors || [])
        .filter((vendor) => vendor.id !== vendorId),
      history: [
        ...(current.history || []),
        {
          date: timestamp.slice(0, 10),
          timestamp,
          title: 'Manual vendor removed',
          description: `Removed ${removed?.name || 'manual vendor'} from this Marine project.`,
        },
      ],
    };
  });
};


const saveVendorConfirmation = (project, event) => {
  event.preventDefault();
  if (!isAdmin) return;

  const data = new FormData(event.currentTarget);
  const timestamp = new Date().toISOString();

  const confirmation = {
    vendorId: String(data.get('vendorId') || ''),
    vendorName: '',
    status: String(data.get('status') || 'Pending'),
    date: '',
    reference: '',
    notes: '',
    updatedAt: timestamp,
  };

  if (!confirmation.vendorId) return;
  const assigned = [
    ...availableVendors.filter((vendor) => (project.assignedVendorIds || []).includes(vendor.id)),
    ...(project.assignedManualVendors || []),
  ];
  confirmation.vendorName = assigned.find((vendor) => vendor.id === confirmation.vendorId)?.name || 'Selected vendor';

  updateProject(project, (current) => {
    const existing = current.vendorConfirmations || [];

    const previous = existing.find(
      (item) => item.vendorId === confirmation.vendorId
    );

    return {
      ...current,
      vendorStatus: confirmation.status,
      selectedVendorId: confirmation.vendorId,
      vendorConfirmations: [
        ...existing.filter(
          (item) => item.vendorId !== confirmation.vendorId
        ),
        confirmation,
      ],
      history: [
        ...(current.history || []),
        {
          date: timestamp.slice(0, 10),
          timestamp,
          title: previous
            ? 'Vendor confirmation updated'
            : `Vendor ${confirmation.status.toLowerCase()}`,
          description: `${confirmation.vendorName} · ${confirmation.status}`,
        },
      ],
    };
  });
};


const selectVendor = async (project) => {
  if (!isAdmin || vendorSelecting) return;
  const vendorId = selectedVendorIdsDraft[0];
  const vendor = availableVendors.find((item) => item.id === vendorId);
  if (!vendor) { window.alert('Choose a saved vendor first.'); return; }
  setVendorSelecting(true);
  const selectedProject = { ...project, assignedVendorIds: [vendor.id], selectedVendorId: vendor.id, vendorSelectionSubmitted: true };
  if (project.stageIndex === 2) {
    try {
      const verification = await divisionConfig.verifyVendor({ ...project, division: divisionLabel }, vendor);
      const timestamp = new Date().toISOString();
      updateProject(project, (current) => ({ ...current, assignedVendorIds: [vendor.id], selectedVendorId: vendor.id, vendorSelectionSubmitted: true, vendorVerification: verification, history: [...(current.history || []), { timestamp, date: timestamp.slice(0, 10), title: 'Vendor selected and verified for PO', description: vendor.name }] }));
      notify?.(`${vendor.name} verified and selected. Create the Vendor PO when ready.`);
    } catch (error) { window.alert(error.message || 'Could not verify this vendor.'); }
    finally { setVendorSelecting(false); }
    return;
  }
  try {
    await createVendorDocument(selectedProject, 'RFQ', vendor);
  } finally { setVendorSelecting(false); }
};

const createPurchaseOrderForProject = async (project) => {
  if (!isAdmin || vendorPoGeneratingId) return;
  if (!project.clientPoStepComplete) {
    notify?.('Complete or skip the Client PO step before creating a Vendor PO.');
    return;
  }
  const assignedVendors = [
    ...availableVendors.filter((vendor) => (project.assignedVendorIds || []).includes(vendor.id)),
    ...(project.assignedManualVendors || []),
  ];
  const vendor = assignedVendors.find((item) => item.id === project.selectedVendorId) || (assignedVendors.length === 1 ? assignedVendors[0] : null);
  if (!vendor) {
    openDrawer(project);
    setDrawerTab('Details');
    setSelectedVendorIdsDraft([]);
    notify?.('Select a saved vendor or add one manually/by AI before creating the Purchase Order.');
    return;
  }
  setVendorPoGeneratingId(project.id);
  try { await createVendorDocument(project, 'PO', vendor); }
  finally { setVendorPoGeneratingId(null); }
};

const approveVendorPoDraft = async () => {
  if (!vendorPoDraft || vendorPoSaving) return;
  const { project, vendor, data, savedDocument } = vendorPoDraft;
  if (!data?.poNumber || !data.items?.length) { notify?.('Add a PO number and at least one line item before approving.'); return; }
  setVendorPoSaving(true);
  try {
    const oldDocument = savedDocument || (project.documents || []).find((doc) => doc.isVendorPo && (doc.vendorId === vendor.id || doc.vendorName === vendor.name));
    const saved = await saveEnquiryVendorPurchaseOrder({ enquiryId: project.dbId, masterId: project.id, documentId: oldDocument?.dbDocumentId, data, vendor, project });
    const now = new Date().toISOString();
    const doc = { id: `intake-document-${saved.id}`, dbDocumentId: saved.id, storageKey: saved.storagePath, name: saved.fileName, kind: 'Purchase Order', isVendorPo: true, vendorId: vendor.id, vendorName: vendor.name, vendorPoData: data, stage: 2, stageName: 'Order Confirmation', source: 'Company', type: 'application/pdf', extension: '.pdf', createdAt: now, date: now.slice(0, 10) };
    updateProject(project, (current) => ({ ...current, selectedVendorId: vendor.id, assignedVendorIds: [...new Set([...(current.assignedVendorIds || []), vendor.id])], vendorSelectionSubmitted: true, commercialStatus: 'Vendor PO Issued', vendorPoStepComplete: true, vendorPoDocumentId: saved.id, vendorAmount: vendorPoTotal(data), vendorPoData: data, documents: [...(current.documents || []).filter((item) => item.id !== oldDocument?.id && item.dbDocumentId !== oldDocument?.dbDocumentId && !(item.isVendorPo && (item.vendorId === vendor.id || item.vendorName === vendor.name))), doc], history: [...(current.history || []), { timestamp: now, date: now.slice(0, 10), title: 'Vendor Purchase Order approved', description: `${doc.name} saved to project documents. Vendor order total: ${vendorPoMoney(vendorPoTotal(data), data.currency)}.` }] }));
    setVendorPoDraft((current) => current ? { ...current, savedDocument: doc, edit: false } : null);
    setSelectedId(project.id);
    setDocumentsProjectId(project.id);
    setOpenDocumentId(doc.id);
    notify?.('Approved Vendor PO saved to Project Documents.');
  } catch (error) { notify?.(`Could not save the Vendor PO: ${error.message || error}`); }
  finally { setVendorPoSaving(false); }
};

  return <div className="marine-clean-page">
    <header className="marine-clean-header"><div className="division-heading"><span className="division-heading-icon"><DivisionIcon size={18}/></span><div><h2>{divisionConfig?.heading || `${divisionLabel} Enquiries`}</h2><p>{divisionConfig?.subtitle || 'Track intake, proposal, client confirmation, vendor management, then convert to execution'}</p></div></div></header>

    <DivisionStageCards stages={stages} counts={stageCounts} activeStage={activeStage} onSelect={setActiveStage}/>

    <DivisionToolbar query={query} setQuery={setQuery} placeholder={divisionConfig?.searchPlaceholder} count={filteredProjects.length} onExport={exportCsv} onClear={() => { setQuery(''); setActiveStage('all'); }}/>

    <div className="marine-all-stage-row"><button className={activeStage === 'all' ? 'active' : ''} onClick={() => setActiveStage('all')}>All Stages <span>{activeProjects.length}</span></button><span>{activeStage === 'all' ? `Showing every active ${divisionLabel} enquiry` : `Showing ${stages[activeStage].label}`}</span></div>

    <DivisionEnquiriesTable><table className="marine-clean-table marine-minimal-table"><thead><tr><th>MASTER ID</th><th>{clientSiteLabel}</th><th>SERVICE / ITEM</th><th>STAGE</th><th>ADVANCE</th><th>DOCS</th><th>DATE</th><th className="marine-actions-heading">ACTIONS</th></tr></thead><tbody>
    {filteredProjects.map((project) => {
      const proposalOutcomeReady = project.stageIndex === 1 && hasSavedProposal(project);
      const hasVendorPurchaseOrder = Boolean(project.vendorPoStepComplete || project.vendorPoDocumentId || project.documents?.some((doc) => doc.isVendorPo || doc.kind === 'Purchase Order'));
      const advanceLabel = project.advanceStatus === 'received' ? 'Advance Done' : project.advanceStatus === 'not_received' ? 'Not Received' : '—';
      return <tr key={project.id} onClick={() => openDrawer(project)}><td><button className="marine-id-button" onClick={(event) => { event.stopPropagation(); openDrawer(project); }}>{project.id}</button></td><td><b>{project.client}</b><small>{isSiteBased ? (project.site || project.plant || project.vessel) : project.vessel} · {project.job || project.item || project.service}</small></td><td><span>{project.service || project.item}</span><small>{project.category}{project.serviceCatalogItem ? ` · ${project.serviceCatalogItem}` : ''}</small></td><td><span className={`marine-stage-pill stage-${project.stageIndex}`}>{project.stageIndex + 1}. {stages[project.stageIndex]?.label}</span>{project.stageIndex === 1 && project.proposalStatus && <small className="proposal-outcome-badge">{project.proposalStatus}</small>}</td><td>{project.advanceStatus ? <span className={`advance-status-pill advance-${project.advanceStatus}`}>{advanceLabel}</span> : <span className="muted">—</span>}</td><td><button className="marine-doc-count" onClick={(event) => { event.stopPropagation(); openDocuments(project); }}><Link2 size={13}/>{project.documents?.length || 0} files</button></td><td>{formatDate(project.createdAt)}</td><td className="marine-actions-cell" onClick={(event) => event.stopPropagation()}><div className="marine-table-actions">
        {project.stageIndex === 2 && isAdmin ? <div className="proposal-outcome-actions order-confirmation-row-actions">
          {!project.clientPoStepComplete ? <>
            <button onClick={(event) => { event.stopPropagation(); openClientPoEntry(project); }}>Upload Client PO</button>
            <button onClick={(event) => { event.stopPropagation(); skipClientPo(project); }}>Skip</button>
          </> : !hasVendorPurchaseOrder ? <>
            <button className="marine-ai-inline" disabled={vendorPoGeneratingId === project.id} onClick={(event) => { event.stopPropagation(); void createPurchaseOrderForProject(project); }}>{vendorPoGeneratingId === project.id ? 'Creating draft…' : 'Create PO to Vendor (AI)'}</button>
          </> : !project.advanceStatus ? <>
            <button disabled={advanceSaving || advanceAiBusy} onClick={(event) => { event.stopPropagation(); openAdvancePrompt(project, 'received'); }}>Advance Received</button>
            <button disabled={advanceSaving} onClick={(event) => { event.stopPropagation(); openAdvancePrompt(project, 'not_received'); setAdvanceForm((current) => ({ ...current, notes: '' })); }}>Not Received</button>
          </> : <>
            <span className={`advance-status-pill advance-${project.advanceStatus}`}>{advanceLabel}</span>
            <button className="marine-next-inline" disabled={!isAdmin} onClick={(event) => { event.stopPropagation(); advanceProject(project); }}>Next →</button>
          </>}
          {moreActionsMenu(project)}
        </div> : proposalOutcomeReady && isAdmin ? project.proposalStatus === 'Accepted' ? <div className="proposal-outcome-actions accepted-next-actions">{!project.proposalNextStepReady ? <button className="marine-next-inline" onClick={(event) => { event.stopPropagation(); const timestamp = new Date().toISOString(); updateProject(project, (current) => ({ ...current, proposalNextStepReady: true, history: [...(current.history || []), { timestamp, date: timestamp.slice(0, 10), title: 'Proposal accepted · continue', description: 'Admin continued to the Proforma Invoice decision.' }] })); }}>Next →</button> : <><button disabled={Boolean(analysisReportState) || Boolean(proposalGeneratingId) || Boolean(proformaGeneratingId)} onClick={(event) => { event.stopPropagation(); void startProforma(project); }}>{proformaGeneratingId === project.id ? <><LoaderCircle size={14} className="proforma-button-spinner"/>Creating PI…</> : 'Create PI'}</button><button disabled={proposalActionId === project.id || Boolean(proformaGeneratingId)} onClick={(event) => { event.stopPropagation(); void skipProforma(project); }}>Skip</button></>}{moreActionsMenu(project)}</div> : <div className="proposal-outcome-actions"><button disabled={proposalActionId === project.id} onClick={(event) => { event.stopPropagation(); void recordAccepted(project); }}>Accepted</button><button disabled={proposalActionId === project.id} onClick={(event) => { event.stopPropagation(); setOutcomePrompt({ project, mode: 'not-accepted' }); }}>Not Accepted</button><button disabled={proposalActionId === project.id} onClick={(event) => { event.stopPropagation(); setOutcomePrompt({ project, mode: 'dropped' }); setDropReasonDraft(''); }}>Dropped</button>{moreActionsMenu(project)}</div> : project.stageIndex === 3 && isAdmin && !project.clientPoStepComplete ? <div className="proposal-outcome-actions order-confirmation-row-actions"><button onClick={(event) => { event.stopPropagation(); openClientPoEntry(project); }}>Upload Client PO</button><button onClick={(event) => { event.stopPropagation(); skipClientPo(project); }}>Skip</button>{moreActionsMenu(project)}</div> : <>{project.stageIndex === 3 && isAdmin && project.clientPoStepComplete && !hasVendorPurchaseOrder && <button className="marine-ai-inline" disabled={vendorPoGeneratingId === project.id} onClick={(event) => { event.stopPropagation(); void createPurchaseOrderForProject(project); }}>{vendorPoGeneratingId === project.id ? 'Creating draft…' : 'Create PO to Vendor (AI)'}</button>}{project.stageIndex <= 1 && primaryReportAction(project) && <button className="marine-ai-inline" disabled={primaryReportAction(project).disabled} onClick={(event) => { event.stopPropagation(); primaryReportAction(project).run(); }}><Eye size={13}/>{primaryReportAction(project).label}</button>}{project.stageIndex <= 1 && <span className="marine-actions-spacer" aria-hidden="true"/>}<button className="marine-next-inline" disabled={!isAdmin} onClick={(event) => { event.stopPropagation(); advanceProject(project); }}>{project.stageIndex === 4 ? 'Convert to Execution' : 'Next →'}</button>{moreActionsMenu(project)}</>}
      </div></td></tr>;
    })}
      {!filteredProjects.length && <tr><td colSpan="8"><div className="marine-clean-empty"><DivisionIcon size={20}/><b>No enquiries in this view</b><span>Clear filters or add a {divisionLabel} enquiry.</span></div></td></tr>}
    </tbody></table></DivisionEnquiriesTable>

    <DivisionDrawer open={!!selected} onClose={() => { setSelectedId(null); setEditing(false); }} label={`Project ${selected?.id || ''}`}>{selected && <><header className="marine-drawer-header"><div><span>{divisionLabel.toUpperCase()} PROJECT</span><h3>{selected.id}</h3><p>{selected.client} · {isSiteBased ? (selected.site || selected.plant || selected.vessel) : selected.vessel}</p></div><button className="marine-drawer-close" onClick={() => { setSelectedId(null); setEditing(false); }} aria-label="Close"><X size={18}/></button></header><div className="marine-drawer-tabs"><button className={drawerTab === 'Details' ? 'active' : ''} onClick={() => setDrawerTab('Details')}>Details</button><button className={drawerTab === 'Documents' ? 'active' : ''} onClick={() => openDocuments(selected)}>Documents <small>{selected.documents?.length || 0}</small></button><button className={drawerTab === 'History' ? 'active' : ''} onClick={() => setDrawerTab('History')}>Stage history</button></div>
      {drawerTab === 'Details' && <div className="marine-drawer-content">{editing ? <form className="marine-drawer-edit" onSubmit={saveDraft}><label>Client<input value={draft?.client || ''} onChange={(event) => setDraft((current) => ({ ...current, client: event.target.value }))}/></label><label>{divisionConfig?.entityLabel?.split('/').pop()?.trim() || 'Vessel'}<input value={draft?.vessel || ''} onChange={(event) => setDraft((current) => ({ ...current, vessel: event.target.value }))}/></label><label>Service / item<input value={draft?.service || ''} onChange={(event) => setDraft((current) => ({ ...current, service: event.target.value }))}/></label><label>Category<select value={draft?.category || ''} onChange={(event) => setDraft((current) => ({ ...current, category: event.target.value }))}><option>Service</option><option>Product</option><option>Spare parts</option><option>Service + supply</option><option>Product + spare parts</option><option>Combined</option></select></label><label>Enquiry details<textarea rows="4" value={draft?.summary || ''} onChange={(event) => setDraft((current) => ({ ...current, summary: event.target.value }))}/></label><div><button type="button" className="marine-outline-pill" onClick={() => setEditing(false)}>Cancel</button><button type="submit" className="marine-navy-pill"><Check size={14}/>Save details</button></div></form> : <><div className={`marine-drawer-stage-banner stage-${selected.stageIndex}`}><span>STAGE {selected.stageIndex + 1}</span><b>{stages[selected.stageIndex]?.label}</b><small>{selected.status}</small></div><div className="marine-drawer-detail-grid"><div><small>Service category</small><b>{selected.category}</b></div><div><small>Urgency</small><b>{selected.urgency}</b></div><div className="full"><small>Service / item</small><b>{selected.service}</b></div><div className="full"><small>Enquiry date</small><b>{formatDate(selected.createdAt)}</b></div></div>{(selected.stageIndex === 3 && selected.clientPoStepComplete || (selected.stageIndex === 2 && selected.clientPoStepComplete)) && (
  <section className="marine-vendor-assignment">

    <div className="marine-vendor-assignment-header">
      <div>
        <b>Choose or add a vendor</b>
        <small>Assign a saved vendor, or add a new profile for this project</small>
      </div>
      <span>
      {(selected.assignedVendorIds || []).length + (selected.assignedManualVendors || []).length} assigned
      </span>
    </div>

  
    {availableVendors.length === 0 ? (
      <p>No vendors available. Add vendors from the Vendors page.</p>
    ) : filteredVendors.length === 0 ? (
      <p>No vendors match the selected capability and search.</p>
    ) : (
      <div className="marine-vendor-list">
        {filteredVendors.map((vendor) => (
            <label key={vendor.id} className="marine-vendor-option">
              <input
                type="checkbox"
                checked={selectedVendorIdsDraft.includes(vendor.id)}
                disabled={!isAdmin}
                onChange={() => setSelectedVendorIdsDraft((current) => current.includes(vendor.id) ? [] : [vendor.id])}
              />

              <span>
                <b>{vendor.name}</b>
                <small>
                  {(vendor.capabilities || []).join(' · ') || 'Capabilities not specified'}
                  {vendor.location ? ` · ${vendor.location}` : ''}
                </small>
              </span>
            </label>
          ))}
      </div>
    )}

    <div className="marine-vendor-submit-row">
      <small className="marine-vendor-ai-hint"><Sparkles size={13}/>Select a vendor to verify its profile with AI and prepare the procurement proposal.</small>
      <button type="button" className="marine-navy-pill" disabled={!isAdmin || !selectedVendorIdsDraft.length || vendorSelecting} onClick={() => void selectVendor(selected)}>{vendorSelecting ? 'Checking vendor…' : 'Select'}</button>
      <button type="button" className="marine-outline-pill" disabled={!isAdmin || vendorPoGeneratingId === selected.id} onClick={() => void createPurchaseOrderForProject(selected)}>{vendorPoGeneratingId === selected.id ? 'Creating draft…' : 'Create PO to Vendor (AI)'}</button>
    </div>

    <div className="marine-manual-vendor-section">
      <div className="marine-manual-vendor-heading">
        <div><b>Add a vendor profile</b><small>Use source material for AI review, or enter details manually</small></div>
        <div className="marine-vendor-create-actions"><button type="button" className="marine-outline-pill" onClick={() => { setVendorAddOpen(true); setVendorAddMode('ai'); setVendorReviewDraft(null); setVendorExtractError(''); }}><Upload size={12}/>Add Doc</button><button type="button" className="marine-outline-pill" onClick={() => { setVendorAddOpen(true); setVendorAddMode('manual'); setVendorReviewDraft(null); setVendorExtractError(''); }}>Add Manually</button></div>
      </div>

      {vendorAddOpen && <>
        {vendorAddMode === 'ai' && <div className="marine-vendor-source-panel">
          <label>Paste vendor information<textarea rows="3" value={vendorSourceText} onChange={(e) => setVendorSourceText(e.target.value)} placeholder="Paste company profile, quotation details, contact information, or capability notes" disabled={!isAdmin}/></label>
          <label>Vendor website or profile links<textarea rows="2" value={vendorSourceUrl} onChange={(e) => setVendorSourceUrl(e.target.value)} placeholder="Add one or more links, one per line" disabled={!isAdmin}/></label>
          <div className="marine-vendor-file-input" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (isAdmin) addVendorSourceFiles(e.dataTransfer.files); }}><Upload size={14}/><span>Drop vendor documents or images here, or choose files<small>PDF, Word, PowerPoint, text, CSV, images · Up to 8 files, 20 MB each</small></span><button type="button" className="marine-outline-pill" disabled={!isAdmin} onClick={() => vendorSourceFileInputRef.current?.click()}>Choose files</button><input ref={vendorSourceFileInputRef} type="file" multiple accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.md,.csv,.xls,.xlsx,.png,.jpg,.jpeg,.webp" disabled={!isAdmin} onChange={(e) => { addVendorSourceFiles(e.target.files); e.target.value = ''; }}/></div>
          {vendorSourceFiles.length > 0 && <ul className="marine-vendor-source-files">{vendorSourceFiles.map((file, index) => <li key={`${file.name}-${file.lastModified}-${index}`}><span>{file.name}</span><button type="button" aria-label={`Remove ${file.name}`} title="Remove file" onClick={() => setVendorSourceFiles((current) => current.filter((_, fileIndex) => fileIndex !== index))}><X size={13}/></button></li>)}</ul>}
          <button type="button" className="marine-navy-pill" onClick={extractVendorProfile} disabled={!isAdmin || vendorExtracting || (!vendorSourceText.trim() && !vendorSourceUrl.trim() && !vendorSourceFiles.length)}>{vendorExtracting ? 'Extracting…' : <><Sparkles size={13}/>Analyze vendor sources</>}</button>
          {vendorExtractError && <p className="marine-vendor-error" role="alert">{vendorExtractError}</p>}
          {vendorReviewDraft && <div className="marine-vendor-review"><b>Review extracted profile</b><small>Check and edit all fields before adding the vendor.</small>
            <div className="marine-vendor-review-grid">{[['name','Vendor name'],['contactPerson','Contact person'],['phone','Phone'],['email','Email'],['location','Location'],['brands','Brands / equipment']].map(([key,label]) => <label key={key}>{label}<input value={vendorReviewDraft[key] || ''} onChange={(e) => setVendorReviewDraft((d) => ({ ...d, [key]: e.target.value }))}/></label>)}</div>
            <div className="marine-vendor-capabilities"><b>Capabilities</b>{VENDOR_SCOPES.map((scope) => <label key={scope}><input type="checkbox" checked={(vendorReviewDraft.capabilities || []).includes(scope)} onChange={() => setVendorReviewDraft((d) => ({ ...d, capabilities: d.capabilities.includes(scope) ? d.capabilities.filter((item) => item !== scope) : [...d.capabilities, scope] }))}/>{scope}</label>)}</div>
            <label className="marine-vendor-review-notes">Notes<textarea rows="2" value={vendorReviewDraft.notes || ''} onChange={(e) => setVendorReviewDraft((d) => ({ ...d, notes: e.target.value }))}/></label>
            <button type="button" className="marine-navy-pill" disabled={!vendorReviewDraft.name.trim()} onClick={() => saveExtractedVendor(selected)}><Plus size={13}/>Add vendor to this project</button>
          </div>}
        </div>}

      {vendorAddMode === 'manual' && <form
        className="marine-manual-vendor-form"
        onSubmit={(event) => {
          event.preventDefault();
          const sourceText = Object.entries(manualVendorDraft).map(([field, value]) => `${field}: ${Array.isArray(value) ? value.join(', ') : value}`).join('\n');
          setVendorSourceText(sourceText);
          setVendorSourceUrl('');
          setVendorSourceFiles([]);
          setVendorReviewDraft(null);
          setVendorAddMode('ai');
          void extractVendorProfile({ text: sourceText, url: '', files: [] });
        }}
      >
        <label>
  Vendor Name
  <input
    name="vendorName"
    value={manualVendorDraft.name}
    onChange={(event) => setManualVendorDraft((current) => ({ ...current, name: event.target.value }))}
    required
    disabled={!isAdmin}
    placeholder="Company or vendor name"
  />
</label>

        <label>
          Contact Person
          <input
            value={manualVendorDraft.contactPerson}
            onChange={(event) =>
              setManualVendorDraft((current) => ({
                ...current,
                contactPerson: event.target.value,
              }))
            }
            placeholder="Contact person"
            disabled={!isAdmin}
          />
        </label>

        <label>
          Phone
          <input
            type="tel"
            value={manualVendorDraft.phone}
            onChange={(event) =>
              setManualVendorDraft((current) => ({
                ...current,
                phone: event.target.value,
              }))
            }
            placeholder="Phone number"
            disabled={!isAdmin}
          />
        </label>

        <label>
          Email
          <input
            type="email"
            value={manualVendorDraft.email}
            onChange={(event) =>
              setManualVendorDraft((current) => ({
                ...current,
                email: event.target.value,
              }))
            }
            placeholder="Email address"
            disabled={!isAdmin}
          />
        </label>

        <label>Location<input value={manualVendorDraft.location || ''} onChange={(event) => setManualVendorDraft((current) => ({ ...current, location: event.target.value }))} placeholder="City, country" disabled={!isAdmin}/></label>
        <label>Brands / equipment<input value={manualVendorDraft.brands || ''} onChange={(event) => setManualVendorDraft((current) => ({ ...current, brands: event.target.value }))} placeholder="Brands or equipment supported" disabled={!isAdmin}/></label>
        <label className="marine-manual-vendor-capabilities">Capabilities{VENDOR_SCOPES.map((scope) => <span key={scope}><input type="checkbox" checked={(manualVendorDraft.capabilities || []).includes(scope)} onChange={() => setManualVendorDraft((current) => ({ ...current, capabilities: (current.capabilities || []).includes(scope) ? current.capabilities.filter((item) => item !== scope) : [...(current.capabilities || []), scope] }))} disabled={!isAdmin}/>{scope}</span>)}</label>
        <label className="marine-manual-vendor-notes">Notes<textarea rows="2" value={manualVendorDraft.notes || ''} onChange={(event) => setManualVendorDraft((current) => ({ ...current, notes: event.target.value }))} placeholder="Service areas, certifications, or other notes" disabled={!isAdmin}/></label>

        <button
          type="submit"
          className="marine-navy-pill"
          disabled={!isAdmin || !manualVendorDraft.name.trim()}
        >
          <Plus size={14} />
          Review with AI
        </button>
      </form>
      }</>}

      {(selected.assignedManualVendors || []).length > 0 && (
        <div className="marine-manual-vendor-list">
          <b>Project-specific vendors</b>

          {selected.assignedManualVendors.map((vendor) => (
            <div className="marine-manual-vendor-item" key={vendor.id}>
              <div>
                <b>{vendor.name}</b>
                <small>
                  {[
                    vendor.contactPerson,
                    vendor.phone,
                    vendor.email,
                  ].filter(Boolean).join(' · ') || 'No contact details'}
                </small>
              </div>

              {isAdmin && (
                <button
                  type="button"
                  title="Remove vendor"
                  onClick={() =>
                    removeManualProjectVendor(selected, vendor.id)
                  }
                >
                  <X size={15} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>

  </section>
  
)}{isAdmin && <><div className="marine-drawer-actions">{selected.stageIndex <= 1 && primaryReportAction(selected) && <button className="marine-ai-inline" disabled={primaryReportAction(selected).disabled} onClick={(event) => { event.stopPropagation(); primaryReportAction(selected).run(); }}><Eye size={14}/>{primaryReportAction(selected).label}</button>}{selected.stageIndex !== 2 && <button className="marine-next-inline" disabled={!isAdmin} onClick={() => advanceProject(selected)}>{selected.stageIndex === 4 ? 'Convert to Execution' : 'Next →'}</button>}</div><div className="marine-drawer-danger-actions"><button type="button" className="marine-stop-action" onClick={() => { setStopProject(selected); setStopReason(''); setStopNote(''); }}>Stop</button><button type="button" className="marine-delete-action" onClick={() => deleteProject(selected)}><Trash2 size={14}/>Delete</button></div></>}</>}</div>}
    {drawerTab === 'Documents' && <div className="marine-drawer-content marine-drawer-documents">{selected.documents?.length ? selected.documents.map((doc) => {
      const isProposalDocument = Boolean(doc.isProposal || /(?:AI|Commercial)_Proposal/i.test(doc.name || '') || /(?:AI )?Proposal/i.test(doc.kind || ''));
      const isIntakeReport = Boolean(!isProposalDocument && (doc.isReport || /AI_Analysis_Report/i.test(doc.name || '') || /AI Analysis Report/i.test(doc.kind || '')));
      const isExecutionProcessReport = Boolean(doc.isExecutionReport || doc.structuredReport);
      const isAdvanceRecord = Boolean(doc.isAdvanceRecord || /Advance_Payment_.*\.json$/i.test(doc.name || '') || /mercury-advance-payment-v1/.test(doc.content || ''));
      return <details className="marine-drawer-file" key={doc.id} open={openDocumentId === doc.id}><summary><FileText size={15}/><span><b>{isAdvanceRecord ? `Advance_Payment_${selected.id}.pdf` : isIntakeReport ? `AI_Analysis_Report_${selected.id}.docx` : isProposalDocument ? `Commercial_Proposal_${selected.id}.docx` : doc.name}</b><small>{doc.kind} · {formatDate(doc.date)}</small></span><ChevronDown size={14}/></summary>{!isIntakeReport && !isProposalDocument && !isAdvanceRecord && !isExecutionProcessReport && <pre>{doc.content || `Document reference: ${doc.reference || doc.id}\n${doc.kind}`}</pre>}{isExecutionProcessReport && <ExecutionProcessReport data={doc.structuredReport} masterId={selected.id}/>}<div className="marine-file-actions">{isExecutionProcessReport && <><button className="marine-outline-pill" onClick={() => { setReportSource(selected); setReportPreview(doc); setEditingReport(false); }}>View AI Report</button></>}{isAdvanceRecord && <><button className="marine-outline-pill" onClick={() => openAdvanceRecord(selected, doc, false)}><Eye size={13}/>View</button><button className="marine-outline-pill" onClick={() => downloadAdvancePaymentPdf(doc.advanceRecord || selected.advanceDetails || {}, selected)}><Download size={13}/>Download PDF</button></>}{isIntakeReport && <button className="marine-outline-pill" onClick={() => openAIReport(selected, false, doc)}>View AI Intake Report</button>}{isProposalDocument && <button className="marine-outline-pill" onClick={() => readReportDocument(selected, doc, false, 'proposal')}>View Proposal Report</button>}{isProposalDocument && isAdmin && <button className="marine-outline-pill" onClick={() => renameProjectDocument(selected, doc)}><Pencil size={13}/>Rename</button>}{(isIntakeReport || isProposalDocument) && <><button className="marine-outline-pill" onClick={() => downloadReportDocument(selected, doc, 'docx', isProposalDocument ? 'proposal' : 'intake')}><Download size={13}/>DOCX</button><button className="marine-outline-pill" onClick={() => downloadReportDocument(selected, doc, 'pdf', isProposalDocument ? 'proposal' : 'intake')}><Download size={13}/>PDF</button></>}{!isIntakeReport && !isProposalDocument && !isAdvanceRecord && !isExecutionProcessReport && <><button className="marine-outline-pill" title="View document" aria-label="View document" onClick={() => { setReportSource(selected); setReportPreview(doc); setReportDraft(doc.bodyMarkdown || doc.content || doc.textExtract || ''); setEditingReport(false); }}><Eye size={13}/></button><button className="marine-outline-pill" title="Download document" aria-label="Download document" onClick={() => void downloadDocument(doc)}><Download size={13}/></button>{isAdmin && <button className="marine-outline-pill" title="Rename document" aria-label="Rename document" onClick={() => renameProjectDocument(selected, doc)}><Pencil size={13}/></button>}{isAdmin && <button className="marine-outline-pill danger" title="Delete document" aria-label="Delete document" onClick={() => removeProjectDocument(selected, doc)}><Trash2 size={13}/></button>}</>}</div></details>;
    }) : <div className="marine-clean-empty"><FileText size={20}/><b>No attached documents</b><span>Add a file, note, or link to keep it with this enquiry.</span></div>}</div>}
      {drawerTab === 'History' && <div className="marine-drawer-content marine-drawer-history">{(selected.history || []).map((item, index) => <article key={`${item.date}-${index}`}><i/><div><b>{item.title}</b><p>{item.description}</p><small>{formatDate(item.date)}</small></div></article>)}</div>}
    </>}</DivisionDrawer>
    <AIWorkingOverlay open={Boolean(proposalGeneratingId)} title="Creating Commercial Proposal" description="AI is preparing a client-specific proposal from the saved enquiry and intake report." />
    <AIWorkingOverlay open={Boolean(proformaGeneratingId)} title="Creating Proforma Invoice" description="AI is reviewing the approved proposal and saved enquiry details." />
    <AIWorkingOverlay open={Boolean(vendorPoGeneratingId)} title="Creating Vendor Purchase Order" description="AI is preparing the purchase order for the selected vendor. Review and confirm before it is saved to the enquiry." />
    <AIWorkingOverlay open={vendorExtracting} title="Analyzing vendor details" description="AI is reading the vendor documents, images, text, and links to prepare a profile for review." />
    <AIWorkingOverlay open={vendorSelecting} title="Checking selected vendor" description="Reviewing the selected vendor profile and preparing the procurement document for this enquiry." />
    {analysisReportState && <AnalysisReportModal drawer report={analysisReportState.report} reportLabel={analysisReportState.reportLabel || 'AI Intake Report'} fileNamePrefix={analysisReportState.reportKind === 'proposal' ? 'AI_Proposal' : analysisReportState.reportKind === 'invoice' ? 'Proforma_Invoice' : 'AI_Analysis_Report'} startEditing={analysisReportState.startEditing} initialMode={analysisReportState.startEditing ? 'edit' : 'view'} intakeSources={analysisReportState.intakeSources} isAdmin={isAdmin} onChange={(report) => setAnalysisReportState((current) => ({ ...current, report }))} onSourcesChange={(intakeSources) => setAnalysisReportState((current) => ({ ...current, intakeSources }))} onClose={() => setAnalysisReportState(null)} onSave={async (report, sources) => {
      if (!isAdmin) throw new Error('Only admins can edit this report.');
      const project = analysisReportState.project;
      if (analysisReportState.reportKind === 'invoice') {
        const invoice = { ...report, reportTitle: 'Proforma Invoice', status: 'Approved', approvedAt: new Date().toISOString(), approvedBy: 'Admin' };
        const documentId = await saveEnquiryProforma({ enquiryId: project.dbId, masterId: project.id, documentId: analysisReportState.doc.dbDocumentId, report: invoice });
        const savedAt = new Date().toISOString();
        const savedContent = JSON.stringify({ recordType: 'mercury-proforma-invoice-v1', report: invoice, status: 'Approved' }, null, 2);
        const proformaDocument = { ...analysisReportState.doc, id: `proforma-${project.id}`, dbDocumentId: documentId, isProforma: true, kind: 'Proforma Invoice', source: 'Company', name: `Proforma_Invoice_${project.id}.docx`, content: savedContent, textExtract: savedContent, type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', date: savedAt.slice(0, 10) };
        updateProject(project, (current) => ({ ...current, stageIndex: 2, status: 'Client order confirmed', commercialStatus: 'PI Sent', proformaInvoice: invoice, proformaInvoiceDocumentId: documentId, documents: [...(current.documents || []).filter((doc) => !doc.isProforma), proformaDocument], history: [...(current.history || []), { timestamp: savedAt, date: savedAt.slice(0, 10), title: 'Proforma Invoice approved and saved', description: `PI saved to enquiry documents; moved to Order Confirmation · ${project.id}` }] }));
        setAnalysisReportState((current) => ({ ...current, doc: proformaDocument, report: invoice }));
        notify?.('Proforma Invoice saved to this enquiry.');
        return;
      }
      if (analysisReportState.reportKind === 'proposal') {
        const approvedAt = new Date().toISOString();
        const approvedProposal = { ...report, reportTitle: 'Commercial Proposal', status: 'Approved', approvedAt, approvedBy: 'Admin' };
        const proposalStatus = project.proposalStatus || 'Pending';
        const documentId = await saveEnquiryProposal({ enquiryId: project.dbId, masterId: project.id, documentId: analysisReportState.doc.dbDocumentId, proposal: approvedProposal, proposalStatus });
        const savedContent = JSON.stringify({ recordType: 'mercury-commercial-proposal-v1', proposal: approvedProposal, proposalStatus }, null, 2);
        const proposalDocument = { ...analysisReportState.doc, id: `proposal-${project.id}`, dbDocumentId: documentId, isProposal: true, kind: 'Commercial Proposal', source: 'Company', name: `Commercial_Proposal_${project.id}.docx`, content: savedContent, textExtract: savedContent, type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', date: approvedAt.slice(0, 10) };
        updateProject(project, (current) => ({ ...current, aiProposal: approvedProposal, aiProposalDocumentId: documentId, proposalStatus: current.proposalStatus || 'Pending', documents: [...(current.documents || []).filter((doc) => !doc.isProposal && !/AI_Proposal|Commercial_Proposal/i.test(doc.name || '')), proposalDocument], history: [...(current.history || []), { timestamp: approvedAt, date: approvedAt.slice(0, 10), title: 'Commercial proposal approved', description: `Saved approved proposal · follow-up status: ${current.proposalStatus || 'Pending'}` }] }));
        setAnalysisReportState((current) => ({ ...current, doc: proposalDocument, report: approvedProposal }));
        notify?.('Commercial Proposal approved and saved.');
        return;
      }
      const oldFiles = analysisReportState.intakeSources?.uploadedFiles || [];
      const pendingFiles = sources.pendingFiles || [];
      const cleanSources = { uploadedFiles: [...(sources.uploadedFiles || [])], pastedText: sources.pastedText || null, sourceLinks: (sources.sourceLinks || []).filter((link) => link.trim()) };
      const removedFiles = oldFiles.filter((old) => !cleanSources.uploadedFiles.some((file) => file.dbDocumentId === old.dbDocumentId));
      if (pendingFiles.length && project.dbId) cleanSources.uploadedFiles.push(...await uploadEnquiryIntakeSources({ enquiryId: project.dbId, masterId: project.id, files: pendingFiles }));
      const savedReportDocId = await updateAnalysisReportService(analysisReportState.doc.dbDocumentId, report, cleanSources, project.dbId);
      await Promise.all(removedFiles.map((file) => file.localPath ? deleteSavedIntakeDocument(file.dbDocumentId, file.localPath) : deleteEnquiryIntakeSource(file)));
      const savedContent = JSON.stringify({ recordType: 'mercury-intake-report-v1', analysisReport: report, intakeSources: cleanSources }, null, 2);
      const reportDocument = { ...analysisReportState.doc, id: analysisReportState.doc.id || `saved-report-${project.id}`, dbDocumentId: savedReportDocId, isReport: true, kind: 'AI Analysis Report', source: 'AI', name: `AI_Analysis_Report_${report.masterId}.json`, content: savedContent, textExtract: savedContent, type: 'application/json', date: new Date().toISOString().slice(0, 10) };
      updateProject(project, (current) => {
        const documents = [...(current.documents || [])];
        const reportIndex = documents.findIndex((doc) => (savedReportDocId && doc.dbDocumentId === savedReportDocId) || doc.id === analysisReportState.doc.id || doc.isReport || /AI_Analysis_Report/i.test(doc.name || ''));
        if (reportIndex >= 0) documents[reportIndex] = { ...documents[reportIndex], ...reportDocument };
        else documents.unshift(reportDocument);
        return { ...current, analysisReport: report, intakeSources: cleanSources, documents };
      });
      setAnalysisReportState((current) => ({ ...current, report, intakeSources: cleanSources, doc: reportDocument }));
      notify?.('AI Intake Report and intake sources saved.');
    }} />}


    {documentsProject && <>
      <button className="marine-drawer-backdrop marine-doc-sync-backdrop" onClick={() => setDocumentsProjectId(null)} aria-label="Close documents drawer" />
      <aside className="marine-detail-drawer marine-doc-sync-drawer" role="dialog" aria-modal="true" aria-label={`Enquiry documents for ${documentsProject.id}`}>
        <header className="marine-drawer-header"><div><span>MASTER ID · {documentsProject.id}</span><h3>Enquiry Documents</h3><p>{documentsProject.client} · {documentsProject.vessel} · Stage {documentsProject.stageIndex + 1}</p></div><button className="marine-drawer-close" onClick={() => setDocumentsProjectId(null)} aria-label="Close"><X size={18}/></button></header>
      <div className="marine-doc-sync-content">
          <form className="marine-doc-upload-form" onSubmit={addProjectDocuments}>
            <div className="marine-doc-upload-heading"><b>Add to this enquiry</b><span>Files, text, and links are stored with the project. No AI processing runs here.</span></div>
            <input ref={documentInputRef} className="marine-doc-file-input" type="file" multiple accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.png,.jpg,.jpeg,.webp,.txt,.md" onChange={(event) => { const added = Array.from(event.target.files || []); setPendingFiles((current) => [...current, ...added.map((file) => ({ file }))]); event.target.value = ''; }} />
            <button type="button" className="marine-doc-dropzone" onClick={() => documentInputRef.current?.click()} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); if (isAdmin) setPendingFiles((current) => [...current, ...Array.from(event.dataTransfer.files || []).map((file) => ({ file }))]); }} disabled={!isAdmin}><Upload size={17}/><b>Upload or drop files</b><span>PDF, Word, PowerPoint, spreadsheets, images, CSV, TXT, or Markdown</span></button>
            {pendingFiles.length > 0 && <div className="marine-pending-files">{pendingFiles.map(({ file }, index) => <span key={`${file.name}-${index}`}>{file.name} · {(file.size / 1024).toFixed(0)} KB</span>)}</div>}
            <label className="marine-doc-note-label">Document name<input value={documentName} onChange={(event) => setDocumentName(event.target.value)} placeholder="Optional name for the text note" disabled={!isAdmin}/></label>
            <label className="marine-doc-note-label">Add text / note<textarea rows="3" value={documentNote} onChange={(event) => setDocumentNote(event.target.value)} placeholder="Paste enquiry details, instructions, or an admin note" disabled={!isAdmin}/></label>
            <div className="marine-doc-link-fields"><label>Link name<input value={documentLinkName} onChange={(event) => setDocumentLinkName(event.target.value)} placeholder="Optional link name" disabled={!isAdmin}/></label><label>Link URL<input type="url" value={documentLink} onChange={(event) => setDocumentLink(event.target.value)} placeholder="https://…" disabled={!isAdmin}/></label></div>
            <button className="marine-navy-pill" type="submit" disabled={!isAdmin || documentBusy || (!pendingFiles.length && !documentNote.trim() && !documentLink.trim())}>{documentBusy ? 'Saving…' : 'Save to enquiry'}</button>
          </form>
          <section className="marine-doc-sync-list"><header><b>Saved to {documentsProject.id}</b><span>{documentsProject.documents?.length || 0} items</span></header>{documentsProject.documents?.length ? documentsProject.documents.map((doc) => {
            const isProposalDocument = Boolean(doc.isProposal || /(?:AI|Commercial)_Proposal/i.test(doc.name || '') || /(?:AI )?Proposal/i.test(doc.kind || ''));
            const isProformaDocument = Boolean(doc.isProforma || /proforma.invoice/i.test(`${doc.name || ''} ${doc.kind || ''}`));
            const isAdvanceRecord = Boolean(doc.isAdvanceRecord || /Advance_Payment_.*\.json$/i.test(doc.name || '') || /mercury-advance-payment-v1/.test(doc.content || ''));
            const isVendorPoDocument = Boolean(doc.isVendorPo || doc.vendorPoData || /Vendor_PO_.*\.pdf$/i.test(doc.name || '') || /purchase.order/i.test(doc.kind || ''));
            const isExecutionProcessReport = Boolean(doc.isExecutionReport || doc.structuredReport);
            const isAnalysisReport = Boolean(!isProposalDocument && (doc.isReport || /AI_Analysis_Report/i.test(doc.name || '') || /AI Analysis Report/i.test(doc.kind || '')));
            let rawReport = doc.content || documentsProject.analysisReport || '';
            try { const parsed = JSON.parse(rawReport); rawReport = parsed?.recordType === 'mercury-intake-report-v1' ? parsed.analysisReport : ['mercury-ai-proposal-v1','mercury-commercial-proposal-v1'].includes(parsed?.recordType) ? parsed.proposal : parsed?.recordType === 'mercury-proforma-invoice-v1' ? parsed.report : parsed || rawReport; } catch { /* legacy saved report text */ }
            const report = isAnalysisReport || isProposalDocument || isProformaDocument ? normalizeAnalysisReport(rawReport, { masterId: documentsProject.id }) : null;
            return <article className={`marine-doc-sync-item${isAnalysisReport || isProposalDocument || isProformaDocument || isAdvanceRecord || isVendorPoDocument || isExecutionProcessReport ? ' marine-doc-sync-report' : ''}`} key={doc.id}>
              <div className="marine-doc-sync-file-icon"><FileText size={15}/></div>
              <div className="marine-doc-sync-file-info"><b title={doc.name}>{isAdvanceRecord ? `Advance_Payment_${documentsProject.id}.pdf` : isVendorPoDocument ? doc.name.replace(/\.pdf$/i, '.pdf') : isAnalysisReport ? `AI_Analysis_Report_${report.masterId}.docx` : isProposalDocument ? `Commercial_Proposal_${report.masterId}.docx` : isProformaDocument ? `Proforma_Invoice_${report.masterId}.docx` : doc.name}</b><small>{isExecutionProcessReport ? 'Structured stage-by-stage report' : isAdvanceRecord ? 'Advance Payment Record · PDF' : isVendorPoDocument ? `Purchase Order · ${doc.vendorName || doc.vendorPoVendor?.name || ''}` : isAnalysisReport ? `AI Intake Report · ${report.status}` : isProposalDocument ? `Commercial Proposal · ${report.status}` : isProformaDocument ? `Proforma Invoice · ${report.status}` : `${doc.type || doc.kind || 'File'} · ${((doc.size || 0) / 1024).toFixed(0)} KB`} · Added {formatDate(doc.uploadedAt || doc.date)}</small><span className="admin">{isExecutionProcessReport ? 'Saved · Admin report' : isAdvanceRecord ? 'Payment record' : isVendorPoDocument ? 'Approved · PDF' : isAnalysisReport || isProposalDocument || isProformaDocument ? `Approval · ${report.status}` : doc.kind || 'Enquiry attachment'}</span></div>
              <div className="marine-doc-sync-actions">{isExecutionProcessReport ? <><button type="button" title="View execution report" onClick={() => { setReportSource(documentsProject); setReportPreview(doc); setEditingReport(false); }}><Eye size={14}/><span>View Report</span></button></> : isAdvanceRecord ? <>
                <button type="button" title="View advance payment record" onClick={() => openAdvanceRecord(documentsProject, doc, false)}><Eye size={14}/><span>View</span></button>
                
                <button type="button" title="Download advance payment PDF" onClick={() => downloadAdvancePaymentPdf(doc.advanceRecord || documentsProject.advanceDetails || {}, documentsProject)}><Download size={14}/><span>PDF</span></button>
              </> : isVendorPoDocument ? <>
                <button type="button" title="View Purchase Order" onClick={() => setVendorPoDraft({ project: documentsProject, vendor: { id: doc.vendorId, name: doc.vendorName || doc.vendorPoVendor?.name || doc.vendorPoData?.vendor?.name || 'Vendor' }, data: normalizeVendorPurchaseOrder(doc.vendorPoData || doc.vendorPoData?.vendorPoData, { project: documentsProject, vendor: { name: doc.vendorName || doc.vendorPoData?.vendor?.name } }), savedDocument: doc, edit: false })}><Eye size={14}/><span>View</span></button>
                
                
                <button type="button" title="Download Purchase Order PDF" onClick={() => void downloadVendorPurchaseOrderPdf(doc.vendorPoData || doc.vendorPoData?.vendorPoData)}><Download size={14}/><span>PDF</span></button>
              </> : isAnalysisReport ? <>
                <button type="button" title="View AI intake report" onClick={() => openAIReport(documentsProject, false, doc)}><Eye size={14}/><span>View</span></button>
                
                <button type="button" title="Download Word document" onClick={() => downloadReportDocument(documentsProject, doc, 'docx')}><Download size={14}/><span>.docx</span></button>
                <button type="button" title="Download PDF" onClick={() => downloadReportDocument(documentsProject, doc, 'pdf')}><Download size={14}/><span>.pdf</span></button>
              </> : isProposalDocument ? <>
                <button type="button" title="View proposal" onClick={() => readReportDocument(documentsProject, doc, false, 'proposal')}><Eye size={14}/><span>View</span></button>
                
                
                <button type="button" title="Download proposal DOCX" onClick={() => downloadReportDocument(documentsProject, doc, 'docx', 'proposal')}><Download size={14}/><span>.docx</span></button>
                <button type="button" title="Download proposal PDF" onClick={() => downloadReportDocument(documentsProject, doc, 'pdf', 'proposal')}><Download size={14}/><span>.pdf</span></button>
              </> : isProformaDocument ? <>
                <button type="button" title="View Proforma Invoice" onClick={() => readReportDocument(documentsProject, doc, false, 'invoice')}><Eye size={14}/><span>View</span></button>
                
                <button type="button" title="Download invoice DOCX" onClick={() => downloadReportDocument(documentsProject, doc, 'docx', 'invoice')}><Download size={14}/><span>.docx</span></button>
                <button type="button" title="Download invoice PDF" onClick={() => downloadReportDocument(documentsProject, doc, 'pdf', 'invoice')}><Download size={14}/><span>.pdf</span></button>
              </> : <>
                <button type="button" title="View document" onClick={() => previewAttachment(doc)}><Eye size={14}/></button><button type="button" title="Download document" onClick={() => downloadDocument(doc, 'txt')}><Download size={14}/></button>
              </>}{isAdmin && <button type="button" title="Rename document" aria-label={`Rename ${doc.name}`} onClick={() => renameProjectDocument(documentsProject, doc)}><Pencil size={14}/></button>}{isAdmin && <button type="button" title="Delete document" aria-label={`Delete ${doc.name}`} className="delete" onClick={() => removeProjectDocument(documentsProject, doc)}><Trash2 size={14}/></button>}</div>
            </article>;
          }) : <div className="marine-doc-sync-empty">No attachments saved yet. Add a file, note, or link above.</div>}</section>
        </div>
      </aside>
    </>}


    {documentPreview && <div className="marine-cancel-backdrop marine-attachment-preview-scrim" onMouseDown={(event) => { if (event.target === event.currentTarget) closeDocumentPreview(); }}><section className="marine-attachment-preview" role="dialog" aria-modal="true" aria-label={`Preview ${documentPreview.doc.name}`}><header><div><span>{isClientSource(documentPreview.doc.source) ? 'CLIENT FILE' : 'PROJECT FILE'} · STAGE {(documentPreview.doc.stage ?? 0) + 1}</span><h3>{documentPreview.editing ? documentPreview.draftName : documentPreview.doc.name}</h3><p>{documentsProject?.id || selected?.id || 'Marine project'} · {formatDate(documentPreview.doc.uploadedAt || documentPreview.doc.date)}</p></div><div className="marine-attachment-preview-tools">{isAdmin && !documentPreview.editing && <button type="button" title="Edit document" aria-label="Edit document" onClick={() => setDocumentPreview((current) => ({ ...current, editing: true, draftName: current.doc.name || '', draftContent: current.doc.content || current.doc.textExtract || '', draftNote: current.doc.adminEditedNote || '' }))}><Pencil size={15}/></button>}<button type="button" title="Download document" aria-label="Download document" onClick={() => downloadDocument(documentPreview.doc)}><Download size={15}/></button><button className="marine-drawer-close" onClick={closeDocumentPreview} aria-label="Close preview"><X size={17}/></button></div></header>{documentPreview.editing && <label className="marine-attachment-edit-name">File name<input value={documentPreview.draftName || ''} onChange={(event) => setDocumentPreview((current) => ({ ...current, draftName: event.target.value }))}/></label>}<div className="marine-attachment-preview-body">{documentPreview.editing ? documentPreview.doc.storageKey ? <label className="marine-attachment-edit-content">Admin note<textarea rows="8" value={documentPreview.draftNote || ''} onChange={(event) => setDocumentPreview((current) => ({ ...current, draftNote: event.target.value }))}/></label> : <textarea className="marine-attachment-edit-content" aria-label="Document text" rows="12" value={documentPreview.draftContent || ''} onChange={(event) => setDocumentPreview((current) => ({ ...current, draftContent: event.target.value }))}/> : documentPreview.error ? <div className="marine-preview-fallback"><FileText size={25}/><b>{documentPreview.error}</b></div> : documentPreview.doc.externalUrl ? <div className="marine-preview-fallback"><Link2 size={25}/><b>Saved source link</b><a href={documentPreview.doc.externalUrl} target="_blank" rel="noreferrer">{documentPreview.doc.externalUrl}</a></div> : documentPreview.url && canPreviewInline(documentPreview.doc) ? (/^image\//i.test(documentPreview.doc.type || '') ? <img src={documentPreview.url} alt={documentPreview.doc.name}/> : <iframe src={documentPreview.url} title={documentPreview.doc.name}/>) : (documentPreview.doc.textExtract || documentPreview.doc.content) ? <pre>{documentPreview.doc.textExtract || documentPreview.doc.content}</pre> : documentPreview.url ? <div className="marine-preview-fallback"><FileText size={25}/><b>Preview is not available for this file format.</b><span>Download the original file to open it in a compatible app.</span></div> : <pre>Preview is unavailable for this attachment.</pre>}</div><footer>{documentPreview.doc.externalUrl && !documentPreview.editing && <a className="marine-outline-pill" href={documentPreview.doc.externalUrl} target="_blank" rel="noreferrer">Open link</a>}{documentPreview.editing ? <><button type="button" className="marine-outline-pill" onClick={() => setDocumentPreview((current) => ({ ...current, editing: false }))}>Cancel</button><button type="button" className="marine-navy-pill" onClick={saveAttachmentEdits}>Save changes</button></> : <button className="marine-outline-pill" onClick={() => downloadDocument(documentPreview.doc)}><Download size={13}/>{documentPreview.doc.externalUrl ? 'Save link' : 'Download original'}</button>}</footer></section></div>}

    {advanceRecordModal && <div className="marine-cancel-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !advanceSaving) setAdvanceRecordModal(null); }}><section className="marine-cancel-modal advance-record-modal" role="dialog" aria-modal="true" aria-label="Advance payment record"><button type="button" className="marine-drawer-close" disabled={advanceSaving} onClick={() => setAdvanceRecordModal(null)} aria-label="Close"><X size={17}/></button><span>ENQUIRY PAYMENT RECORD · {advanceRecordModal.project.id}</span><h3>{advanceRecordModal.edit ? 'Edit Advance Payment Record' : 'Advance Payment Receipt / Record'}</h3>{advanceRecordModal.edit ? <form onSubmit={saveAdvanceRecordEdit}><p>Edit the structured payment details. The saved PDF will be regenerated and replaced in this enquiry.</p><div className="advance-fields-grid"><label>Total Order Value (₹)<input type="number" min="0" step="0.01" value={advanceForm.totalOrderValue} onChange={(event) => setAdvanceForm((current) => ({ ...current, totalOrderValue: event.target.value }))}/></label><label>Advance Paid (₹)<input type="number" min="0" step="0.01" value={advanceForm.advanceAmount} onChange={(event) => setAdvanceForm((current) => ({ ...current, advanceAmount: event.target.value }))}/></label><label>Balance Remaining<input readOnly value={formatAdvanceMoney(Math.max(0, Number(advanceForm.totalOrderValue || 0) - Number(advanceForm.advanceAmount || 0)))}/></label><label>Payment Date<input type="date" value={advanceForm.paymentDate} onChange={(event) => setAdvanceForm((current) => ({ ...current, paymentDate: event.target.value }))}/></label><label>Payment Mode<select value={advanceForm.paymentMode} onChange={(event) => setAdvanceForm((current) => ({ ...current, paymentMode: event.target.value }))}>{['UPI','NEFT','RTGS','IMPS','Bank Transfer','Cheque','Cash'].map((mode) => <option key={mode}>{mode}</option>)}</select></label><label>UTR / Reference No.<input value={advanceForm.referenceNo} onChange={(event) => setAdvanceForm((current) => ({ ...current, referenceNo: event.target.value }))}/></label><label className="wide">Payer / Bank Name<input value={advanceForm.bankOrParty} onChange={(event) => setAdvanceForm((current) => ({ ...current, bankOrParty: event.target.value }))}/></label><label className="wide">Notes<textarea rows="3" value={advanceForm.notes} onChange={(event) => setAdvanceForm((current) => ({ ...current, notes: event.target.value }))}/></label></div><div className="advance-record-modal-actions"><button type="button" className="marine-outline-pill" disabled={advanceSaving} onClick={() => setAdvanceRecordModal((current) => ({ ...current, edit: false }))}>Cancel</button><button type="submit" className="marine-navy-pill" disabled={advanceSaving}>{advanceSaving ? 'Saving…' : 'Save changes'}</button></div></form> : <><div className="advance-record-preview"><header><img src="/mercury-logo.png" alt="Mercury Energy Solutions"/><div><b>MERCURY ENERGY SOLUTION PRIVATE LIMITED</b><span>Marine & Industrial Engineering · mercuryenergysolutions.com</span><span>Gulbarga / Kalaburagi: 1st Floor, Ghanshyam Complex, Gulbarga, Karnataka - 585103, India.</span><span>+91 74836 51445 | enquiries@mercuryenergysolutions.com</span><span>CIN: U33114KA2025PTC210850</span></div></header><h4>ADVANCE PAYMENT RECEIPT / RECORD</h4><div className="advance-record-meta"><span><small>Master ID</small><b>{advanceRecordModal.project.id}</b></span><span><small>Record Date</small><b>{formatDate(advanceRecordModal.doc.date)}</b></span><span><small>Client Name</small><b>{advanceRecordModal.project.client}</b></span><span><small>Division / Vessel or Site</small><b>{advanceRecordModal.project.division || divisionLabel} · {advanceRecordModal.project.vessel || advanceRecordModal.project.site}</b></span><span><small>Client PO Ref</small><b>{advanceRecordModal.project.clientReference || advanceRecordModal.project.referenceNo || 'Not provided'}</b></span><span><small>Status</small><b>{advanceRecordModal.record.advanceStatus === 'received' ? 'Advance Received' : 'Advance Not Received'}</b></span></div><h5>Payment Summary</h5><table><tbody><tr><th>Total Order Value</th><td>{formatAdvanceMoney(advanceRecordModal.record.totalOrderValue)}</td></tr><tr><th>Advance Paid</th><td>{formatAdvanceMoney(advanceRecordModal.record.advanceAmount)} {Number(advanceRecordModal.record.totalOrderValue) > 0 && <small>({((Number(advanceRecordModal.record.advanceAmount || 0) / Number(advanceRecordModal.record.totalOrderValue)) * 100).toFixed(2)}% of order value)</small>}</td></tr><tr><th>Balance Remaining</th><td>{formatAdvanceMoney(Math.max(0, Number(advanceRecordModal.record.totalOrderValue || 0) - Number(advanceRecordModal.record.advanceAmount || 0)))}</td></tr><tr><th>Amount in Words</th><td>INR {Number(advanceRecordModal.record.advanceAmount || 0).toLocaleString('en-IN')} only</td></tr></tbody></table><h5>Transaction Details</h5><table><tbody><tr><th>Payment Date</th><td>{advanceRecordModal.record.paymentDate ? formatDate(advanceRecordModal.record.paymentDate) : 'Not provided'}</td></tr><tr><th>Payment Mode</th><td>{advanceRecordModal.record.paymentMode || 'Not provided'}</td></tr><tr><th>UTR / Reference No.</th><td>{advanceRecordModal.record.referenceNo || 'Not provided'}</td></tr><tr><th>Payer / Bank Name</th><td>{advanceRecordModal.record.bankOrParty || 'Not provided'}</td></tr><tr><th>Linked Receipt File</th><td>{advanceRecordModal.record.receiptFileName || advanceRecordModal.record.receiptName || 'Not provided'}</td></tr></tbody></table><h5>Notes</h5><p>{advanceRecordModal.record.notes || 'No additional notes.'}</p><div className="advance-record-signoff"><b>For Mercury Energy Solutions Private Limited</b><span>Authorized Signatory</span></div></div><footer className="advance-record-modal-actions">{isAdmin && <button type="button" className="marine-outline-pill" onClick={() => setAdvanceRecordModal((current) => ({ ...current, edit: true }))}><Pencil size={13}/>Edit</button>}<button type="button" className="marine-navy-pill" onClick={() => downloadAdvancePaymentPdf(advanceRecordModal.record, advanceRecordModal.project)}><Download size={13}/>Download PDF</button></footer></>}</section></div>}
    {reportPreview && <div className="marine-cancel-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setReportPreview(null); }}>
      <section className="marine-cancel-modal marine-report-viewer" role="dialog" aria-modal="true" aria-label={reportPreview.metadata?.documentType || "Project document"}>
        <button type="button" className="marine-drawer-close" onClick={() => setReportPreview(null)} aria-label="Close"><X size={17}/></button>
        <div className="marine-report-preview-brand">
          <img src="/mercury-logo.png" alt="Mercury Energy Solutions"/>
          <div><b>MERCURY ENERGY SOLUTIONS PRIVATE LIMITED</b><small>1st Floor, Ghanshyam Complex, Opp. Fire Station, Kalaburagi (Gulbarga), Karnataka - 585103, India</small><small>Tel: +91-74836 51445 · mercury@mercuryenergysolutions.com · CIN: U33114KA2025PTC210850</small></div>
          <span>{reportPreview.metadata?.documentType || reportPreview.kind}</span>
        </div>
        <table className="marine-report-metadata"><tbody>
          <tr><th>Reference</th><td>{reportPreview.metadata?.reference || "Client reference to be confirmed"}</td><th>Date</th><td>{reportPreview.metadata?.date || formatDate(reportPreview.date)}</td></tr>
          <tr><th>Client / Vessel</th><td>{reportPreview.metadata?.clientVessel || (reportSource?.client || "") + " · " + (reportSource?.vessel || "")}</td><th>{reportPreview.metadata?.partyRole || "Client / Vendor"}</th><td>{reportPreview.metadata?.party || reportSource?.client || ""}</td></tr>
        </tbody></table>
        {(reportPreview.metadata?.partyAddress || reportPreview.metadata?.partyContactPerson || reportPreview.metadata?.partyEmail || reportPreview.metadata?.partyPhone) && <div className="marine-report-party-contact">
          {reportPreview.metadata?.partyAddress && <span><b>Address:</b> {reportPreview.metadata.partyAddress}</span>}
          {(reportPreview.metadata?.partyContactPerson || reportPreview.metadata?.partyEmail || reportPreview.metadata?.partyPhone) && <span><b>Contact:</b> {[reportPreview.metadata?.partyContactPerson, reportPreview.metadata?.partyEmail, reportPreview.metadata?.partyPhone].filter(Boolean).join(" · ")}</span>}
        </div>}
        <div className="marine-report-viewer-content">
          {reportPreview.structuredReport ? <ExecutionProcessReport data={reportPreview.structuredReport} masterId={reportSource?.id || documentsProject?.id} editable={editingReport && isAdmin} onChange={(structuredReport) => setReportPreview((current) => ({ ...current, structuredReport }))}/> : editingReport && isAdmin ? (
  <textarea
    className="marine-report-editor"
    value={reportDraft}
    onChange={(event) => setReportDraft(event.target.value)}
    rows={24}
    placeholder="Edit the document content..."
  />
) : (
  <article
    className="marine-report-markdown"
    dangerouslySetInnerHTML={{
      __html: renderReportHtml(
        reportPreview.bodyMarkdown || reportPreview.content || ""
      ),
    }}
  />
)}
          {reportImagePreviews.length > 0 && <section className="marine-report-client-images"><h4>Client supplied images</h4>{reportImagePreviews.map((image) => <figure key={image.src}><img src={image.src} alt={image.name}/><figcaption>{image.name} · {formatDate(image.date)}</figcaption></figure>)}</section>}
          <div className="marine-preview-marks"><div>{reportPreview.signatureDataUrl && <img src={reportPreview.signatureDataUrl} alt="Uploaded signature"/>}</div><img src="/Stamp.png" alt="Mercury company stamp"/></div>
          <small>Mercury Energy Solutions Private Limited</small>
        </div>
        {isAdmin && <div className="marine-report-signature-control"><label>Signature image<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => { const file = event.target.files?.[0]; if (!file) return; const reader = new FileReader(); reader.onload = () => setReportPreview((current) => ({ ...current, signatureDataUrl: reader.result })); reader.readAsDataURL(file); event.target.value = ''; }}/></label>{reportPreview.signatureDataUrl && <img src={reportPreview.signatureDataUrl} alt="Uploaded signature preview"/>}</div>}
        {isAdmin && (
  editingReport ? (
    <>
      <button
        className="marine-outline-pill"
        onClick={() => {
          setReportDraft(reportPreview.bodyMarkdown || reportPreview.content || '');
          setEditingReport(false);
        }}
      >
        Cancel
      </button>
      <button className="marine-navy-pill" onClick={reportPreview.structuredReport ? saveStructuredExecutionReport : saveReportDraft}>
        Save Changes
      </button>
    </>
  ) : (
    <button
      className="marine-outline-pill"
      onClick={() => {
        setReportDraft(reportPreview.bodyMarkdown || reportPreview.content || '');
        setEditingReport(true);
      }}
    >
      {reportPreview.structuredReport ? 'Edit Report' : 'Edit Document'}
    </button>
  )
)}
        <div className="marine-report-viewer-actions">
          <button className="marine-outline-pill" onClick={() => { setReportDraft(reportPreview.bodyMarkdown || reportPreview.content || reportPreview.textExtract || ''); setEditingReport(true); }}>Editable File</button>
          <button className="marine-navy-pill" onClick={() => printDocument(reportPreview)}><Download size={13}/>Print / Export PDF</button>
          <button className="marine-navy-pill" onClick={() => { const latest = allProjects.find((project) => project.id === reportSource?.id) || reportSource; if (latest) createArtifact(latest); }}><Sparkles size={13}/>Generate Again</button>
        </div>
      </section>
    </div>}
    {vendorPoDraft && <div className="analysis-report-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !vendorPoSaving) setVendorPoDraft(null); }}><section className="analysis-report-modal vendor-po-report-modal" role="dialog" aria-modal="true" aria-label={`Purchase Order ${vendorPoDraft.data.poNumber}`}>
      <header className="analysis-report-toolbar"><div><span>{vendorPoDraft.edit ? (vendorPoDraft.savedDocument ? 'EDITING SAVED PURCHASE ORDER' : 'PURCHASE ORDER · EDIT DRAFT') : 'SAVED ENQUIRY DOCUMENT'}</span><h2>{vendorPoDraft.data.poNumber}</h2><p>Mercury Energy Solutions Private Limited · {vendorPoDraft.project.id} · {vendorPoDraft.vendor.name}</p></div><button type="button" className="analysis-icon-button" aria-label="Close Purchase Order" onClick={()=>setVendorPoDraft(null)}><X size={18}/></button></header>
      <div className="analysis-paper-scroll vendor-po-report-scroll"><VendorPurchaseOrderPreview data={vendorPoDraft.data} editable={Boolean(vendorPoDraft.edit && isAdmin)} onChange={(data)=>setVendorPoDraft((current)=>({...current,data}))}/></div>
      <footer className="analysis-report-actions">{vendorPoDraft.edit && !vendorPoDraft.savedDocument && <button type="button" className="analysis-secondary" disabled={vendorPoSaving} onClick={()=>setVendorPoDraft(null)}>Discard</button>}{vendorPoDraft.edit && vendorPoDraft.savedDocument && <button type="button" className="analysis-secondary" disabled={vendorPoSaving} onClick={()=>setVendorPoDraft((current)=>({...current,edit:false}))}>Cancel edit</button>}{vendorPoDraft.savedDocument && <button type="button" className="analysis-secondary" onClick={()=>void downloadVendorPurchaseOrderPdf(vendorPoDraft.data)}><Download size={14}/> Download PDF</button>}{vendorPoDraft.edit ? <button type="button" className="analysis-primary" disabled={vendorPoSaving} onClick={()=>void approveVendorPoDraft()}>{vendorPoSaving?<><LoaderCircle size={14} className="animate-spin"/> Saving…</>:vendorPoDraft.savedDocument?'Save changes':'Approve & Save PDF'}</button> : <button type="button" className="analysis-secondary" onClick={()=>setVendorPoDraft((current)=>({...current,edit:true}))}><Pencil size={14}/> Edit</button>}</footer>
    </section></div>}
    {advancePrompt && <div className="marine-cancel-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !advanceSaving && !advanceAiBusy) setAdvancePrompt(null); }}><section className="marine-cancel-modal marine-payment-modal order-advance-modal" role="dialog" aria-modal="true" aria-label={`Client advance for ${advancePrompt.project.id}`}><button type="button" className="marine-drawer-close" disabled={advanceSaving || advanceAiBusy} onClick={() => setAdvancePrompt(null)} aria-label="Close"><X size={17}/></button><span>ORDER CONFIRMATION · {advancePrompt.project.id}</span>
      {advancePrompt.mode === 'not_received' ? <form onSubmit={saveNotReceivedAdvance}><h3>Advance not received</h3><p>Record why the client advance has not been received. This reason is saved with the enquiry.</p><button type="button" className="marine-outline-pill advance-switch-decision" disabled={advanceSaving} onClick={() => { setAdvancePrompt((current) => ({ ...current, mode: 'received' })); setAdvanceForm((current) => ({ ...current, notes: '', totalOrderValue: current.totalOrderValue || '', advanceAmount: current.advanceAmount || '', balanceAmount: current.balanceAmount || '', paymentDate: current.paymentDate || '', paymentMode: current.paymentMode || 'UPI', referenceNo: current.referenceNo || '', bankOrParty: current.bankOrParty || '' })); }}>Change to Advance Received</button><label>Reason for not receiving advance<textarea rows="3" required value={advanceForm.notes} onChange={(event) => setAdvanceForm((current) => ({ ...current, notes: event.target.value }))} placeholder="Add the client's payment status or follow-up context"/></label><div><button type="button" className="marine-outline-pill" onClick={() => setAdvancePrompt(null)}>Cancel</button><button type="submit" className="marine-navy-pill">Save reason</button></div></form> : <form onSubmit={saveAdvanceReceived}><h3>{advancePrompt.project.advanceStatus === 'received' ? 'Edit advance received' : 'Approve advance received'}</h3><p>Enter details manually or attach a receipt for optional AI-assisted autofill. Review extracted values before saving.</p><button type="button" className="marine-outline-pill advance-switch-decision" disabled={advanceSaving || advanceAiBusy} onClick={() => { setAdvancePrompt((current) => ({ ...current, mode: 'not_received' })); setAdvanceForm((current) => ({ ...current, totalOrderValue: '', advanceAmount: '', balanceAmount: '', paymentDate: '', paymentMode: 'UPI', referenceNo: '', bankOrParty: '', notes: '' })); setAdvanceReceipt(null); setAdvanceAiNotice(''); }}>Change to Not Received</button><label className="advance-receipt-upload">{advanceAiBusy ? 'Reading receipt…' : 'Attach PO, payment receipt, or supporting file'}<input type="file" accept=".pdf,.doc,.docx,image/png,image/jpeg,image/webp" disabled={advanceAiBusy || advanceSaving} onChange={(event) => void extractAdvanceReceipt(event.target.files?.[0])}/></label>{advanceAiBusy && <div className="advance-ai-loading"><video src="/logo.webm" autoPlay loop muted playsInline/><span>Extracting receipt details…</span></div>}{advanceAiNotice && <small className="advance-ai-notice">{advanceAiNotice}</small>}<div className="advance-fields-grid"><label>Total Order Value (₹)<input type="number" min="0" step="0.01" value={advanceForm.totalOrderValue} onChange={(event) => setAdvanceForm((current) => ({ ...current, totalOrderValue: event.target.value }))}/></label><label>Advance Paid (₹)<input type="number" min="0" step="0.01" value={advanceForm.advanceAmount} onChange={(event) => setAdvanceForm((current) => ({ ...current, advanceAmount: event.target.value }))} required/></label><label>Balance Due (₹)<input readOnly value={Math.max(0, (Number(advanceForm.totalOrderValue) || 0) - (Number(advanceForm.advanceAmount) || 0)).toLocaleString('en-IN')}/></label><label>Payment Date<input type="date" value={advanceForm.paymentDate} onChange={(event) => setAdvanceForm((current) => ({ ...current, paymentDate: event.target.value }))}/></label><label>Payment Mode<select value={advanceForm.paymentMode} onChange={(event) => setAdvanceForm((current) => ({ ...current, paymentMode: event.target.value }))}>{['UPI','NEFT','RTGS','IMPS','Bank Transfer','Cheque','Cash'].map((mode) => <option key={mode}>{mode}</option>)}</select></label><label>UTR / Reference No.<input value={advanceForm.referenceNo} onChange={(event) => setAdvanceForm((current) => ({ ...current, referenceNo: event.target.value }))}/></label><label className="wide">Payer / Bank Name<input value={advanceForm.bankOrParty} onChange={(event) => setAdvanceForm((current) => ({ ...current, bankOrParty: event.target.value }))}/></label><label className="wide">Notes<textarea rows="2" value={advanceForm.notes} onChange={(event) => setAdvanceForm((current) => ({ ...current, notes: event.target.value }))}/></label></div>{Number(advanceForm.advanceAmount) > Number(advanceForm.totalOrderValue) && <small className="advance-warning">Advance amount exceeds total order value. Review before approval.</small>}<div><button type="button" className="marine-outline-pill" disabled={advanceSaving} onClick={() => setAdvancePrompt(null)}>Back</button><button type="button" className="marine-outline-pill" disabled={advanceSaving} onClick={() => setAdvancePrompt(null)}>Cancel</button><button type="submit" className="marine-navy-pill" disabled={advanceSaving || advanceAiBusy}>{advanceSaving ? 'Saving…' : 'Save & Approve'}</button></div></form>}
    </section></div>}
    {outcomePrompt && <div className="marine-cancel-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setOutcomePrompt(null); }}><section className="marine-cancel-modal proposal-outcome-modal" role="dialog" aria-modal="true"><button type="button" className="marine-drawer-close" onClick={() => setOutcomePrompt(null)} aria-label="Close"><X size={17}/></button><span>PROPOSAL OUTCOME · {outcomePrompt.project.id}</span>{outcomePrompt.mode === 'not-accepted' && <><h3>Client did not accept</h3><p>Choose whether to archive this enquiry or delete it permanently.</p><div className="proposal-modal-actions"><button className="marine-navy-pill" onClick={() => void archiveProposalOutcome(outcomePrompt.project, 'Not Accepted')}>Send to Case Study</button><button className="marine-outline-pill danger" onClick={() => { setDeleteMasterConfirm(''); setOutcomePrompt((current) => ({ ...current, mode: 'delete' })); }}>Delete Permanently</button></div></>}{outcomePrompt.mode === 'dropped' && <><h3>Drop this proposal?</h3><p>Enter a short reason, then choose whether to archive or delete the enquiry.</p><label>Drop reason<textarea rows="3" required value={dropReasonDraft} onChange={(event) => setDropReasonDraft(event.target.value)} placeholder="Why was this proposal dropped?"/></label><div className="proposal-modal-actions"><button className="marine-outline-pill" onClick={() => setOutcomePrompt(null)}>Cancel</button><button className="marine-navy-pill" disabled={!dropReasonDraft.trim() || Boolean(proposalActionId)} onClick={() => void recordDropped(outcomePrompt.project)}>Move to Case Study</button><button className="marine-outline-pill danger" disabled={!dropReasonDraft.trim()} onClick={() => { setDeleteMasterConfirm(''); setOutcomePrompt((current) => ({ ...current, mode: 'delete' })); }}>Delete Permanently</button></div></>}{outcomePrompt.mode === 'delete' && <><h3>Delete enquiry permanently?</h3><p>Type <b>{outcomePrompt.project.id}</b> to confirm permanent deletion of the enquiry and its attached documents.</p><input value={deleteMasterConfirm} onChange={(event) => setDeleteMasterConfirm(event.target.value)} placeholder={outcomePrompt.project.id}/><div className="proposal-modal-actions"><button className="marine-outline-pill" onClick={() => { setOutcomePrompt(null); setDeleteMasterConfirm(''); }}>Cancel</button><button className="marine-cancel-confirm" disabled={deleteMasterConfirm.trim() !== outcomePrompt.project.id} onClick={async () => { if (deleteMasterConfirm.trim() !== outcomePrompt.project.id) return; const project = outcomePrompt.project; setOutcomePrompt(null); await onDeleteProject?.(project, { confirmed: true }); }}>Delete permanently</button></div></>}</section></div>}
    {celebrationId && <div className="proposal-celebration" aria-live="polite"><span aria-hidden="true">🎉 🎊 🎉</span><b>Congratulations, Bhimreddy!</b><small>The proposal was accepted.</small></div>}
    {stopProject && <div className="marine-cancel-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setStopProject(null); }}><form className="marine-cancel-modal" onSubmit={confirmStop}><button type="button" className="marine-drawer-close" onClick={() => setStopProject(null)} aria-label="Close"><X size={17}/></button><span>CASE STUDY RECORD</span><h3>Stop this project?</h3><p>{stopProject.id} will move to Case Study at Stage {stopProject.stageIndex + 1}, with all documents and activity history.</p><label>Reason for stopping<textarea value={stopReason} onChange={(event) => setStopReason(event.target.value)} rows="3" required placeholder="Enter the reason for stopping"/></label><label>Optional note<textarea value={stopNote} onChange={(event) => setStopNote(event.target.value)} rows="2" placeholder="Additional context"/></label><div><button type="button" className="marine-outline-pill" onClick={() => setStopProject(null)}>Keep project active</button><button type="submit" className="marine-cancel-confirm">Stop & send to Case Study</button></div></form></div>}
    {clientPoEntry && <div className="marine-cancel-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !poUploadingId) setClientPoEntry(null); }}><form className="marine-cancel-modal client-po-entry-modal" role="dialog" aria-modal="true" onSubmit={saveClientPoEntry}><button type="button" className="marine-drawer-close" disabled={Boolean(poUploadingId)} onClick={() => setClientPoEntry(null)} aria-label="Close"><X size={17}/></button><span>ORDER CONFIRMATION · {clientPoEntry.id}</span><h3>Upload Client PO</h3><p>Save the client purchase order or reference with this enquiry. Attach a file, add text, or include a source link.</p><label>Title / reference<input value={clientPoForm.name} onChange={(event) => setClientPoForm((current) => ({ ...current, name: event.target.value }))} placeholder="Client PO or reference name"/></label><label className="client-po-file-picker">Attach file<input type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.png,.jpg,.jpeg,.webp,.txt,.md" onChange={(event) => setClientPoForm((current) => ({ ...current, file: event.target.files?.[0] || null }))}/>{clientPoForm.file && <small>{clientPoForm.file.name} · {(clientPoForm.file.size / 1024).toFixed(0)} KB</small>}</label><label>PO text / note<textarea rows="4" value={clientPoForm.text} onChange={(event) => setClientPoForm((current) => ({ ...current, text: event.target.value }))} placeholder="Paste or enter PO details"/></label><label>Source link<input type="url" value={clientPoForm.link} onChange={(event) => setClientPoForm((current) => ({ ...current, link: event.target.value }))} placeholder="https://…"/></label><div><button type="button" className="marine-outline-pill" disabled={Boolean(poUploadingId)} onClick={() => setClientPoEntry(null)}>Cancel</button><button type="submit" className="marine-navy-pill" disabled={Boolean(poUploadingId) || (!clientPoForm.file && !clientPoForm.text.trim() && !clientPoForm.link.trim())}>{poUploadingId ? 'Saving…' : 'Save Client PO'}</button></div></form></div>}
  </div>;
}
