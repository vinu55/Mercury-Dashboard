import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import AIWorkingOverlay from '../common/AIWorkingOverlay.jsx';
import CompanyLetterhead from '../reports/CompanyLetterhead.jsx';
import { ArrowLeft, ChevronRight, Check, FileText, Search, Sparkles, X, Upload, Plus, Save, Download, Eye, MoreHorizontal, Trash2 } from 'lucide-react';
import { getMarineFilePayload, MARINE_PHASES, saveMarineFilePayload } from '../../marineWorkflowUtils.js';
import { localIntakeFileUrl } from '../../utils/enquiryHelpers.js';

const productStages = ['Inventory / Sourcing', 'Dispatched / Shipped', 'In Transit / Travelling', 'Delivered', 'Handover Complete'];
const serviceStages = ['Mobilizing / Travelling', 'On-Site / Working', 'Testing / Inspection Done', 'Handover Complete'];
const paymentStages = ['Pending Advance', 'Partially Paid', 'Paid', 'Overdue'];
const vendorPaymentStages = ['Pending', 'Advance Paid', 'Partially Paid', 'Paid', 'Overdue'];
const paymentModes = ['UPI', 'NEFT', 'RTGS', 'IMPS', 'Bank Transfer', 'Cheque', 'Cash'];
const money = (value) => `₹${Number(value || 0).toLocaleString('en-IN')}`;
const balanceOf = (total, paid) => Math.max(0, Number(total || 0) - Number(paid || 0));
const paymentState = (status, total, paid, advance = 0) => {
  if (status === 'Overdue') return 'Overdue';
  if (Number(total) > 0 && Number(paid) >= Number(total)) return 'Full Paid';
  if (Number(paid) > 0 && Number(advance) > 0 && Number(paid) <= Number(advance)) return 'Advance Done';
  if (Number(paid) > 0) return 'Partial';
  return 'Pending';
};
const stamp = () => new Date().toISOString();
const isProduct = (p) => /product|spare|supply/i.test(`${p.jobType || ''} ${p.category || ''} ${p.service || ''}`);
const divisionLabel = (p) => p.division || (/land/i.test(p.area || '') ? 'Land' : /bioenergy/i.test(p.area || '') ? 'Bioenergy' : /solar/i.test(p.area || '') ? 'Solar Energy' : 'Marine');
const dateLabel = (value) => value ? new Date(value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
const makeReportRow = (label = '', value = '') => ({ label: String(label ?? ''), value: String(value ?? '') });
const buildExecutionReport = (project) => {
  const equipment = project.analysisReport?.equipment || {};
  const items = project.analysisReport?.items || [];
  const docs = project.documents || [];
  const history = project.history || [];
  const latest = (pattern) => [...history].reverse().find((item) => pattern.test(`${item.title || ''} ${item.description || ''}`));
  const stageHistory = (pattern) => history.filter((item) => pattern.test(`${item.title || ''} ${item.description || ''}`)).map((item) => `${item.title || ''}${item.description ? ` · ${item.description}` : ''}`).join('\n');
  const vendorNames = [...new Set([...(project.assignedManualVendors || []).map((vendor) => vendor.name), ...(project.assignedVendorIds || []).map((id) => { try { return (JSON.parse(localStorage.getItem('mercury-vendors') || '[]').find((vendor) => vendor.id === id) || {}).name; } catch { return ''; } }), project.vendor].filter(Boolean))].join(', ');
  const clientTotal = Number(project.totalAmount ?? project.advanceDetails?.totalOrderValue ?? 0);
  const clientPaid = Number(project.amountReceived ?? project.advanceDetails?.advanceAmount ?? 0);
  const vendorTotal = Number(project.vendorAmount || 0) + Number(project.travelCosts || 0);
  const vendorPaid = Number(project.vendorAmountPaid || 0);
  const proposal = project.aiProposal || project.proposal || {};
  const pi = project.proformaInvoice || {};
  const clientPo = docs.filter((doc) => /client.*po|purchase.order.*client/i.test(`${doc.name || ''} ${doc.kind || ''}`)).map((doc) => doc.name).join(', ');
  const vendorPo = docs.filter((doc) => doc.isVendorPo || /vendor.*po|purchase.order/i.test(`${doc.name || ''} ${doc.kind || ''}`)).map((doc) => doc.name).join(', ');
  const dates = (pattern) => history.filter((item) => pattern.test(`${item.title || ''} ${item.description || ''}`)).map((item) => dateLabel(item.timestamp || item.date)).filter(Boolean).join(', ');
  const stageRows = [
    { stage: '1. Intake', status: project.analysisReport ? 'Report saved' : 'Enquiry recorded', details: `Requirements: ${items.map((item) => `${item.description || item.item || 'Item'}${item.qty ? ` · Qty ${item.qty}` : ''}`).join('; ') || project.service || project.summary || 'See enquiry details'}. Source documents: ${docs.filter((doc) => /client|enquiry/i.test(`${doc.source || ''} ${doc.kind || ''}`)).map((doc) => doc.name).join(', ') || 'No source files recorded'}.`, dates: `${dateLabel(project.createdAt)}${dates(/intake|enquiry created/i) ? ` · ${dates(/intake|enquiry created/i)}` : ''}` },
    { stage: '2. Proposal / PI', status: project.proposalStatus || (proposal.status ? String(proposal.status) : 'Not recorded'), details: `Proposal: ${proposal.reportTitle || proposal.subjectLine || project.proposalReference || 'No proposal details saved'}. Proforma invoice: ${pi.invoiceNumber || pi.reference || project.commercialStatus || 'Not recorded'}.`, dates: dates(/proposal|proforma|pi sent/i) || 'No milestone date recorded' },
    { stage: '3. Order Confirmation', status: project.advanceStatus === 'received' ? 'Advance received' : project.commercialStatus || 'Not recorded', details: `Client PO: ${clientPo || (project.clientPoReceived ? 'Received' : 'Not recorded')}${project.clientReference ? ` · Ref ${project.clientReference}` : ''}. Advance: ${project.advanceStatus || 'Not recorded'}${project.advanceDetails?.advanceAmount ? ` · ${money(project.advanceDetails.advanceAmount)} received` : ''}${project.advanceDetails?.notes ? ` · ${project.advanceDetails.notes}` : ''}.`, dates: dates(/order confirmation|client po|advance/i) || project.advanceDetails?.paymentDate || 'No milestone date recorded' },
    { stage: '4. Vendor & PO', status: project.vendorStatus || (project.vendorConfirmed ? 'Confirmed' : 'Not recorded'), details: `Assigned vendor(s): ${vendorNames || 'Not assigned'}. Vendor PO: ${vendorPo || 'Not recorded'}. Vendor amount: ${vendorTotal ? money(vendorTotal) : 'Not recorded'}${project.vendorPaymentStatus ? ` · payment ${project.vendorPaymentStatus}` : ''}.`, dates: dates(/vendor|purchase order|rfq/i) || 'No milestone date recorded' },
    { stage: '5. Execution & Closure', status: project.executionComplete ? 'Completed' : currentExecutionLabel(project), details: `Execution stage: ${project.fulfillmentStatus || 'Not recorded'}. Client payment: ${project.paymentStatus || 'Pending'}; received ${money(clientPaid)} of ${clientTotal ? money(clientTotal) : 'not set'}. Vendor payment: ${project.vendorPaymentStatus || 'Pending'}; paid ${money(vendorPaid)} of ${vendorTotal ? money(vendorTotal) : 'not set'}. Technical / inspection documents: ${docs.filter((doc) => /inspection|technical|test|handover/i.test(`${doc.name || ''} ${doc.kind || ''}`)).map((doc) => doc.name).join(', ') || 'None recorded'}.`, dates: dates(/execution|fulfillment|handover|completed/i) || dateLabel(project.completedAt) },
  ];
  return {
    title: `${project.id} · Enquiry Process Report`,
    subtitle: 'Stage-by-stage project record',
    reportDate: dateLabel(new Date()),
    summaryRows: [
      makeReportRow('Master ID', project.id), makeReportRow('Client / Company', project.client), makeReportRow('Vessel / Site', project.vessel || project.site),
      makeReportRow('Equipment / Maker / Serial / IMO / Hull', [project.service || project.item, equipment.maker, equipment.model, equipment.serialNumber, equipment.imoNumber && `IMO ${equipment.imoNumber}`, equipment.hullNumber && `Hull ${equipment.hullNumber}`].filter(Boolean).join(' · ')),
      makeReportRow('Division & Job Type', `${divisionLabel(project)} · ${project.jobType || project.category || (isProduct(project) ? 'Products / Spare Parts' : 'Services')}`),
      makeReportRow('Enquiry Date', dateLabel(project.enquiryDate || project.createdAt)),
      makeReportRow('Requirements / Items', items.map((item) => `${item.description || item.item || 'Item'}${item.qty ? ` · ${item.qty} ${item.unit || ''}` : ''}`).join('\n') || project.summary || project.service || 'Not specified'),
    ],
    stageRows,
    paymentRows: [
      { party: 'Client Payment', total: clientTotal ? money(clientTotal) : 'Not set', paid: money(clientPaid), balance: clientTotal ? money(balanceOf(clientTotal, clientPaid)) : 'Not set', status: `${project.paymentStatus || 'Pending'}${project.advanceDetails?.paymentMode ? ` · ${project.advanceDetails.paymentMode}` : ''}${project.advanceDetails?.referenceNo ? ` · Ref ${project.advanceDetails.referenceNo}` : ''}` },
      { party: `Vendor Payment${vendorNames ? ` · ${vendorNames}` : ''}`, total: vendorTotal ? money(vendorTotal) : 'Not set', paid: money(vendorPaid), balance: vendorTotal ? money(balanceOf(vendorTotal, vendorPaid)) : 'Not set', status: `${project.vendorPaymentStatus || 'Pending'}${project.vendorPaymentMode ? ` · ${project.vendorPaymentMode}` : ''}${project.vendorPaymentReference ? ` · Ref ${project.vendorPaymentReference}` : ''}` },
      { party: 'Attached Documents', total: `${docs.length} files`, paid: docs.map((doc) => doc.name).join('\n') || 'None', balance: '', status: docs.map((doc) => `${doc.kind || 'File'} · Stage ${(doc.stage ?? 0) + 1}`).join('\n') },
    ],
    notes: [project.completionReason, project.technicalNotes, project.advanceDetails?.notes, project.vendorPaymentNote].filter(Boolean).join('\n') || 'No additional notes recorded.',
  };
};
const currentExecutionLabel = (project) => project.fulfillmentStatus || (isProduct(project) ? productStages[0] : serviceStages[0]);

export default function ExecutionDetails({ marineWorkflowProjects = [], isAdmin, onProjectsChange, onDeleteProject, notify, requestConfirmation, openEnquiryDocuments }) {
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [reportReview, setReportReview] = useState(null);
  const [reportEditing, setReportEditing] = useState(false);
  const [reportSaving, setReportSaving] = useState(false);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState('');
  const [textDraft, setTextDraft] = useState('');
  const [textName, setTextName] = useState('');
  const [documentDrafts, setDocumentDrafts] = useState({});
  const [paymentDrafts, setPaymentDrafts] = useState({});
  const [documentViewer, setDocumentViewer] = useState(null);
  const [documentViewerUrl, setDocumentViewerUrl] = useState('');
  const [vendorDirectory] = useState(() => { try { const stored = JSON.parse(localStorage.getItem('mercury-vendors') || '[]'); return Array.isArray(stored) ? stored : []; } catch { return []; } });
  const vendorsFor = (project) => [...vendorDirectory.filter((vendor) => (project.assignedVendorIds || []).includes(vendor.id)), ...(project.assignedManualVendors || [])];
  const [paymentEditor, setPaymentEditor] = useState(null);
  const [stopProjectId, setStopProjectId] = useState(null);
  const [actionMenuId, setActionMenuId] = useState(null);
  const [actionMenuPosition, setActionMenuPosition] = useState({ top: 0, right: 8 });
  const [stopReason, setStopReason] = useState('');
  const [stopNote, setStopNote] = useState('');
  const [executionCelebration, setExecutionCelebration] = useState(null);
  const projects = useMemo(() => marineWorkflowProjects
    .filter((p) => p.executionActive && !p.archived)
    .filter((p) => `${p.id} ${p.client} ${p.vessel} ${p.service}`.toLowerCase().includes(query.trim().toLowerCase())), [marineWorkflowProjects, query]);
  const selected = marineWorkflowProjects.find((p) => p.id === selectedId && p.executionActive && !p.archived);
  const paymentProject = marineWorkflowProjects.find((p) => p.id === paymentEditor?.id && p.executionActive && !p.archived);
  const stopProject = marineWorkflowProjects.find((p) => p.id === stopProjectId && p.executionActive && !p.archived);
  useEffect(() => {
    const project = selected || paymentProject;
    if (!project) return;
    setPaymentDrafts((current) => ({ ...current, [project.id]: {
      clientTotal: project.totalAmount ?? project.advanceDetails?.totalOrderValue ?? '', clientPaid: project.amountReceived ?? project.advanceDetails?.advanceAmount ?? '', clientAdvanceReceived: Number(project.clientAdvanceAmount ?? project.advanceDetails?.advanceAmount ?? 0) > 0, clientAdvanceAmount: project.clientAdvanceAmount ?? project.advanceDetails?.advanceAmount ?? '', clientFullPaid: project.paymentStatus === 'Paid', clientStatus: project.paymentStatus === 'Pending' ? 'Pending Advance' : project.paymentStatus || 'Pending Advance', clientMode: project.clientPaymentMode || '', clientDate: project.clientPaymentDate || '', clientReference: project.clientPaymentReference || '', clientNote: project.clientPaymentNote || '',
      vendorTotal: project.vendorAmount ?? '', travelCosts: project.travelCosts ?? '', vendorPaid: project.vendorAmountPaid ?? '', vendorAdvancePaid: Number(project.vendorAdvanceAmount || 0) > 0, vendorAdvanceAmount: project.vendorAdvanceAmount ?? '', vendorFullPaid: project.vendorPaymentStatus === 'Paid', vendorStatus: project.vendorPaymentStatus || 'Pending', vendorMode: project.vendorPaymentMode || '', vendorDate: project.vendorPaymentDate || '', vendorReference: project.vendorPaymentReference || '', vendorNote: project.vendorPaymentNote || '',
    } }));
  }, [selectedId, paymentEditor?.id]);
  useEffect(() => {
    const closeOnEscape = (event) => {
      if (event.key !== 'Escape') return;
      if (documentViewer) { setDocumentViewer(null); setDocumentViewerUrl(''); }
      else if (paymentEditor) setPaymentEditor(null);
      else if (stopProjectId) setStopProjectId(null);
      else if (reportReview || reportLoading || reportError) { setReportReview(null); setReportError(''); }
      else if (actionMenuId) setActionMenuId(null);
      else setSelectedId(null);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [documentViewer, paymentEditor, stopProjectId, reportReview, reportLoading, reportError, actionMenuId]);
  useEffect(() => {
    if (!actionMenuId) return undefined;
    const closeOnOutside = (event) => {
      if (!event.target.closest?.('.execution-row-menu-wrap')) setActionMenuId(null);
    };
    window.addEventListener('pointerdown', closeOnOutside);
    return () => window.removeEventListener('pointerdown', closeOnOutside);
  }, [actionMenuId]);
  const paymentEditorDraft = paymentDrafts[paymentProject?.id] || {};
  const changePaymentDraft = (projectId, key, value) => setPaymentDrafts((current) => ({ ...current, [projectId]: { ...(current[projectId] || {}), [key]: value } }));
  const toggleActionMenu = (event, id) => {
    if (actionMenuId === id) { setActionMenuId(null); return; }
    const rect = event.currentTarget.getBoundingClientRect();
    const menuHeight = 360;
    const top = rect.bottom + menuHeight <= window.innerHeight ? rect.bottom + 5 : Math.max(8, rect.top - menuHeight - 5);
    setActionMenuPosition({ top, right: Math.max(8, window.innerWidth - rect.right) });
    setActionMenuId(id);
  };
  const update = (project, patch, title) => {
    if (!isAdmin) return;
    const now = stamp();
    onProjectsChange?.(marineWorkflowProjects.map((p) => p.id === project.id ? { ...p, ...patch, history: [...(p.history || []), { timestamp: now, date: now.slice(0, 10), title, description: 'Execution record updated by Admin.' }] } : p));
    notify?.(title);
  };
  const stagesFor = (project) => isProduct(project) ? productStages : serviceStages;
  const currentExecutionStage = (project) => project.fulfillmentStatus || stagesFor(project)[0];
  const advanceExecution = (project) => {
    if (!isAdmin) return;
    const stages = stagesFor(project);
    const index = Math.max(0, stages.indexOf(currentExecutionStage(project)));
    if (index >= stages.length - 1) return;
    update(project, { fulfillmentStatus: stages[index + 1] }, 'Execution stage advanced');
  };
  const completeExecution = (project) => {
    if (!isAdmin || project.executionComplete) return;
    update(project, { executionComplete: true, completedAt: stamp() }, 'Execution marked complete');
    setExecutionCelebration({ id: project.id, client: project.client });
    window.setTimeout(() => setExecutionCelebration(null), 1800);
  };
  const moveExecutionToCaseStudy = (project) => {
    if (!isAdmin || !project.executionComplete) return;
    const now = stamp();
    update(project, { executionActive: false, archived: true, archiveType: 'Completed', status: 'Completed', completedAt: project.completedAt || now }, 'Project moved to Case Study');
    setSelectedId(null);
    setActionMenuId(null);
  };
  const renderActionMenu = (project, menuId) => actionMenuId !== menuId ? null : createPortal(
    <div className="execution-row-menu-wrap execution-portal-menu-wrap">
      <div className="execution-row-menu execution-row-menu-grouped" role="menu" style={{ top: actionMenuPosition.top, right: actionMenuPosition.right }}>
        <div className="execution-menu-heading">Go Back</div>
        <button role="menuitem" disabled={!isAdmin || stagesFor(project).indexOf(currentExecutionStage(project)) <= 0} onClick={() => { const stages = stagesFor(project); const index = stages.indexOf(currentExecutionStage(project)); update(project, { fulfillmentStatus: stages[Math.max(0, index - 1)] }, 'Execution stage moved back'); setActionMenuId(null); }}><span>Previous Execution Stage</span><small>{stagesFor(project)[Math.max(0, stagesFor(project).indexOf(currentExecutionStage(project)) - 1)] || 'Already at first stage'}</small></button>
        <div className="execution-menu-divider"/><div className="execution-menu-heading">Project</div>
        <button role="menuitem" onClick={() => { setActionMenuId(null); openEnquiryDocuments?.(project); if (!openEnquiryDocuments) setSelectedId(project.id); }}>View Documents</button>
        {(project.advanceStatus || project.advanceDetails || Number(project.clientAdvanceAmount || 0) > 0) && <button role="menuitem" onClick={() => { setActionMenuId(null); setPaymentEditor({ id: project.id, section: 'client' }); }}>Edit Advance</button>}
        <button role="menuitem" onClick={() => { setActionMenuId(null); setSelectedId(project.id); }}>Open Details</button>
        <button role="menuitem" onClick={() => { setActionMenuId(null); void openExecutionReport(project); }}>{(project.documents || []).some((doc) => doc.isExecutionReport || doc.structuredReport) ? 'View AI Report' : 'AI Report'}</button>
        <button role="menuitem" onClick={() => { setActionMenuId(null); returnToMarine(project); }}>Return to Marine</button>
        <button role="menuitem" onClick={() => { setActionMenuId(null); setStopProjectId(project.id); setStopReason(''); setStopNote(''); }}>Stop</button>
        {isAdmin && <button role="menuitem" className="danger" onClick={() => void deleteExecution(project)}><Trash2 size={13}/>Delete</button>}
      </div>
    </div>, document.body
  );
  const savePaymentCard = (project, section, event) => {
    event.preventDefault();
    if (!isAdmin) return;
    const data = new FormData(event.currentTarget);
    const client = section === 'client';
    const patch = client ? (() => {
      const total = Number(data.get('clientTotal') || 0);
      const received = Number(data.get('clientPaid') || 0);
      const fullPaid = data.get('clientFullPaid') === 'on' || (total > 0 && received >= total);
      const paid = fullPaid ? total : received;
      return {
        totalAmount: total, amountReceived: paid, paymentStatus: fullPaid ? 'Paid' : String(data.get('clientStatus') || (paid > 0 ? 'Partially Paid' : 'Pending Advance')),
        clientAdvanceReceived: data.get('clientAdvanceReceived') === 'on', clientAdvanceAmount: Number(data.get('clientAdvanceAmount') || 0),
        clientPaymentMode: String(data.get('clientMode') || ''), clientPaymentDate: String(data.get('clientDate') || ''), clientPaymentReference: String(data.get('clientReference') || ''), clientPaymentNote: String(data.get('clientNote') || ''),
      };
    })() : (() => {
      const total = Number(data.get('vendorTotal') || 0);
      const travel = Number(data.get('travelCosts') || 0);
      const agreed = total + travel;
      const amountPaid = Number(data.get('vendorPaid') || 0);
      const fullPaid = data.get('vendorFullPaid') === 'on' || (agreed > 0 && amountPaid >= agreed);
      return {
        vendorAmount: total, travelCosts: travel, vendorAmountPaid: fullPaid ? agreed : amountPaid, vendorPaymentStatus: fullPaid ? 'Paid' : String(data.get('vendorStatus') || (amountPaid > 0 ? 'Partially Paid' : 'Pending')),
        vendorAdvancePaid: data.get('vendorAdvancePaid') === 'on', vendorAdvanceAmount: Number(data.get('vendorAdvanceAmount') || 0),
        vendorPaymentMode: String(data.get('vendorMode') || ''), vendorPaymentDate: String(data.get('vendorDate') || ''), vendorPaymentReference: String(data.get('vendorReference') || ''), vendorPaymentNote: String(data.get('vendorNote') || ''),
      };
    })();
    update(project, patch, `Saved ${client ? 'client' : 'vendor'} payment`);
    setPaymentEditor(null);
  };
  const downloadDocument = async (doc) => {
    try {
      if (doc.externalUrl) {
        const urlBlob = new Blob([`${doc.name || 'Source link'}\n${doc.externalUrl}\n`], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(urlBlob); const link = document.createElement('a'); link.href = url; link.download = `${doc.name || 'source-link'}.txt`; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); return;
      }
      const stored = doc.storageKey ? await getMarineFilePayload(doc.storageKey) : doc.localPath ? await fetch(localIntakeFileUrl(doc.localPath)).then((response) => { if (!response.ok) throw new Error('The saved intake document could not be downloaded.'); return response.blob(); }) : null;
      const blob = stored || new Blob([doc.content || doc.textExtract || ''], { type: doc.type || 'text/plain' });
      const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = doc.name || 'project-document'; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) { window.alert(error.message || 'Could not download this document.'); }
  };
  const openDocumentViewer = async (doc) => {
    setDocumentViewerUrl('');
    setDocumentViewer(doc);
    if (doc.externalUrl) return;
    if (!doc.storageKey && !doc.localPath) return;
    try {
      const blob = doc.storageKey ? await getMarineFilePayload(doc.storageKey) : await fetch(localIntakeFileUrl(doc.localPath)).then((response) => { if (!response.ok) throw new Error('The saved intake document could not be opened.'); return response.blob(); });
      if (!blob) throw new Error('The stored file payload could not be found.');
      setDocumentViewerUrl(URL.createObjectURL(blob));
    } catch (error) { setDocumentViewer((current) => current ? { ...current, viewerError: error.message || 'Could not load this file.' } : current); }
  };
  useEffect(() => () => { if (documentViewerUrl) URL.revokeObjectURL(documentViewerUrl); }, [documentViewerUrl]);
  const documentBadge = (doc) => {
    const text = `${doc.kind || ''} ${doc.name || ''} ${doc.stageName || ''} ${doc.source || ''}`.toLowerCase();
    if (/client enquiry/.test(text)) return 'Client Enquiry';
    if (/mid-process|client file|client note/.test(text)) return 'Client Mid-Process';
    if (/rfq|purchase order|vendor proposal/.test(text)) return 'AI RFQ/PO';
    if (/vendor response|vendor quote/.test(text)) return 'Vendor Response';
    if (/intake/.test(text)) return 'AI Intake';
    if (/proposal/.test(text)) return 'AI Proposal';
    if (/note/.test(text)) return 'Admin Note';
    return doc.source === 'Client' ? 'Client Enquiry' : 'Admin Document';
  };
  const addTextDocument = (project) => {
    if (!isAdmin || !textDraft.trim()) return;
    const now = stamp();
    const name = (textName.trim() || 'Execution_Note.txt').replace(/[\\/:*?"<>|]/g, '_');
    const doc = { id: `execution-note-${Date.now()}`, name, kind: 'Execution note', stage: 4, stageName: 'Execution Details', date: now.slice(0, 10), uploadedAt: now, timestamp: now, type: 'text/plain', extension: '.txt', source: 'Admin', content: textDraft.trim(), size: new Blob([textDraft.trim()]).size };
    update(project, { documents: [...(project.documents || []), doc] }, 'Execution note added');
    setTextDraft(''); setTextName('');
  };
  const addFileDocument = async (project, file) => {
    if (!isAdmin || !file) return;
    const now = stamp(); const id = `execution-file-${Date.now()}`; const storageKey = `${project.id}/${id}`;
    try {
      await saveMarineFilePayload(storageKey, file);
      const doc = { id, name: file.name, kind: 'Execution attachment', stage: 4, stageName: 'Execution Details', date: now.slice(0, 10), uploadedAt: now, timestamp: now, type: file.type || 'application/octet-stream', extension: `.${file.name.split('.').pop()}`, source: 'Admin', size: file.size, storageKey };
      update(project, { documents: [...(project.documents || []), doc] }, 'Execution document attached');
    } catch (error) { window.alert(error.message || 'Could not save this attachment in the browser.'); }
  };
  const saveDocumentEdits = (project, doc) => {
    const draft = documentDrafts[doc.id] || {};
    const name = String(draft.name ?? doc.name).trim();
    if (!name) return;
    const documents = (project.documents || []).map((item) => item.id === doc.id ? { ...item, name, ...(draft.content !== undefined ? { content: draft.content } : {}), updatedAt: stamp() } : item);
    update(project, { documents }, 'Execution document edited');
    setDocumentDrafts((current) => { const next = { ...current }; delete next[doc.id]; return next; });
  };
  const returnToMarine = async (project) => {
    if (!isAdmin || !await requestConfirmation(`Return ${project.id} to Marine at Vendor Management?`, { title: 'Return to Marine?', confirmLabel: 'Return to Marine' })) return;
    const now = stamp();
    onProjectsChange?.(marineWorkflowProjects.map((p) => p.id === project.id ? { ...p, executionActive: false, archived: false, archiveType: null, stageIndex: 3, status: 'Vendor fulfilment confirmed', completedAt: null, history: [...(p.history || []), { timestamp: now, date: now.slice(0, 10), title: 'Returned to Marine workflow', description: 'Admin moved this project back to Vendor Management for further coordination.' }] } : p));
    notify?.('Project returned to Marine');
    setSelectedId(null);
  };
  const deleteExecution = async (project) => {
    if (!isAdmin || !onDeleteProject) return;
    setActionMenuId(null);
    const removed = await onDeleteProject(project);
    if (removed) setSelectedId(null);
  };
  const openExecutionReport = async (project) => {
    if (!project) return;
    const saved = (project.documents || []).find((doc) => doc.isExecutionReport || doc.structuredReport || /Execution_Process_Report/i.test(doc.name || ''));
    if (saved?.structuredReport) {
      setReportReview({ projectId: project.id, documentId: saved.id, data: saved.structuredReport, saved: true });
      setReportEditing(false); setReportError(''); return;
    }
    if (!isAdmin) return;
    setReportLoading(true); setReportError('');
    let data = buildExecutionReport(project);
    try {
      const compactProject = { id: project.id, client: project.client, vessel: project.vessel || project.site, service: project.service, division: divisionLabel(project), jobType: project.jobType, status: project.status, stageIndex: project.stageIndex, fulfillmentStatus: project.fulfillmentStatus, proposalStatus: project.proposalStatus, commercialStatus: project.commercialStatus, paymentStatus: project.paymentStatus, totalAmount: project.totalAmount, amountReceived: project.amountReceived, advanceStatus: project.advanceStatus, advanceDetails: project.advanceDetails, vendorAmount: project.vendorAmount, vendorAmountPaid: project.vendorAmountPaid, vendorPaymentStatus: project.vendorPaymentStatus, vendorPaymentMode: project.vendorPaymentMode, vendorPaymentReference: project.vendorPaymentReference, vendorPaymentNote: project.vendorPaymentNote, vendorNames: vendorsFor(project).map((vendor) => vendor.name), history: (project.history || []).map(({ date, timestamp, title, description }) => ({ date, timestamp, title, description })), documents: (project.documents || []).map(({ name, kind, source, stage, uploadedAt, date }) => ({ name, kind, source, stage, uploadedAt, date })), analysisReport: project.analysisReport ? { overview: project.analysisReport.overview, equipment: project.analysisReport.equipment, items: project.analysisReport.items } : null, aiProposal: project.aiProposal ? { status: project.aiProposal.status, subjectLine: project.aiProposal.subjectLine, items: project.aiProposal.items } : null, proformaInvoice: project.proformaInvoice ? { invoiceNumber: project.proformaInvoice.invoiceNumber, reference: project.proformaInvoice.reference } : null };
      const response = await fetch('/api/execution/report', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(20000), body: JSON.stringify({ project: compactProject }) });
      const result = await response.json().catch(() => ({}));
      if (response.ok && result.content) {
        const aiSummary = String(result.content).replace(/[#*`|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 1800);
        if (aiSummary) data = { ...data, summaryRows: [...data.summaryRows, makeReportRow('Project Summary', aiSummary)] };
      }
    } catch {
      // The deterministic report remains complete and editable when the AI service is unavailable.
    } finally { setReportLoading(false); }
    setReportReview({ projectId: project.id, documentId: null, data, saved: false });
    setReportEditing(true);
  };
  const saveExecutionReport = () => {
    if (!reportReview || !isAdmin) return;
    const project = marineWorkflowProjects.find((item) => item.id === reportReview.projectId);
    if (!project) return;
    setReportSaving(true);
    const now = stamp();
    const existing = (project.documents || []).find((doc) => doc.id === reportReview.documentId || doc.isExecutionReport);
    const document = { ...(existing || {}), id: existing?.id || `execution-report-${project.id}`, name: `${project.id}_Execution_Process_Report`, kind: 'Execution Process Report', stage: 4, stageName: 'Execution Details', date: now.slice(0, 10), uploadedAt: existing?.uploadedAt || now, updatedAt: now, timestamp: now, type: 'application/vnd.mercury.execution-report+json', extension: '.report', source: 'Admin', isExecutionReport: true, structuredReport: reportReview.data, content: 'Structured stage-by-stage execution report.' };
    const documents = existing ? (project.documents || []).map((doc) => doc.id === existing.id ? document : doc) : [...(project.documents || []), document];
    update(project, { documents }, 'Execution report saved to enquiry documents');
    setReportReview({ projectId: project.id, documentId: document.id, data: reportReview.data, saved: true });
    setReportEditing(false); setReportSaving(false);
  };
  const stopExecution = (event) => {
    event.preventDefault();
    if (!stopProject || !stopReason.trim() || !isAdmin) return;
    const now = stamp();
    onProjectsChange?.(marineWorkflowProjects.map((p) => p.id === stopProject.id ? { ...p, executionActive: false, archived: true, archiveType: 'Stopped', status: 'Stopped', stoppedAt: now, stoppedAtStage: p.stageIndex, stopReason: stopReason.trim(), stopNote: stopNote.trim(), history: [...(p.history || []), { timestamp: now, date: now.slice(0,10), title: 'Execution stopped and archived', description: `${stopReason.trim()}${stopNote.trim() ? ` · ${stopNote.trim()}` : ''}` }] } : p));
    notify?.('Project moved to Case Study');
    setStopProjectId(null); setStopReason(''); setStopNote(''); setSelectedId(null);
  };
  return <section className="execution-workspace">
    <AIWorkingOverlay open={reportLoading} title="Creating Execution Report" description="AI is compiling the project, fulfillment, vendor, and payment records." />
    {executionCelebration && <div className="execution-completion-celebration" role="status" aria-live="polite"><span aria-hidden="true">🎉</span><b>Congratulations, Bhimreddy!</b><small>{executionCelebration.client} execution is complete.</small></div>}
    <header className="execution-page-head"><div><span>MARINE OPERATIONS</span><h2>Execution Details</h2><p>Converted orders · execution stage, inspection, and payment tracking</p></div><strong>{projects.length} active</strong></header>
    <div className="execution-toolbar"><label><Search size={15}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search Master ID, client, vessel, or service"/></label></div>
    <div className="execution-table-wrap"><table className="execution-table"><thead><tr><th>MASTER ID</th><th>CLIENT / VESSEL</th><th>SERVICE / ITEM</th><th>STAGE</th><th>EXECUTION STAGE</th><th>CLIENT PAYMENT</th><th>VENDOR PAYMENT</th><th>DATE</th><th>ACTIONS</th></tr></thead><tbody>
      {projects.map((p) => {
        const clientTotal = Number(p.totalAmount ?? p.advanceDetails?.totalOrderValue ?? 0);
        const clientPaid = Number(p.amountReceived ?? p.advanceDetails?.advanceAmount ?? 0);
        const clientAdvance = Number(p.clientAdvanceAmount ?? p.advanceDetails?.advanceAmount ?? 0);
        const clientDue = balanceOf(clientTotal, clientPaid);
        const clientState = paymentState(p.paymentStatus, clientTotal, clientPaid, clientAdvance);
        const vendorTotal = Number(p.vendorAmount || 0) + Number(p.travelCosts || 0);
        const vendorPaid = Number(p.vendorAmountPaid || 0);
        const vendorDue = balanceOf(vendorTotal, vendorPaid);
        const vendorState = paymentState(p.vendorPaymentStatus, vendorTotal, vendorPaid, Number(p.vendorAdvanceAmount || 0));
        const executionStages = stagesFor(p);
        const executionStage = currentExecutionStage(p);
        const isLastExecutionStage = executionStages.indexOf(executionStage) >= executionStages.length - 1;
        return <tr key={p.id} onClick={() => setSelectedId(p.id)}>
          <td><b className="execution-id">{p.id}</b></td>
          <td><b>{p.client}</b><small><span className="execution-division-tag">{divisionLabel(p)}</span>{p.vessel || 'Site / vessel not set'}</small></td>
          <td>{p.service || p.item || 'Not specified'}</td>
          <td><span className="execution-stage">Execution</span>{p.commercialStatus && <small className="execution-commercial-status">{p.commercialStatus}</small>}{p.executionComplete && <small className="execution-completion-pill done">Completed</small>}</td>
          <td><span className="execution-stage execution-progress-stage">{executionStage}</span></td>
          <td className="execution-payment-cell"><span className={`execution-payment-state state-${clientState.toLowerCase().replace(/\s+/g,'-')}`}>{clientState}</span>{clientAdvance > 0 && <small>Adv: {money(clientAdvance)}</small>}<small>Total: {clientTotal > 0 ? money(clientTotal) : 'Not set'}</small><small>Received: {money(clientPaid)}</small><small>{clientDue > 0 ? `Remaining: ${money(clientDue)}` : clientTotal > 0 ? 'Settled' : 'Remaining: Not set'}</small><button className="execution-row-edit" onClick={(e)=>{e.stopPropagation();setPaymentEditor({ id: p.id, section: 'client' });}}>Manage Client Payment</button></td>
          <td className="execution-payment-cell"><span className={`execution-payment-state state-${vendorState.toLowerCase().replace(/\s+/g,'-')}`}>{vendorState}</span>{Number(p.vendorAdvanceAmount || 0) > 0 && <small>Adv: {money(p.vendorAdvanceAmount)}</small>}<small>Total: {vendorTotal > 0 ? money(vendorTotal) : 'Not set'}</small><small>Paid: {money(vendorPaid)}</small><small>{vendorDue > 0 ? `Remaining: ${money(vendorDue)}` : vendorTotal > 0 ? 'Settled' : 'Remaining: Not set'}</small><button className="execution-row-edit" onClick={(e)=>{e.stopPropagation();setPaymentEditor({ id: p.id, section: 'vendor' });}}>Manage Vendor Payment</button></td>
          <td>{dateLabel(p.convertedAt || p.createdAt)}</td>
          <td className="execution-actions-cell" onClick={(e)=>e.stopPropagation()}>
            <div className="execution-actions-layout">
              <div className="execution-actions-main">
                <div className="execution-row-progress-actions">
                  <small>Execution Stage · {executionStage}</small>
                  <div className="execution-action-strip">
                    {!p.executionComplete && !isLastExecutionStage && <button type="button" className="execution-next-stage" disabled={!isAdmin} onClick={()=>advanceExecution(p)}>Next <ChevronRight size={14}/></button>}
                    {!p.executionComplete && isLastExecutionStage && <button type="button" className="execution-complete" disabled={!isAdmin} onClick={()=>completeExecution(p)}><Check size={13}/>Complete</button>}
                    {p.executionComplete && <button type="button" className="execution-move-case" disabled={!isAdmin} onClick={()=>moveExecutionToCaseStudy(p)}>Move to Case Study</button>}
                    <button className="execution-open" disabled={reportLoading} onClick={()=>void openExecutionReport(p)}>{(p.documents || []).some((doc) => doc.isExecutionReport || doc.structuredReport) ? 'View AI Report' : 'AI Report'}</button>
                    <div className="execution-row-menu-wrap"><button type="button" className="execution-more-button" aria-label="More execution actions" aria-expanded={actionMenuId === p.id} onClick={(event)=>toggleActionMenu(event,p.id)}><MoreHorizontal size={17}/></button></div>
                  </div>
                </div>
              </div>
            </div>
            {renderActionMenu(p,p.id)}
          </td>
        </tr>;
      })}
      {!projects.length && <tr><td colSpan="9"><div className="execution-empty">No converted orders match this view.</div></td></tr>}
    </tbody></table></div>
    {selected && <><button className="execution-scrim" aria-label="Close execution details" onClick={() => setSelectedId(null)}/><aside className="execution-drawer" role="dialog" aria-modal="true"><header><div><span>ACTIVE EXECUTION · {selected.id}</span><h3>{selected.client}</h3><p><span className="execution-division-tag">{divisionLabel(selected)}</span>{selected.vessel} · {selected.service}</p></div><div className="execution-drawer-header-actions"><div className="execution-row-menu-wrap"><button type="button" className="execution-more-button" aria-label="More execution actions" aria-expanded={actionMenuId === 'drawer'} onClick={(event)=>toggleActionMenu(event,'drawer')}><MoreHorizontal size={17}/></button></div>{renderActionMenu(selected,'drawer')}<button onClick={() => setSelectedId(null)} aria-label="Close"><X size={17}/></button></div></header><div className="execution-drawer-body">
      <section className="execution-summary"><div><small>Workflow stage</small><b>{MARINE_PHASES[selected.stageIndex]?.label || 'Execution Details'}</b></div><div><small>Category</small><b>{isProduct(selected) ? 'Products / Spare Parts' : 'Services'}</b></div><div><small>Execution stage</small><b>{currentExecutionStage(selected)}</b></div><div className="wide"><small>Assigned vendor</small><b>{vendorsFor(selected).map((vendor) => vendor.name).join(', ') || selected.vendor || 'No vendor assigned'}</b></div></section>
      <section className="execution-attachments"><header><div><h4><FileText size={15}/>Project documents</h4><small>Files and notes attached to this execution record</small></div><span>{selected.documents?.length || 0}</span></header>{(selected.documents || []).length ? <div className="execution-document-list">{selected.documents.map((doc) => { const draft = documentDrafts[doc.id] || {}; return <article className="execution-document-row" key={doc.id}><details><summary><FileText size={15}/><span className="execution-document-title"><b>{doc.name}</b><small>{documentBadge(doc)} · Stage {(doc.stage ?? 4) + 1} · {dateLabel(doc.uploadedAt || doc.date)}</small></span><span className="execution-document-expander">Preview / Expand</span></summary><div className="execution-document-row-body"><label>File name<input aria-label="File name" disabled={!isAdmin} value={draft.name ?? doc.name} onChange={(e) => setDocumentDrafts((current) => ({ ...current, [doc.id]: { name: e.target.value } }))}/></label>{isAdmin && <button type="button" className="execution-row-edit" onClick={() => saveDocumentEdits(selected, doc)}><Save size={12}/>Save Name</button>}{(doc.content || doc.textExtract) && <div className="execution-document-preview"><pre>{doc.content || doc.textExtract}</pre></div>}</div></details><div className="execution-document-quick-actions">{doc.structuredReport ? <button type="button" onClick={() => { setReportReview({ projectId: selected.id, documentId: doc.id, data: doc.structuredReport, saved: true }); setReportEditing(false); }}><Eye size={12}/>View Report</button> : <button type="button" onClick={() => void openDocumentViewer(doc)}><Eye size={12}/>View</button>}<button type="button" onClick={() => void downloadDocument(doc)}><Download size={12}/>Download</button></div></article>; })}</div> : <p className="execution-empty-docs">No project documents are attached.</p>}
        <details className="execution-add-document"><summary><Plus size={14}/>Add Document / Note</summary><div className="execution-add-document-body"><label>Document name<input value={textName} onChange={(e) => setTextName(e.target.value)} placeholder="e.g. Inspection notes" disabled={!isAdmin}/></label><label>Text / note<textarea rows="3" value={textDraft} onChange={(e) => setTextDraft(e.target.value)} placeholder="Type or paste a project note" disabled={!isAdmin}/></label><button type="button" disabled={!isAdmin || !textDraft.trim()} onClick={() => addTextDocument(selected)}><Plus size={13}/>Add text</button><label className="execution-upload" onDragOver={(e)=>e.preventDefault()} onDrop={(e)=>{e.preventDefault();if(isAdmin)void addFileDocument(selected,e.dataTransfer.files?.[0])}}><Upload size={13}/>Attach file or drop it here<input disabled={!isAdmin} type="file" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp,.txt,.md" onChange={(e) => { void addFileDocument(selected, e.target.files?.[0]); e.target.value = ''; }}/></label></div></details>
      </section>
    </div><footer className="execution-drawer-actions"><button disabled={reportLoading} onClick={() => openExecutionReport(selected)}><Sparkles size={14}/>{reportLoading ? 'Generating…' : (selected.documents || []).some((doc) => doc.isExecutionReport || doc.structuredReport) ? 'View AI Report' : 'AI Report'}</button><button onClick={() => returnToMarine(selected)}><ArrowLeft size={14}/>Return to Marine</button><button className="execution-stop" onClick={() => { setStopProjectId(selected.id); setStopReason(''); setStopNote(''); }}>Stop</button>{selected.executionComplete ? <button className="execution-case-study" disabled={!isAdmin} onClick={() => moveExecutionToCaseStudy(selected)}>Move to Case Study</button> : currentExecutionStage(selected) === stagesFor(selected).at(-1) ? <button className="execution-complete" disabled={!isAdmin} onClick={() => completeExecution(selected)}><Check size={13}/>Complete</button> : null}</footer></aside></>}
    {paymentProject && <div className="execution-report-overlay" onMouseDown={(e) => e.target === e.currentTarget && setPaymentEditor(null)}>
      <form className="execution-quick-payment execution-payment-modal" onSubmit={(event) => savePaymentCard(paymentProject, paymentEditor.section, event)}>
        <header className="execution-payment-modal-header"><div><span>PAYMENT RECORD · {paymentProject.id}</span><h3>{paymentEditor.section === 'client' ? 'Client Payment' : 'Vendor Payment'}</h3></div><button type="button" className="execution-payment-close" aria-label="Close payment form" onClick={() => setPaymentEditor(null)}><X size={17}/></button></header>
        {paymentEditor.section === 'client' ? <>
          <label>Payment status<select name="clientStatus" value={paymentEditorDraft.clientStatus || 'Pending Advance'} disabled={!isAdmin} onChange={(e) => changePaymentDraft(paymentProject.id, 'clientStatus', e.target.value)}>{paymentStages.map((value) => <option key={value}>{value}</option>)}</select></label>
          <div className="execution-payment-fields"><label>Total contract / order amount (₹)<input name="clientTotal" type="number" min="0" step="0.01" value={paymentEditorDraft.clientTotal ?? ''} disabled={!isAdmin} onChange={(e) => changePaymentDraft(paymentProject.id, 'clientTotal', e.target.value)}/></label><label>Total received so far (₹)<input name="clientPaid" type="number" min="0" step="0.01" value={paymentEditorDraft.clientPaid ?? ''} disabled={!isAdmin} onChange={(e) => changePaymentDraft(paymentProject.id, 'clientPaid', e.target.value)}/></label></div>
          <div className="execution-payment-fields"><label className="execution-payment-toggle"><input type="checkbox" name="clientAdvanceReceived" checked={Boolean(paymentEditorDraft.clientAdvanceReceived)} disabled={!isAdmin} onChange={(e) => changePaymentDraft(paymentProject.id, 'clientAdvanceReceived', e.target.checked)}/>Advance received</label><label>Advance amount (₹)<input name="clientAdvanceAmount" type="number" min="0" step="0.01" value={paymentEditorDraft.clientAdvanceAmount ?? ''} disabled={!isAdmin || !paymentEditorDraft.clientAdvanceReceived} onChange={(e) => changePaymentDraft(paymentProject.id, 'clientAdvanceAmount', e.target.value)}/></label></div>
          <label className="execution-payment-toggle"><input type="checkbox" name="clientFullPaid" checked={Boolean(paymentEditorDraft.clientFullPaid)} disabled={!isAdmin} onChange={(e) => { changePaymentDraft(paymentProject.id, 'clientFullPaid', e.target.checked); if (e.target.checked) changePaymentDraft(paymentProject.id, 'clientPaid', paymentEditorDraft.clientTotal || ''); }}/>Full payment done</label>
          <div className="execution-balance"><small>Remaining balance</small><b>{money(balanceOf(paymentEditorDraft.clientTotal, paymentEditorDraft.clientFullPaid ? paymentEditorDraft.clientTotal : paymentEditorDraft.clientPaid))}</b>{Number(paymentEditorDraft.clientPaid || 0) > Number(paymentEditorDraft.clientTotal || 0) && <small className="execution-payment-warning">Received amount is above the total. Check the figures.</small>}</div>
          <div className="execution-payment-fields"><label>Payment mode<select name="clientMode" value={paymentEditorDraft.clientMode || ''} disabled={!isAdmin} onChange={(e) => changePaymentDraft(paymentProject.id, 'clientMode', e.target.value)}><option value="">Select payment mode</option>{paymentModes.map((mode) => <option key={mode}>{mode}</option>)}</select></label><label>Payment date<input name="clientDate" type="date" value={paymentEditorDraft.clientDate || ''} disabled={!isAdmin} onChange={(e) => changePaymentDraft(paymentProject.id, 'clientDate', e.target.value)}/></label></div>
          <label>Reference / UTR number<input name="clientReference" value={paymentEditorDraft.clientReference || ''} disabled={!isAdmin} onChange={(e) => changePaymentDraft(paymentProject.id, 'clientReference', e.target.value)}/></label><label>Notes<textarea name="clientNote" rows="2" value={paymentEditorDraft.clientNote || ''} disabled={!isAdmin} onChange={(e) => changePaymentDraft(paymentProject.id, 'clientNote', e.target.value)}/></label>
        </> : <>
          <label>Payment status<select name="vendorStatus" value={paymentEditorDraft.vendorStatus || 'Pending'} disabled={!isAdmin} onChange={(e) => changePaymentDraft(paymentProject.id, 'vendorStatus', e.target.value)}>{vendorPaymentStages.map((value) => <option key={value}>{value}</option>)}</select></label>
          <div className="execution-payment-fields"><label>Agreed vendor amount (₹)<input name="vendorTotal" type="number" min="0" step="0.01" value={paymentEditorDraft.vendorTotal ?? ''} disabled={!isAdmin} onChange={(e) => changePaymentDraft(paymentProject.id, 'vendorTotal', e.target.value)}/></label><label>Travel costs (₹)<input name="travelCosts" type="number" min="0" step="0.01" value={paymentEditorDraft.travelCosts ?? ''} disabled={!isAdmin} onChange={(e) => changePaymentDraft(paymentProject.id, 'travelCosts', e.target.value)}/></label></div>
          <div className="execution-payment-fields"><label>Total paid to vendor (₹)<input name="vendorPaid" type="number" min="0" step="0.01" value={paymentEditorDraft.vendorPaid ?? ''} disabled={!isAdmin} onChange={(e) => changePaymentDraft(paymentProject.id, 'vendorPaid', e.target.value)}/></label><label className="execution-payment-toggle"><input type="checkbox" name="vendorAdvancePaid" checked={Boolean(paymentEditorDraft.vendorAdvancePaid)} disabled={!isAdmin} onChange={(e) => changePaymentDraft(paymentProject.id, 'vendorAdvancePaid', e.target.checked)}/>Advance paid</label></div>
          <label>Advance amount (₹)<input name="vendorAdvanceAmount" type="number" min="0" step="0.01" value={paymentEditorDraft.vendorAdvanceAmount ?? ''} disabled={!isAdmin || !paymentEditorDraft.vendorAdvancePaid} onChange={(e) => changePaymentDraft(paymentProject.id, 'vendorAdvanceAmount', e.target.value)}/></label>
          <label className="execution-payment-toggle"><input type="checkbox" name="vendorFullPaid" checked={Boolean(paymentEditorDraft.vendorFullPaid)} disabled={!isAdmin} onChange={(e) => { changePaymentDraft(paymentProject.id, 'vendorFullPaid', e.target.checked); if (e.target.checked) changePaymentDraft(paymentProject.id, 'vendorPaid', String(Number(paymentEditorDraft.vendorTotal || 0) + Number(paymentEditorDraft.travelCosts || 0))); }}/>Full payment done</label>
          <div className="execution-balance"><small>Remaining balance</small><b>{money(balanceOf(Number(paymentEditorDraft.vendorTotal || 0) + Number(paymentEditorDraft.travelCosts || 0), paymentEditorDraft.vendorFullPaid ? Number(paymentEditorDraft.vendorTotal || 0) + Number(paymentEditorDraft.travelCosts || 0) : paymentEditorDraft.vendorPaid))}</b>{Number(paymentEditorDraft.vendorPaid || 0) > Number(paymentEditorDraft.vendorTotal || 0) + Number(paymentEditorDraft.travelCosts || 0) && <small className="execution-payment-warning">Paid amount is above the total. Check the figures.</small>}</div>
          <div className="execution-payment-fields"><label>Payment mode<select name="vendorMode" value={paymentEditorDraft.vendorMode || ''} disabled={!isAdmin} onChange={(e) => changePaymentDraft(paymentProject.id, 'vendorMode', e.target.value)}><option value="">Select payment mode</option>{paymentModes.map((mode) => <option key={mode}>{mode}</option>)}</select></label><label>Payment date<input name="vendorDate" type="date" value={paymentEditorDraft.vendorDate || ''} disabled={!isAdmin} onChange={(e) => changePaymentDraft(paymentProject.id, 'vendorDate', e.target.value)}/></label></div>
          <label>Reference / UTR number<input name="vendorReference" value={paymentEditorDraft.vendorReference || ''} disabled={!isAdmin} onChange={(e) => changePaymentDraft(paymentProject.id, 'vendorReference', e.target.value)}/></label><label>Notes<textarea name="vendorNote" rows="2" value={paymentEditorDraft.vendorNote || ''} disabled={!isAdmin} onChange={(e) => changePaymentDraft(paymentProject.id, 'vendorNote', e.target.value)}/></label>
        </>}
        <button className="execution-card-save" disabled={!isAdmin}>Save</button>
      </form>
    </div>}
    {documentViewer && <div className="execution-document-viewer-overlay" onMouseDown={(event)=>{if(event.target===event.currentTarget){setDocumentViewer(null);setDocumentViewerUrl('')}}}><section className="execution-document-viewer" role="dialog" aria-modal="true" aria-label={`View ${documentViewer.name}`}><header><div><span>{documentBadge(documentViewer)} · STAGE {(documentViewer.stage ?? 4) + 1}</span><h3>{documentViewer.name}</h3><p>{selected?.id || documentViewer.stageName || 'Execution project'} · {dateLabel(documentViewer.uploadedAt || documentViewer.date)}</p></div><button type="button" aria-label="Close document viewer" onClick={()=>{setDocumentViewer(null);setDocumentViewerUrl('')}}><X size={17}/></button></header><div className="execution-document-viewer-body">{documentViewer.viewerError ? <p className="execution-report-error">{documentViewer.viewerError}</p> : documentViewer.externalUrl ? <div className="execution-viewer-fallback"><b>Saved source link</b><a href={documentViewer.externalUrl} target="_blank" rel="noreferrer">{documentViewer.externalUrl}</a></div> : /^image\//i.test(documentViewer.type || '') && documentViewerUrl ? <img src={documentViewerUrl} alt={documentViewer.name}/> : documentViewer.type === 'application/pdf' && documentViewerUrl ? <iframe src={documentViewerUrl} title={documentViewer.name}/> : documentViewer.type?.startsWith('text/') && documentViewerUrl ? <iframe src={documentViewerUrl} title={documentViewer.name}/> : documentViewer.content || documentViewer.textExtract ? <pre>{documentViewer.content || documentViewer.textExtract}</pre> : documentViewerUrl ? <div className="execution-viewer-fallback"><FileText size={26}/><b>Preview is not available for this file type.</b><span>Download the file to open it in a compatible app.</span></div> : <div className="execution-viewer-fallback"><FileText size={26}/><b>Loading document preview…</b></div>}</div><footer>{documentViewer.externalUrl && <a href={documentViewer.externalUrl} target="_blank" rel="noreferrer">Open link</a>}<button type="button" onClick={()=>void downloadDocument(documentViewer)}><Download size={13}/>{documentViewer.externalUrl ? 'Save link' : 'Download'}</button><button type="button" onClick={()=>{setDocumentViewer(null);setDocumentViewerUrl('')}}>Close</button></footer></section></div>}
    {stopProject && <div className="execution-report-overlay" onMouseDown={(e)=>e.target===e.currentTarget&&setStopProjectId(null)}><form className="execution-quick-payment" onSubmit={stopExecution}><button type="button" className="execution-report-close" onClick={()=>setStopProjectId(null)}>Close</button><span>CASE STUDY ARCHIVE · {stopProject.id}</span><h3>Stop this project?</h3><p>Documents and activity history will be preserved in Case Study.</p><label>Reason for stopping<textarea required rows="3" value={stopReason} onChange={(e)=>setStopReason(e.target.value)} placeholder="Required reason"/></label><label>Optional note<textarea rows="2" value={stopNote} onChange={(e)=>setStopNote(e.target.value)} placeholder="Additional context"/></label><button className="execution-complete">Stop & send to Case Study</button></form></div>}
    {reportReview && <div className="execution-report-overlay execution-process-report-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget && !reportSaving) setReportReview(null); }}><section className="execution-process-report-dialog" role="dialog" aria-modal="true" aria-label="Execution process report"><header className="execution-process-report-header"><div><span>PROJECT REPORT · {reportReview.projectId}</span><h3>{reportReview.saved ? 'Saved Enquiry Report' : 'Review Enquiry Report'}</h3><p>Review the project timeline and commercial records before saving.</p></div><button type="button" aria-label="Close report" onClick={() => setReportReview(null)}><X size={18}/></button></header><div className="execution-process-report-scroll"><CompanyLetterhead reportTitle={reportReview.data.title} subject={reportReview.data.subtitle} metaItems={[{ label: 'Master ID', value: reportReview.projectId }, { label: 'Report Date', value: reportReview.data.reportDate }]}><div className="execution-process-report-body">
      <section><div className="execution-process-report-section-head"><h4>Enquiry & Asset Summary</h4>{reportEditing && <button type="button" onClick={() => setReportReview((current) => ({ ...current, data: { ...current.data, summaryRows: [...current.data.summaryRows, makeReportRow('Label', 'Value')] } }))}>+ Add summary row</button>}</div>{reportEditing && <div className="execution-report-title-edit"><label>Report title<input value={reportReview.data.title} onChange={(event) => setReportReview((current) => ({ ...current, data: { ...current.data, title: event.target.value } }))}/></label><label>Subtitle<input value={reportReview.data.subtitle} onChange={(event) => setReportReview((current) => ({ ...current, data: { ...current.data, subtitle: event.target.value } }))}/></label><label>Report date<input value={reportReview.data.reportDate} onChange={(event) => setReportReview((current) => ({ ...current, data: { ...current.data, reportDate: event.target.value } }))}/></label></div>}<table><tbody>{reportReview.data.summaryRows.map((row, index) => <tr key={`summary-${index}`}><th>{reportEditing ? <input aria-label="Summary label" value={row.label} onChange={(event) => setReportReview((current) => ({ ...current, data: { ...current.data, summaryRows: current.data.summaryRows.map((item, i) => i === index ? { ...item, label: event.target.value } : item) } }))}/> : row.label}</th><td>{reportEditing ? <textarea aria-label="Summary value" rows="2" value={row.value} onChange={(event) => setReportReview((current) => ({ ...current, data: { ...current.data, summaryRows: current.data.summaryRows.map((item, i) => i === index ? { ...item, value: event.target.value } : item) } }))}/> : row.value}{reportEditing && <button type="button" className="execution-report-remove" aria-label="Remove summary row" onClick={() => setReportReview((current) => ({ ...current, data: { ...current.data, summaryRows: current.data.summaryRows.filter((_, i) => i !== index) } }))}>×</button>}</td></tr>)}</tbody></table></section>
      <section><div className="execution-process-report-section-head"><h4>Stage-by-Stage Process</h4>{reportEditing && <button type="button" onClick={() => setReportReview((current) => ({ ...current, data: { ...current.data, stageRows: [...current.data.stageRows, { stage: '', status: '', details: '', dates: '' }] } }))}>+ Add stage row</button>}</div><div className="execution-report-table-scroll"><table><thead><tr><th>Stage</th><th>Status</th><th>Key Details / Milestones</th><th>Dates / Notes</th>{reportEditing && <th/>}</tr></thead><tbody>{reportReview.data.stageRows.map((row, index) => <tr key={`stage-${index}`}>{['stage','status','details','dates'].map((field) => <td key={field}>{reportEditing ? <textarea aria-label={field} rows={field === 'details' || field === 'dates' ? 4 : 2} value={row[field] || ''} onChange={(event) => setReportReview((current) => ({ ...current, data: { ...current.data, stageRows: current.data.stageRows.map((item, i) => i === index ? { ...item, [field]: event.target.value } : item) } }))}/> : <span>{row[field]}</span>}</td>)}{reportEditing && <td><button type="button" className="execution-report-remove" aria-label="Remove stage row" onClick={() => setReportReview((current) => ({ ...current, data: { ...current.data, stageRows: current.data.stageRows.filter((_, i) => i !== index) } }))}>×</button></td>}</tr>)}</tbody></table></div></section>
      <section><div className="execution-process-report-section-head"><h4>Commercial & Payment Summary</h4>{reportEditing && <button type="button" onClick={() => setReportReview((current) => ({ ...current, data: { ...current.data, paymentRows: [...current.data.paymentRows, { party: '', total: '', paid: '', balance: '', status: '' }] } }))}>+ Add payment row</button>}</div><div className="execution-report-table-scroll"><table><thead><tr><th>Party / Scope</th><th>Total Value</th><th>Paid / Received</th><th>Balance Remaining</th><th>Status / Mode / Ref</th>{reportEditing && <th/>}</tr></thead><tbody>{reportReview.data.paymentRows.map((row, index) => <tr key={`payment-${index}`}>{['party','total','paid','balance','status'].map((field) => <td key={field}>{reportEditing ? <textarea aria-label={field} rows="2" value={row[field] || ''} onChange={(event) => setReportReview((current) => ({ ...current, data: { ...current.data, paymentRows: current.data.paymentRows.map((item, i) => i === index ? { ...item, [field]: event.target.value } : item) } }))}/> : <span>{row[field]}</span>}</td>)}{reportEditing && <td><button type="button" className="execution-report-remove" aria-label="Remove payment row" onClick={() => setReportReview((current) => ({ ...current, data: { ...current.data, paymentRows: current.data.paymentRows.filter((_, i) => i !== index) } }))}>×</button></td>}</tr>)}</tbody></table></div></section>
      <section><h4>Notes / Next Steps</h4>{reportEditing ? <textarea className="execution-report-notes-edit" rows="4" value={reportReview.data.notes || ''} onChange={(event) => setReportReview((current) => ({ ...current, data: { ...current.data, notes: event.target.value } }))}/> : <p className="execution-report-notes">{reportReview.data.notes || 'No additional notes.'}</p>}</section>
      </div></CompanyLetterhead></div><footer className="execution-process-report-footer">{reportReview.saved && isAdmin && !reportEditing && <button type="button" onClick={() => setReportEditing(true)}>Edit</button>}{reportEditing && isAdmin && <button type="button" className="primary" disabled={reportSaving} onClick={saveExecutionReport}>{reportSaving ? 'Saving…' : reportReview.saved ? 'Save' : 'Save to Drawer'}</button>}<button type="button" onClick={() => setReportReview(null)}>{reportReview.saved ? 'Close' : 'Discard'}</button></footer></section></div>}
  </section>;
}
