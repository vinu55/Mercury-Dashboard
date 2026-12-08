import React from 'react';
import CompanyLetterhead from './CompanyLetterhead.jsx';

export default function ExecutionProcessReport({ data, masterId, editable = false, onChange }) {
  if (!data) return null;
  const patch = (key, value) => onChange?.({ ...data, [key]: value });
  const editCell = (value, update, multiline = false) => editable
    ? multiline
      ? <textarea value={value ?? ''} onChange={(event) => update(event.target.value)}/>
      : <input value={value ?? ''} onChange={(event) => update(event.target.value)}/>
    : <span className="execution-report-preserve-lines">{value || '—'}</span>;
  const sections = data.sectionTitles || {};
  const sectionTitle = (key, fallback) => editable
    ? <input className="execution-report-section-title" value={sections[key] || fallback} onChange={(event) => patch('sectionTitles', { ...sections, [key]: event.target.value })}/>
    : <h4>{sections[key] || fallback}</h4>;
  const updateRow = (key, index, field, value) => patch(key, data[key].map((row, i) => i === index ? { ...row, [field]: value } : row));
  const removeRow = (key, index) => patch(key, data[key].filter((_, i) => i !== index));
  const addButton = (label, key, row) => editable && <button type="button" className="execution-report-add-row" onClick={() => patch(key, [...(data[key] || []), row])}>+ {label}</button>;
  return <CompanyLetterhead reportTitle={data.title || 'Enquiry Process Report'} subject={data.subtitle} metaItems={[{ label: 'Master ID', value: masterId || '' }, { label: 'Report Date', value: data.reportDate || '' }]}>
    <div className="execution-process-report-body">
      {editable && <div className="execution-report-title-edit"><label>Report title<input value={data.title || ''} onChange={(event) => patch('title', event.target.value)}/></label><label>Subtitle<input value={data.subtitle || ''} onChange={(event) => patch('subtitle', event.target.value)}/></label><label>Report date<input value={data.reportDate || ''} onChange={(event) => patch('reportDate', event.target.value)}/></label></div>}
      <section><div className="execution-process-report-section-head">{sectionTitle('summary', 'Enquiry & Asset Summary')}{addButton('Add summary row', 'summaryRows', { label: '', value: '' })}</div><table><tbody>{(data.summaryRows || []).map((row, index) => <tr key={`summary-${index}`}><th>{editCell(row.label, (value) => updateRow('summaryRows', index, 'label', value))}</th><td>{editCell(row.value, (value) => updateRow('summaryRows', index, 'value', value), true)}{editable && <button type="button" className="execution-report-remove" aria-label="Remove summary row" onClick={() => removeRow('summaryRows', index)}>×</button>}</td></tr>)}</tbody></table></section>
      <section><div className="execution-process-report-section-head">{sectionTitle('stages', 'Stage-by-Stage Process')}{addButton('Add stage row', 'stageRows', { stage: '', status: '', details: '', dates: '' })}</div><div className="execution-report-table-scroll"><table><thead><tr><th>Stage</th><th>Status</th><th>Key Details / Milestones</th><th>Dates / Notes</th>{editable && <th/>}</tr></thead><tbody>{(data.stageRows || []).map((row, index) => <tr key={`stage-${index}`}>{['stage','status','details','dates'].map((field) => <td key={field}>{editCell(row[field], (value) => updateRow('stageRows', index, field, value), true)}</td>)}{editable && <td><button type="button" className="execution-report-remove" aria-label="Remove stage row" onClick={() => removeRow('stageRows', index)}>×</button></td>}</tr>)}</tbody></table></div></section>
      <section><div className="execution-process-report-section-head">{sectionTitle('payments', 'Commercial & Payment Summary')}{addButton('Add payment row', 'paymentRows', { party: '', total: '', paid: '', balance: '', status: '' })}</div><div className="execution-report-table-scroll"><table><thead><tr><th>Party / Scope</th><th>Total Value</th><th>Paid / Received</th><th>Balance Remaining</th><th>Status / Mode / Ref</th>{editable && <th/>}</tr></thead><tbody>{(data.paymentRows || []).map((row, index) => <tr key={`payment-${index}`}>{['party','total','paid','balance','status'].map((field) => <td key={field}>{editCell(row[field], (value) => updateRow('paymentRows', index, field, value), true)}</td>)}{editable && <td><button type="button" className="execution-report-remove" aria-label="Remove payment row" onClick={() => removeRow('paymentRows', index)}>×</button></td>}</tr>)}</tbody></table></div></section>
      <section><div className="execution-process-report-section-head">{sectionTitle('notes', 'Notes / Next Steps')}{editable && <button type="button" className="execution-report-add-row" onClick={() => patch('notes', `${data.notes || ''}\n`)}>+ Add note</button>}</div>{editable ? <textarea className="execution-report-notes-edit" rows="4" value={data.notes || ''} onChange={(event) => patch('notes', event.target.value)}/> : <p className="execution-report-notes execution-report-preserve-lines">{data.notes || 'No additional notes.'}</p>}</section>
    </div>
  </CompanyLetterhead>;
}
