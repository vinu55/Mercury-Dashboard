
import { useEffect } from "react";
import { X, FileText, Eye, Pencil } from "lucide-react";
import { useState } from 'react';
import AnalysisReportModal from '../intake/AnalysisReportModal.jsx';

export default function EditEnquiryModal({
  editingRow,
  isAdmin,
  savingEdit,
  setEditingRow,
  saveEdit,
  editForm,
  setEditForm,
  areas,
  jobTypes,
  saveAnalysisReport,
}) {
  const [reportOpen, setReportOpen] = useState(false);
  useEffect(() => {
    if (!editingRow || savingEdit) return undefined;
    const closeOnEscape = (event) => { if (event.key === "Escape") setEditingRow(null); };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [editingRow, savingEdit, setEditingRow]);

  if (!editingRow || !isAdmin) return null;

  return (
    <div
      className="edit-modal-overlay"
      onClick={() => !savingEdit && setEditingRow(null)}
    >
      <form
        className="edit-modal"
        onSubmit={saveEdit}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="edit-modal-header">
          <div>
            <h2>Edit Enquiry</h2>
            <p>Update enquiry details and save your changes.</p>
          </div>

          <button
            type="button"
            className="edit-close"
            onClick={() => setEditingRow(null)}
            disabled={savingEdit}
          >
            <X size={19} />
          </button>
        </div>

        <div className="edit-form-grid">
          <label>
            Client / Vessel
            <input
              value={editForm.client}
              onChange={(event) =>
                setEditForm({ ...editForm, client: event.target.value })
              }
              placeholder="Enter client or vessel"
              required
            />
          </label>

          <label>
            Service Area
            <select
              value={editForm.area}
              onChange={(event) =>
                setEditForm({ ...editForm, area: event.target.value })
              }
            >
              {areas.map((area) => (
                <option key={area.name} value={area.name}>
                  {area.name}
                </option>
              ))}
            </select>
          </label>

          <label>
            Job Type
            <select
              value={editForm.job}
              onChange={(event) =>
                setEditForm({ ...editForm, job: event.target.value })
              }
              required
            >
              {!jobTypes.includes(editForm.job) && editForm.job && (
                <option value={editForm.job}>{editForm.job}</option>
              )}

              {jobTypes.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>

          <label>
            Urgency
            <select
              value={editForm.urgency}
              onChange={(event) =>
                setEditForm({ ...editForm, urgency: event.target.value })
              }
            >
              {["Low", "Normal", "High", "Critical"].map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>

          <label className="edit-full-width">
            Summary
            <textarea
              value={editForm.summary}
              onChange={(event) =>
                setEditForm({ ...editForm, summary: event.target.value })
              }
              rows={5}
              placeholder="Enter enquiry summary"
            />
          </label>

          <label className="edit-full-width">
            Status
            <select
              value={editForm.status}
              onChange={(event) =>
                setEditForm({ ...editForm, status: event.target.value })
              }
            >
              {[
                "New",
                "Quoted",
                "In progress",
                "Closed",
                "Processing Failed",
              ].map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
        </div>

        {(editingRow.analysisReport || editingRow.legacyAnalysisReport) && <section className="saved-analysis-report"><div><FileText size={17}/><div><b>AI Analysis Report</b><span>AI_Analysis_Report_{editingRow.id}.docx</span></div></div><button type="button" onClick={() => setReportOpen(true)}><Eye size={14}/> View / Edit</button></section>}

        <div className="edit-modal-actions">
          <button
            type="button"
            className="button button-secondary"
            onClick={() => setEditingRow(null)}
            disabled={savingEdit}
          >
            Cancel
          </button>

          <button
            type="submit"
            className="button button-primary"
            disabled={savingEdit}
          >
            {savingEdit ? "Saving…" : "Save Changes"}
          </button>
        </div>
      </form>
      {reportOpen && editingRow.analysisReport && <AnalysisReportModal report={editingRow.analysisReport} isAdmin={isAdmin} onClose={() => setReportOpen(false)} onChange={(analysisReport) => setEditingRow({ ...editingRow, analysisReport })} onSave={saveAnalysisReport} />}
      {reportOpen && editingRow.legacyAnalysisReport && !editingRow.analysisReport && <AnalysisReportModal report={{ masterId: editingRow.id, legacyMarkdown: editingRow.legacyAnalysisReport }} isAdmin={isAdmin} onClose={() => setReportOpen(false)} onChange={() => {}} />}
    </div>
  );
}
