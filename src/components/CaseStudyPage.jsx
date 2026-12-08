import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDownToLine, ArrowUpRight, Download, Eye, FileText, Pencil, Search, Sparkles, Trash2, X } from 'lucide-react';
import { getMarineFilePayload, MARINE_PHASES } from '../marineWorkflowUtils.js';
import { localIntakeFileUrl } from '../utils/enquiryHelpers.js';
import { markdownToPlainText, renderReportHtml } from '../reportFormatting.js';
import ExecutionProcessReport from './reports/ExecutionProcessReport.jsx';
import { getEnquirySourceUrl } from '../services/enquiryService.js';

const stamp = () => new Date().toISOString();
const dateLabel = (value) => value ? new Date(value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
const canPreviewInline = (doc) => /^image\//i.test(doc.type || '') || /^text\//i.test(doc.type || '') || doc.type === 'application/pdf' || /\.(csv|txt|md)$/i.test(doc.name || '');
const isClientSource = (source) => source === 'Client' || source === 'Client Mid-Process';
const download = async (doc, format = 'txt') => {
  if (doc.externalUrl) {
    const blob = new Blob([`${doc.name || 'Source link'}\n${doc.externalUrl}\n`], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = `${doc.name || 'source-link'}.txt`; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); return;
  }
  if (doc.storageKey) {
    if (doc.dbDocumentId) {
      const sourceUrl = await getEnquirySourceUrl({ storagePath: doc.storageKey });
      const response = await fetch(sourceUrl);
      if (!response.ok) throw new Error('The saved project document could not be downloaded.');
      const original = await response.blob(); const originalUrl = URL.createObjectURL(original); const link = document.createElement('a');
      link.href = originalUrl; link.download = doc.name || 'project-document'; link.click(); window.setTimeout(() => URL.revokeObjectURL(originalUrl), 1000); return;
    }
    const original = await getMarineFilePayload(doc.storageKey);
    if (original) { const originalUrl = URL.createObjectURL(original); const link = document.createElement('a'); link.href = originalUrl; link.download = doc.name; link.click(); window.setTimeout(() => URL.revokeObjectURL(originalUrl), 1000); }
    return;
  }
  if (doc.localPath) {
    const response = await fetch(localIntakeFileUrl(doc.localPath));
    if (!response.ok) throw new Error('The saved intake document could not be downloaded.');
    const blob = await response.blob(); const url = URL.createObjectURL(blob); const link = document.createElement('a');
    link.href = url; link.download = doc.name || 'intake-source'; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); return;
  }
  const raw = doc.content || `${doc.kind || 'Project document'}\n${doc.reference || doc.id || ''}`;
  const content = format === 'txt' ? markdownToPlainText(raw) : raw;
  const blob = new Blob([content], { type: format === 'md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `${(doc.name || doc.kind || 'project-document').replace(/\.(md|txt)$/i, '')}.${format}`; a.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};
const printDocument = (doc, project) => {
  const popup = window.open('', '_blank', 'width=900,height=700');
  if (!popup) return;
  const metadata = doc.metadata || { masterId: project?.id || '', clientVessel: `${project?.client || ''} · ${project?.vessel || ''}`, stage: `${(doc.stage ?? 4) + 1}. ${doc.stageName || doc.kind || 'Case Study'}`, urgency: project?.urgency || '', date: dateLabel(doc.date) };
  const escape = (value) => String(value || '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const structured = doc.structuredReport;
  const simpleTable = (headers, rows) => `<table><thead><tr>${headers.map((header) => `<th>${escape(header)}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${escape(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const bodyHtml = structured ? `<h2>${escape(structured.title || 'Enquiry Process Report')}</h2><p>${escape(structured.subtitle || '')}</p><h3>Enquiry &amp; Asset Summary</h3>${simpleTable(['Field','Detail'], (structured.summaryRows || []).map((row) => [row.label, row.value]))}<h3>Stage-by-Stage Process</h3>${simpleTable(['Stage','Status','Key Details / Milestones','Dates / Notes'], (structured.stageRows || []).map((row) => [row.stage,row.status,row.details,row.dates]))}<h3>Commercial &amp; Payment Summary</h3>${simpleTable(['Party / Scope','Total Value','Paid / Received','Balance Remaining','Status / Mode / Ref'], (structured.paymentRows || []).map((row) => [row.party,row.total,row.paid,row.balance,row.status]))}<h3>Notes / Next Steps</h3><p>${escape(structured.notes || 'No additional notes.')}</p>` : renderReportHtml(doc.bodyMarkdown || doc.content || '');
  const title = String(doc.name || 'Project document').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  popup.document.write(`<html><head><title>${title}</title><style>body{font:12px/1.55 Arial,sans-serif;color:#18181b;max-width:900px;margin:30px auto;padding:0 24px}.brand{display:flex;align-items:center;gap:12px;border-bottom:1px solid #e5e7eb;padding-bottom:12px}.brand img{width:140px;height:auto;object-fit:contain}.brand span{margin-left:auto;color:#315ba7;font-weight:700}table{width:100%;border-collapse:collapse;margin:14px 0}th,td{text-align:left;padding:8px;border:1px solid #e5e7eb;font-size:11px}.report-body h3{margin:18px 0 6px;font-size:14px}.report-body p,.report-body li{font-size:11px;line-height:1.55}.report-body ul{padding-left:22px}.report-body th{background:#f6f7fb}footer{margin-top:24px;padding-top:10px;border-top:1px solid #e5e7eb;color:#71717a;font-size:10px}</style></head><body><div class="brand"><img src="/mercury-logo.png" alt="Mercury Energy Solutions"><b>MERCURY ENERGY SOLUTIONS</b><span>${escape(metadata.stage)}</span></div><table><tbody><tr><th>Master ID</th><td>${escape(metadata.masterId)}</td><th>Client / Vessel</th><td>${escape(metadata.clientVessel)}</td></tr><tr><th>Stage</th><td>${escape(metadata.stage)}</td><th>Urgency</th><td>${escape(metadata.urgency)}</td></tr><tr><th>Date</th><td colspan="3">${escape(metadata.date)}</td></tr></tbody></table><article class="report-body">${bodyHtml}</article><footer>Mercury Energy Solutions · Internal Workflow Document</footer><script>window.onload=()=>window.print()<\/script></body></html>`); popup.document.close();
};
const entry = (title, description) => ({ timestamp: stamp(), date: stamp().slice(0, 10), title, description });

export default function CaseStudyPage({ projects = [], isAdmin, onProjectsChange, onResume, onDeleteProject, notify, requestConfirmation }) {
  const [filter, setFilter] = useState('All'); const [query, setQuery] = useState(''); const [selectedId, setSelectedId] = useState(null); const [focus, setFocus] = useState(''); const [previewDoc, setPreviewDoc] = useState(null); const [previewUrl, setPreviewUrl] = useState(''); const [previewEditing, setPreviewEditing] = useState(false); const [previewDraft, setPreviewDraft] = useState(null); const [qaQuestion, setQaQuestion] = useState(''); const [qaAnswer, setQaAnswer] = useState(''); const [qaLoading, setQaLoading] = useState(false);
  const visible = useMemo(() => projects.filter((p) => p.archived && ['Completed', 'Stopped'].includes(p.archiveType)).filter((p) => filter === 'All' || p.archiveType === filter).filter((p) => `${p.id} ${p.client} ${p.vessel} ${p.service} ${p.stopReason} ${p.completionReason}`.toLowerCase().includes(query.trim().toLowerCase())), [projects, filter, query]);
  const selected = projects.find((p) => p.id === selectedId);
  useEffect(() => {
    const closeOnEscape = (event) => {
      if (event.key !== 'Escape') return;
      if (previewDoc) closeDocumentPreview();
      else if (selectedId) setSelectedId(null);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [previewDoc, previewUrl, selectedId]);
  const update = (id, fn) => onProjectsChange?.(projects.map((p) => p.id === id ? fn(p) : p));
  const askAboutEnquiry = async (event) => {
    event.preventDefault();
    if (!selected || !qaQuestion.trim() || qaLoading) return;
    setQaLoading(true); setQaAnswer('');
    try {
      const response = await fetch('/api/case-study/qa', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(25000), body: JSON.stringify({ question: qaQuestion.trim(), project: { id: selected.id, client: selected.client, vessel: selected.vessel || selected.site, service: selected.service, division: selected.division, jobType: selected.jobType, summary: selected.summary, status: selected.status, proposalStatus: selected.proposalStatus, commercialStatus: selected.commercialStatus, advanceStatus: selected.advanceStatus, advanceDetails: selected.advanceDetails, paymentStatus: selected.paymentStatus, totalAmount: selected.totalAmount, amountReceived: selected.amountReceived, vendorAmount: selected.vendorAmount, vendorAmountPaid: selected.vendorAmountPaid, vendorPaymentStatus: selected.vendorPaymentStatus, fulfillmentStatus: selected.fulfillmentStatus, analysisReport: selected.analysisReport, aiProposal: selected.aiProposal, proformaInvoice: selected.proformaInvoice, history: selected.history, documents: (selected.documents || []).map((doc) => ({ name: doc.name, kind: doc.kind, source: doc.source, stage: doc.stage, content: (doc.content || doc.textExtract || '').slice(0, 1800), report: doc.structuredReport })) } }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.answer) throw new Error(result.error || 'The enquiry assistant is unavailable.');
      setQaAnswer(result.answer);
    } catch (error) {
      const terms = qaQuestion.toLowerCase().split(/\W+/).filter((word) => word.length > 3);
      const relevant = (selected.history || []).filter((item) => terms.some((term) => `${item.title} ${item.description}`.toLowerCase().includes(term))).map((item) => `${item.title}: ${item.description || ''}`).slice(-4);
      setQaAnswer(`${error.message || 'The enquiry assistant is unavailable.'}${relevant.length ? `\n\nRelevant saved activity:\n${relevant.join('\n')}` : ''}`);
    } finally { setQaLoading(false); }
  };
  const renameDocument = (doc) => {
    if (!selected || !isAdmin) return;
    const name = window.prompt('Rename project document', doc.name || '');
    if (!name?.trim() || name.trim() === doc.name) return;
    const now = stamp();
    update(selected.id, (p) => ({ ...p, documents: (p.documents || []).map((item) => item.id === doc.id ? { ...item, name: name.trim(), updatedAt: now } : item), history: [...(p.history || []), { timestamp: now, date: now.slice(0, 10), title: 'Project document renamed', description: `${doc.name} → ${name.trim()}` }] }));
    notify?.('Document renamed');
  };
  const savePreviewDocument = () => {
    if (!selected || !previewDoc || !isAdmin || !previewDraft) return;
    const now = stamp();
    const updated = { ...previewDoc, ...previewDraft, name: String(previewDraft.name || previewDoc.name).trim(), updatedAt: now };
    update(selected.id, (project) => ({ ...project, documents: (project.documents || []).map((item) => item.id === previewDoc.id ? updated : item), history: [...(project.history || []), entry('Project document edited', `Admin updated ${updated.name}.`)] }));
    setPreviewDoc(updated); setPreviewDraft(updated); setPreviewEditing(false); notify?.('Document changes saved');
  };
  const openDocumentPreview = async (doc) => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (doc.storageKey && doc.dbDocumentId) { try { const url = await getEnquirySourceUrl({ storagePath: doc.storageKey }); const response = await fetch(url); const blob = response.ok ? await response.blob() : null; setPreviewUrl(blob ? URL.createObjectURL(blob) : ''); } catch { setPreviewUrl(''); } }
    else if (doc.storageKey) { const blob = await getMarineFilePayload(doc.storageKey); setPreviewUrl(blob ? URL.createObjectURL(blob) : ''); }
    else if (doc.localPath) { const response = await fetch(localIntakeFileUrl(doc.localPath)); const blob = response.ok ? await response.blob() : null; setPreviewUrl(blob ? URL.createObjectURL(blob) : ''); }
    else setPreviewUrl('');
    setPreviewDoc(doc); setPreviewDraft({ name: doc.name || '', content: doc.content || doc.textExtract || '', structuredReport: doc.structuredReport }); setPreviewEditing(false);
  };
  const closeDocumentPreview = () => { if (previewUrl) URL.revokeObjectURL(previewUrl); setPreviewUrl(''); setPreviewDoc(null); };
  const generate = () => {
    if (!selected || !isAdmin) return;
    const now = stamp(); const day = now.slice(0, 10); const focusText = focus.trim();
    const date = dateLabel(selected.completedAt || day);
    const metadata = { masterId: selected.id, clientVessel: `${selected.client} · ${selected.vessel}`, stage: '5. Invoicing & Closing', urgency: selected.urgency || '—', date };
    const milestones = (selected.history || []).map((h) => `- ${h.title}${h.description ? ` — ${h.description}` : ''}`).join('\n') || '- Project stages completed.';
    const docs = (selected.documents || []).map((d) => `- ${d.name} (${d.source || 'Admin'} · Stage ${(d.stage ?? 0) + 1} · ${d.kind || 'document'})`).join('\n') || '- No documents attached.';
    const bodyMarkdown = `### Project Summary\n| Field | Detail |\n|---|---|\n| Service | ${selected.service || '—'} |\n| Outcome | ${selected.completionReason || 'All five stages completed'} |\n| Focus | ${focusText || 'Delivery, handover, and lessons learned'} |\n\n### Stage Milestones\n${milestones}\n\n### Attached Documents\n${docs}\n\n### Handover & Lessons\n- Reconcile client PO, invoices, payment, and delivery evidence.\n- Record technical outcome, schedule performance, and follow-up recommendations.`;
    const content = `![Mercury Energy Solutions](/mercury-logo.png)\n# MERCURY ENERGY SOLUTIONS\n## Marine Case Study — Completion Report\n\n| Master ID | Client / Vessel | Stage | Urgency | Date |\n|---|---|---|---|---|\n| ${metadata.masterId} | ${metadata.clientVessel} | ${metadata.stage} | ${metadata.urgency} | ${metadata.date} |\n\n${bodyMarkdown}\n\n---\n_Mercury Energy Solutions · Internal Workflow Document_`;
    const doc = { id: `case-${Date.now()}`, name: `${selected.id}_Case_Study_Report.md`, kind: 'AI Case Study Report', stage: 4, stageName: 'Case Study', date: day, timestamp: now, uploadedAt: now, size: new TextEncoder().encode(content).length, type: 'text/markdown', extension: '.md', source: 'Admin', adminInstruction: focusText, metadata, bodyMarkdown, content };
    update(selected.id, (p) => ({ ...p, documents: [...(p.documents || []), doc], history: [...(p.history || []), entry('Case Study report generated', doc.name)] }));
    openDocumentPreview(doc);
  };
  const resume = () => {
    if (!selected || !isAdmin || selected.archiveType !== 'Stopped') return;
    const index = Math.min(4, Math.max(0, selected.stoppedAtStage ?? selected.stageIndex ?? 0));
    update(selected.id, (p) => ({ ...p, archived: false, archiveType: null, stageIndex: index, status: ['Awaiting admin review', 'Proposal approved', 'Client order confirmed', 'Vendor fulfilment confirmed', 'Ready for invoicing & closing'][index], resumedAt: stamp(), history: [...(p.history || []), entry(`Resumed from stopped Stage ${index + 1}`, `Project returned to active Marine workflow at ${MARINE_PHASES[index].label}.`)] }));
    setSelectedId(null); onResume?.();
  };
  const restoreToExecution = async () => {
    if (!selected || !isAdmin || selected.archiveType !== 'Completed') return;
    if (!await requestConfirmation(`Restore ${selected.id} to active Execution Details?`, { title: 'Restore to Execution?', confirmLabel: 'Restore' })) return;
    const now = stamp();
    update(selected.id, (p) => ({
      ...p,
      archived: false,
      archiveType: null,
      executionActive: true,
      stageIndex: 4,
      status: 'In execution',
      completedAt: null,
      completionReason: '',
      history: [...(p.history || []), entry('Restored to Execution Details', 'Admin reversed the completion action; the existing project record was returned to active execution.')],
      updatedAt: now,
    }));
    setSelectedId(null);
  };
  const permanentlyDelete = async () => {
    if (!selected || !isAdmin || !onDeleteProject) return;
    const removed = await onDeleteProject(selected);
    if (removed) setSelectedId(null);
  };
  return <section className="case-study-workspace">
    <header className="case-study-workspace-head"><div><span>MARINE ARCHIVE</span><h2>Case Study</h2><p>Completed and stopped projects, with their documents and full activity history.</p></div><strong>{projects.filter((p) => p.archived && ['Completed','Stopped'].includes(p.archiveType)).length} records</strong></header>
    <div className="case-study-toolbar"><label><Search size={16}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search ID, client, vessel, or service"/></label><div className="case-study-filters">{['All', 'Completed', 'Stopped'].map((item) => <button aria-pressed={filter === item} className={filter === item ? 'active' : ''} onClick={() => setFilter(item)} key={item}>{item}</button>)}</div></div>
    <div className="case-study-table-wrap"><table className="case-study-table"><thead><tr><th>MASTER ID</th><th>CLIENT / VESSEL</th><th>OUTCOME</th><th>STAGE REACHED</th><th>DOCUMENTS</th><th>DATE</th><th/></tr></thead><tbody>{visible.map((p) => <tr key={p.id} onClick={() => { setSelectedId(p.id); setFocus(''); setQaQuestion(''); setQaAnswer(''); }}><td><b className="case-study-id">{p.id}</b></td><td><b>{p.client}</b><small>{p.vessel} · {p.service}</small></td><td><span className={`case-study-outcome ${p.archiveType.toLowerCase()}`}>{p.archiveType}</span>{p.caseStudyTag && <small className="case-study-tag">{p.caseStudyTag}</small>}</td><td>{(MARINE_PHASES[p.stoppedAtStage ?? p.stageIndex] || MARINE_PHASES[4]).label}</td><td>{p.documents?.length || 0} files</td><td>{dateLabel(p.completedAt || p.stoppedAt || p.createdAt)}</td><td><ArrowUpRight size={16}/></td></tr>)}{!visible.length && <tr><td colSpan="7"><div className="case-study-empty">No matching case studies yet.</div></td></tr>}</tbody></table></div>
    {selected && <><button className="case-study-scrim" aria-label="Close case study" onClick={() => setSelectedId(null)}/><aside className="case-study-drawer" role="dialog" aria-modal="true"><header><div><span>{selected.archiveType?.toUpperCase()} MARINE PROJECT</span><h3>{selected.id}</h3><p>{selected.client} · {selected.vessel}</p></div><button onClick={() => setSelectedId(null)} aria-label="Close"><X size={18}/></button></header><div className="case-study-drawer-body">
      <section className="case-study-facts"><div><small>Service / item</small><b>{selected.service}</b></div><div><small>Category</small><b>{selected.category}</b></div><div><small>Stage reached</small><b>{MARINE_PHASES[selected.stoppedAtStage ?? selected.stageIndex]?.label || MARINE_PHASES[4].label}</b></div><div><small>Created</small><b>{dateLabel(selected.createdAt)}</b></div><div><small>{selected.archiveType === 'Stopped' ? 'Stopped on' : 'Completed on'}</small><b>{dateLabel(selected.stoppedAt || selected.completedAt)}</b></div>{selected.caseStudyTag && <div className="wide"><small>Proposal outcome</small><b>{selected.caseStudyTag}</b>{selected.dropReason && <p className="case-study-muted">Drop reason: {selected.dropReason}</p>}</div>}<div className="wide"><small>{selected.archiveType === 'Stopped' ? 'Reason for stopping' : 'Completion reason'}</small><b>{selected.archiveType === 'Stopped' ? (selected.stopReason || selected.dropReason || selected.caseStudyTag) : selected.completionReason}</b>{selected.archiveType === 'Stopped' && selected.stopNote && <p className="case-study-muted">{selected.stopNote}</p>}</div><p className="wide">{selected.summary}</p></section>
      {selected.archiveType === 'Completed' && isAdmin && <section className="case-study-ai-box"><label>Admin focus for the report<textarea rows="2" value={focus} onChange={(e) => setFocus(e.target.value)} placeholder="Optional: highlight delivery outcomes, vendor lead times, or lessons learned"/></label><button onClick={generate}><Sparkles size={15}/>Generate Detailed Completion Report (AI)</button></section>}
      <section className="case-study-ai-box case-study-qa-box"><h4><Sparkles size={15}/>Ask AI about this Enquiry</h4><p>Answers use this project’s saved details, timeline, payments, documents, and reports.</p><form onSubmit={askAboutEnquiry}><textarea rows="2" value={qaQuestion} onChange={(event) => setQaQuestion(event.target.value)} placeholder="Ask about a milestone, payment, document, or similar project…"/><button type="submit" disabled={!qaQuestion.trim() || qaLoading}><Sparkles size={14}/>{qaLoading ? 'Reviewing enquiry…' : 'Ask'}</button></form>{qaAnswer && <div className="case-study-qa-answer" role="status">{qaAnswer}</div>}</section>
      {selected.archiveType === 'Stopped' && isAdmin && <button className="case-study-resume" onClick={resume}>Resume Project (From Stopped Stage)</button>}
      {selected.archiveType === 'Completed' && isAdmin && <button className="case-study-resume" onClick={restoreToExecution}>Undo Complete · Return to Execution</button>}
      {isAdmin && onDeleteProject && <button className="case-study-delete" onClick={() => void permanentlyDelete()}><Trash2 size={14}/>Delete permanently</button>}
      <section className="case-study-drawer-section"><h4>All Documents <span>{selected.documents?.length || 0}</span></h4>{(selected.documents || []).length ? selected.documents.map((doc) => <article className="case-study-document-row" key={doc.id}><div className="case-study-document-info"><FileText size={16}/><span><b title={doc.name}>{doc.name}</b><small>{doc.kind} · {dateLabel(doc.uploadedAt || doc.date)} · {doc.source || 'Admin'}</small></span></div><div className="case-study-doc-actions"><button type="button" title="View document" aria-label={`View ${doc.name}`} onClick={() => void openDocumentPreview(doc)}><Eye size={15}/></button><button type="button" title={doc.structuredReport ? 'Print / save as PDF' : 'Download document'} aria-label={`Download ${doc.name}`} onClick={() => doc.structuredReport ? printDocument(doc, selected) : void download(doc, 'md')}><Download size={15}/></button>{isAdmin && <button type="button" title="Rename document" aria-label={`Rename ${doc.name}`} onClick={() => renameDocument(doc)}><Pencil size={15}/></button>}</div></article>) : <p className="case-study-muted">No project documents attached.</p>}</section>
      <section className="case-study-drawer-section"><h4>Complete Activity Log <span>{selected.history?.length || 0}</span></h4><div className="case-study-activity">{(selected.history || []).map((h, i) => <article key={`${h.timestamp || h.date}-${i}`}><i/><div><b>{h.title}</b><p>{h.description}</p><small>{h.timestamp ? new Date(h.timestamp).toLocaleString() : dateLabel(h.date)}</small></div></article>)}</div></section>
      </div></aside></>}
    {previewDoc && <div className="case-study-preview-scrim" onMouseDown={(event) => { if (event.target === event.currentTarget) closeDocumentPreview(); }}><section className="case-study-preview-modal" role="dialog" aria-modal="true" aria-label={`View ${previewDoc.name}`}><header><div><span>{isClientSource(previewDoc.source) ? 'CLIENT FILE' : 'PROJECT DOCUMENT'}</span><h3>{previewDoc.kind}</h3><p>{previewEditing ? (previewDraft?.name || previewDoc.name) : previewDoc.name}</p></div><div className="case-study-preview-tools">{isAdmin && !previewEditing && <button type="button" onClick={() => { setPreviewDraft({ name: previewDoc.name || '', content: previewDoc.content || previewDoc.textExtract || '', adminEditedNote: previewDoc.adminEditedNote || '', structuredReport: previewDoc.structuredReport }); setPreviewEditing(true); }} title="Edit document" aria-label="Edit document"><Pencil size={16}/></button>}<button type="button" onClick={() => previewDoc.structuredReport ? printDocument(previewDoc, selected) : void download(previewDoc, 'md')} title={previewDoc.structuredReport ? 'Print or save as PDF' : 'Download document'} aria-label="Download document"><Download size={16}/></button><button onClick={closeDocumentPreview} aria-label="Close preview"><X size={18}/></button></div></header>{previewEditing && <label className="case-study-document-edit-name">File name<input value={previewDraft?.name || ''} onChange={(event) => setPreviewDraft((current) => ({ ...current, name: event.target.value }))}/></label>}{previewDraft?.structuredReport ? <ExecutionProcessReport data={previewDraft.structuredReport} masterId={selected?.id} editable={previewEditing && isAdmin} onChange={(structuredReport) => setPreviewDraft((current) => ({ ...current, structuredReport }))}/> : previewEditing ? <div className="case-study-document-edit-body">{previewDoc.storageKey ? <><p>The original file is preserved. Add or edit the project note attached to it.</p><textarea aria-label="Document note" rows="8" value={previewDraft?.adminEditedNote || ''} onChange={(event) => setPreviewDraft((current) => ({ ...current, adminEditedNote: event.target.value }))}/></> : <textarea aria-label="Document content" rows="14" value={previewDraft?.content || ''} onChange={(event) => setPreviewDraft((current) => ({ ...current, content: event.target.value }))}/>}</div> : previewDoc.structuredReport ? <ExecutionProcessReport data={previewDoc.structuredReport} masterId={selected?.id}/> : previewDoc.externalUrl ? <div className="case-study-binary-fallback"><b>Saved source link</b><a href={previewDoc.externalUrl} target="_blank" rel="noreferrer">{previewDoc.externalUrl}</a></div> : previewUrl && canPreviewInline(previewDoc) ? <iframe className="case-study-binary-preview" src={previewUrl} title={previewDoc.name}/> : previewUrl ? <div className="case-study-binary-fallback"><FileText size={24}/><b>Preview is not available for this file format.</b><span>Download the original file to open it in a compatible app.</span></div> : <><div className="case-study-report-brand"><img src="/mercury-logo.png" alt="Mercury Energy Solutions"/><b>MERCURY ENERGY SOLUTIONS</b><span>{previewDoc.metadata?.stage || previewDoc.stageName || 'Case Study'}</span></div><table className="case-study-report-metadata"><tbody><tr><th>Master ID</th><td>{previewDoc.metadata?.masterId || selected?.id}</td><th>Client / Vessel</th><td>{previewDoc.metadata?.clientVessel || `${selected?.client || ''} · ${selected?.vessel || ''}`}</td></tr><tr><th>Stage</th><td>{previewDoc.metadata?.stage || previewDoc.stageName || 'Case Study'}</td><th>Urgency</th><td>{previewDoc.metadata?.urgency || selected?.urgency || '—'}</td></tr><tr><th>Date</th><td colSpan="3">{previewDoc.metadata?.date || dateLabel(previewDoc.date)}</td></tr></tbody></table><article className="case-study-report-markdown" dangerouslySetInnerHTML={{ __html: renderReportHtml(previewDoc.bodyMarkdown || previewDoc.content || previewDoc.textExtract || '') }}/><small className="case-study-report-footer">Mercury Energy Solutions · Internal Workflow Document</small></>}<footer>{previewEditing ? <><button type="button" onClick={() => { setPreviewEditing(false); setPreviewDraft({ name: previewDoc.name || '', content: previewDoc.content || previewDoc.textExtract || '', adminEditedNote: previewDoc.adminEditedNote || '', structuredReport: previewDoc.structuredReport }); }}>Cancel</button><button type="button" className="primary" onClick={savePreviewDocument}>Save changes</button></> : <button type="button" onClick={closeDocumentPreview}>Close</button>}</footer></section></div>}
  </section>;
}
