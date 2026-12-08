
import React from 'react';

import CalendarPage from '../CalendarPage.jsx';
import NotificationsPage from '../NotificationsPage.jsx';
import CaseStudyPage from '../CaseStudyPage.jsx';
import VendorsPage from '../vendors/VendorsPage.jsx';
import ExecutionDetails from '../dashboard/ExecutionDetails.jsx';

export default function DashboardPageRenderer({
  activeDashboardSection,
  calendarEvents,
  setCalendarEvents,
  isAdmin,
  rows,
  catalog,
  setActiveDashboardSection,
  marineWorkflowProjects = [],
  setMarineWorkflowProjects,
  deleteMarineProject,
  notify,
  requestConfirmation,
  openEnquiryDocuments,
}) {
  if (activeDashboardSection === 'calendar') {
    return (
      <CalendarPage
        events={calendarEvents}
        setEvents={setCalendarEvents}
        isAdmin={isAdmin}
        notify={notify}
      />
    );
  }

  if (activeDashboardSection === 'notifications') {
    const handleOpenService = (area) => {
      const service = Object.keys(catalog).find((key) =>
        area.toLowerCase().includes(key.toLowerCase())
      );

      setActiveDashboardSection(service || 'home');
    };

    return (
      <NotificationsPage
        rows={rows}
        events={calendarEvents}
        onOpenService={handleOpenService}
        onOpenCalendar={() => setActiveDashboardSection('calendar')}
      />
    );
  }

  if (activeDashboardSection === 'execution-details') {
    return (
        <ExecutionDetails marineWorkflowProjects={marineWorkflowProjects} isAdmin={isAdmin} onProjectsChange={setMarineWorkflowProjects} onDeleteProject={deleteMarineProject} notify={notify} requestConfirmation={requestConfirmation} openEnquiryDocuments={openEnquiryDocuments} />
    );
  }

  if (activeDashboardSection === 'case-study') {
    return (
      <CaseStudyPage
        projects={marineWorkflowProjects}
        isAdmin={isAdmin}
        onProjectsChange={setMarineWorkflowProjects}
        onDeleteProject={deleteMarineProject}
        notify={notify}
        requestConfirmation={requestConfirmation}
      />
    );
  }
  if (activeDashboardSection === 'vendors') {
  return <VendorsPage isAdmin={isAdmin} />;
}

  return null;
}
