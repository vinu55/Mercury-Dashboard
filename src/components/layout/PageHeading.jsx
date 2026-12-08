
import { Download } from "lucide-react";

export default function PageHeading({
  activeDashboardSection,
  activeService,
  greetingName,
  exportExcel,
  isAdmin,
  intakeFileRef,
  fileRef,
  handleHomeUploads,
}) {
  const headingTitle =
    activeDashboardSection === "home"
      ? `Welcome, ${greetingName}`
      : activeDashboardSection === "settings"
      ? "Workspace settings"
      : activeDashboardSection === "calendar"
      ? "Calendar"
      : activeDashboardSection === "case-study"
      ? "Case Study"
      : activeDashboardSection === "notifications"
      ? "Notifications"
      : activeDashboardSection;

  const headingDescription =
    activeDashboardSection === "home"
      ? "Manage and review your incoming service enquiries."
      : activeDashboardSection === "settings"
      ? "Manage the services shown in your workspace."
      : activeDashboardSection === "calendar"
      ? "Plan future reviews and keep important notes in view."
      : activeDashboardSection === "case-study"
      ? "Review completed and stopped projects with their complete records."
      : activeDashboardSection === "notifications"
      ? "Review important enquiries and upcoming reminders."
      : `Explore ${activeDashboardSection} services, products and spare parts.`;

  if (activeDashboardSection === "execution-details" || activeDashboardSection === "marine") return null;

  return (
    <section
      className={`page-heading ${
        activeService ? "service-page-heading" : ""
      }`}
    >
      <div>
        <div className="eyebrow">
          <span className="live-dot" />
          MERCURY ENERGY SOLUTIONS
        </div>

        <h1>{headingTitle}</h1>
        <p>{headingDescription}</p>
      </div>

      {activeDashboardSection === "case-study" && (
        <div className="heading-actions">
          <button
            className="button button-secondary"
            onClick={exportExcel}
          >
            <Download size={16} />
            Export Excel
          </button>
        </div>
      )}

      <input
        ref={fileRef}
        type="file"
        multiple
        accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.png,.jpg,.jpeg,.webp,.txt,.md"
        hidden
        onChange={(event) => {
          handleHomeUploads(
            event.target.files,
            fileRef.current?.dataset.serviceArea || "Other"
          );

          event.target.value = "";

          if (fileRef.current) {
            delete fileRef.current.dataset.serviceArea;
          }
        }}
      />
    </section>
  );
}
