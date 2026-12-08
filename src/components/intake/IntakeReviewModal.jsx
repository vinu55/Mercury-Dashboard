
import { useEffect, useRef, useState } from "react";
import { FileText, Download, Sparkles, Check, X, Eye, Upload } from "lucide-react";
import AnalysisReportModal from './AnalysisReportModal.jsx';
import { reportSummary } from '../../utils/analysisReport.js';
import { downloadAnalysisReportDocx, openAnalysisReportPdf } from '../../utils/analysisReportDownload.js';
import { reportHtml } from '../../utils/analysisReport.js';

export default function IntakeReviewModal({
  intakeReviewOpen,
  intakeReview,
  isAdmin,
  closeIntakeReview,
  saveIntakeEnquiry,
  localIntakeFileUrl,
  updateIntakeReview,
  areas,
  serviceTabs,
  intakeSaving,
  vendors = [],
}) {
  const [reportOpen, setReportOpen] = useState(false);
  const signatureFileRef = useRef(null);
  const setReport = (analysisReport) => updateIntakeReview('analysisReport', analysisReport);
  const uploadSignature = (file) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) { window.alert('Choose a PNG, JPG, or WEBP signature image.'); return; }
    const reader = new FileReader();
    reader.onload = () => setReport({ ...intakeReview.analysisReport, signOff: { ...intakeReview.analysisReport.signOff, signatureDataUrl: reader.result } });
    reader.readAsDataURL(file);
  };
  useEffect(() => {
    if (!intakeReviewOpen) return undefined;
    const closeOnEscape = (event) => { if (event.key === "Escape") closeIntakeReview(); };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [intakeReviewOpen, closeIntakeReview]);

  if (!intakeReviewOpen || !intakeReview || !isAdmin) {
    return null;
  }

  return (
    <div
      className="intake-review-overlay"
      onClick={closeIntakeReview}
    >
      <form
        className="intake-review-modal"
        onSubmit={saveIntakeEnquiry}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="intake-review-heading">
          <div>
            <span className="intake-review-kicker">
              AI INTAKE REVIEW · {intakeReview.masterId}
            </span>
            <h2>Review Enquiry Details</h2>
            <p>
              AI has read the queued inputs. Review the extracted fields,
              edit if needed, then create the enquiry.
            </p>
          </div>

          <button
            type="button"
            className="intake-review-close"
            aria-label="Close review"
            onClick={closeIntakeReview}
          >
            <X size={18} />
          </button>
        </div>

        <div className="intake-review-source">
          <FileText size={15} />
          <span>
            {intakeReview.localFiles.filter((file) => !file.isReport).length}{" "}
            source inputs and the AI report will be attached
          </span>
        </div>

        <div className="intake-local-location">
          <b>Stored locally</b>
          <code>{intakeReview.localDirectoryPath}</code>
        </div>

        <div className="intake-local-files">
          {intakeReview.localFiles.map((file) => (
            <a
              key={file.path}
              href={localIntakeFileUrl(file.path)}
              download
            >
              <FileText size={13} />
              <span>{file.name}</span>
              <Download size={13} />
            </a>
          ))}
        </div>

        <div className="intake-review-grid">
          <label>
            Client / Company
            <input
              required
              value={intakeReview.client}
              onChange={(event) =>
                updateIntakeReview("client", event.target.value)
              }
              placeholder="Client or company name"
            />
          </label>

          <label>
            Vessel / Site
            <input
              value={intakeReview.vessel}
              onChange={(event) =>
                updateIntakeReview("vessel", event.target.value)
              }
              placeholder="Vessel or site name"
            />
          </label>

          <label>
            Division
            <select
              value={intakeReview.division}
              onChange={(event) =>
                updateIntakeReview("division", event.target.value)
              }
            >
              {areas.map((area) => (
                <option key={area.name} value={area.name}>
                  {area.name}
                </option>
              ))}
            </select>
          </label>

          {intakeReview.division === 'Other' && <label>
            Specify division
            <input value={intakeReview.otherDivision || ''} onChange={(event) => updateIntakeReview('otherDivision', event.target.value)} placeholder="Enter another division" />
          </label>}

          <label>
            Job Type
            <select
              value={intakeReview.jobType}
              onChange={(event) =>
                updateIntakeReview("jobType", event.target.value)
              }
            >
              {serviceTabs.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>

          <label className="wide">
            Item / Service
            <input
              required
              value={intakeReview.itemService}
              onChange={(event) =>
                updateIntakeReview("itemService", event.target.value)
              }
              placeholder="Equipment, part, or service"
            />
          </label>

          <label>
            Urgency
            <select
              value={intakeReview.urgency}
              onChange={(event) =>
                updateIntakeReview("urgency", event.target.value)
              }
            >
              {["Normal", "High", "Urgent"].map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>

          <label>
            Client Reference
            <input
              value={intakeReview.clientReference}
              onChange={(event) =>
                updateIntakeReview("clientReference", event.target.value)
              }
              placeholder="Client PO or enquiry reference"
            />
          </label>

          <label>
            Contact Person
            <input
              value={intakeReview.contact}
              onChange={(event) =>
                updateIntakeReview("contact", event.target.value)
              }
              placeholder="Contact name"
            />
          </label>

          <label>
            Email
            <input
              type="email"
              value={intakeReview.email}
              onChange={(event) =>
                updateIntakeReview("email", event.target.value)
              }
              placeholder="name@company.com"
            />
          </label>

          <label>
            Phone
            <input
              value={intakeReview.phone}
              onChange={(event) =>
                updateIntakeReview("phone", event.target.value)
              }
              placeholder="Phone number"
            />
          </label>

          <label className="wide">
            Technical Specs / Notes
            <textarea
              rows="3"
              value={intakeReview.specs}
              onChange={(event) =>
                updateIntakeReview("specs", event.target.value)
              }
              placeholder="Enter model, part, quantity, drawing, or other details"
            />
          </label>

          <label className="wide">
            Enquiry Summary
            <textarea
              rows="4"
              value={intakeReview.summary}
              onChange={(event) =>
                updateIntakeReview("summary", event.target.value)
              }
              placeholder="Describe what the client is requesting"
            />
          </label>
        </div>

        <section className="intake-vendor-section">
  <div className="intake-vendor-heading">
    <Sparkles size={15} />
    <b>AI Vendor Recommendations</b>
  </div>

  <p className="intake-vendor-description">
    AI recommendations are prioritized at the top. Review the profile and select at most one vendor for this enquiry.
  </p>

  <div className="intake-vendor-list">
    {[...vendors]
      .filter((vendor) => vendor.status === "Active")
      .sort((a, b) => {
        const recommendations = intakeReview.vendorRecommendations || [];
        const rank = (vendor) => recommendations.findIndex((item) => String(item.vendorId) === String(vendor.id));
        const aRank = rank(a);
        const bRank = rank(b);
        return (aRank < 0 ? Number.MAX_SAFE_INTEGER : aRank) - (bRank < 0 ? Number.MAX_SAFE_INTEGER : bRank);
      })
      .map((vendor) => {
        const recommendation = intakeReview.vendorRecommendations?.find(
          (item) => String(item.vendorId) === String(vendor.id)
        );

        const selected = (intakeReview.selectedVendorIds || []).includes(
          vendor.id
        );

        return (
          <label key={vendor.id} className="intake-vendor-option">
            <input
              type="checkbox"
              checked={selected}
              onChange={(event) => {
                updateIntakeReview(
                  "selectedVendorIds",
                  event.target.checked
                    ? [vendor.id]
                    : []
                );
                if (event.target.checked) {
                  updateIntakeReview("manualVendorName", "");
                  updateIntakeReview("manualVendorContact", "");
                  updateIntakeReview("manualVendorPhone", "");
                }
              }}
            />

            <span className="intake-vendor-details">
              <strong>{vendor.name}</strong>
              <small>
                {vendor.capabilities?.join(", ") || "Capabilities not specified"}
              </small>

              {recommendation && (
                <small className="intake-vendor-reason">
                  AI: {recommendation.reason} · {recommendation.confidence}
                </small>
              )}
            </span>

            {recommendation && (
              <span className="intake-vendor-ai-tag">AI Recommended · Priority</span>
            )}
          </label>
        );
      })}
  </div>

  <div className="intake-manual-vendor">
    <label htmlFor="manual-vendor-name">Add another vendor manually</label>
    <input
      id="manual-vendor-name"
      type="text"
      value={intakeReview.manualVendorName || ""}
      onChange={(event) =>
        (updateIntakeReview("manualVendorName", event.target.value), event.target.value.trim() && updateIntakeReview("selectedVendorIds", []))
      }
      placeholder="Enter vendor or company name"
    />

    <input
      type="text"
      value={intakeReview.manualVendorContact || ""}
      onChange={(event) =>
        updateIntakeReview("manualVendorContact", event.target.value)
      }
      placeholder="Contact person (optional)"
    />

    <input
      type="text"
      value={intakeReview.manualVendorPhone || ""}
      onChange={(event) =>
        updateIntakeReview("manualVendorPhone", event.target.value)
      }
      placeholder="Phone number (optional)"
    />
  </div>
</section>

        <section className="intake-analysis-file">
          <div className="intake-analysis-file-icon"><Sparkles size={17} /></div>
          <div className="intake-analysis-file-copy"><b>AI Analysis Report</b><span>AI_Analysis_Report_{intakeReview.masterId}.docx</span><small>{reportSummary(intakeReview.analysisReport)}</small></div>
          <div className="intake-analysis-file-actions"><button type="button" onClick={() => setReportOpen(true)}><Eye size={14}/> View</button><button type="button" onClick={() => downloadAnalysisReportDocx(intakeReview.analysisReport)}><Download size={14}/> Download .docx</button><button type="button" onClick={() => openAnalysisReportPdf(intakeReview.analysisReport, reportHtml(intakeReview.analysisReport))}><Download size={14}/> Download .pdf</button></div>
        </section>
        <div className="intake-report-signing">
          <input ref={signatureFileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(event) => { uploadSignature(event.target.files?.[0]); event.target.value = ''; }}/>
          <button type="button" className="intake-signature-upload" onClick={() => signatureFileRef.current?.click()}><Upload size={14}/>{intakeReview.analysisReport?.signOff?.signatureDataUrl ? 'Replace signature' : 'Upload signature'}</button>
          {intakeReview.analysisReport?.signOff?.signatureDataUrl && <><img src={intakeReview.analysisReport.signOff.signatureDataUrl} alt="Signature preview"/><button type="button" className="intake-signature-clear" onClick={() => setReport({ ...intakeReview.analysisReport, signOff: { ...intakeReview.analysisReport.signOff, signatureDataUrl: null } })}>Clear</button></>}
          <label><input type="checkbox" checked={Boolean(intakeReview.analysisReport?.signOff?.stampEnabled)} onChange={(event) => setReport({ ...intakeReview.analysisReport, signOff: { ...intakeReview.analysisReport.signOff, stampEnabled: event.target.checked } })}/> Add office stamp</label>
          <span>Optional company signature and stamp for the report.</span>
        </div>

        <div className="intake-review-actions">
          <button
            className="button button-secondary"
            type="button"
            onClick={closeIntakeReview}
            disabled={intakeSaving}
          >
            Cancel
          </button>

          <button
            className="button button-primary"
            type="submit"
            disabled={intakeSaving}
          >
            {intakeSaving ? (
              <>
                <span className="spinner small" />
                Saving enquiry…
              </>
            ) : (
              <>
                <Check size={15} />
                Create Enquiry
              </>
            )}
          </button>
        </div>
      </form>
      {reportOpen && <AnalysisReportModal report={intakeReview.analysisReport} isAdmin={isAdmin} onClose={() => setReportOpen(false)} onChange={(analysisReport) => updateIntakeReview('analysisReport', analysisReport)} />}
    </div>
  );
}
