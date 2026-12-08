import React from 'react';

import MarinePage from '../../divisions/marine/MarinePage.jsx';
import LandPage from '../../divisions/land/LandPage.jsx';
import BioenergyPage from '../../divisions/bioenergy/BioenergyPage.jsx';
import SolarEnergyPage from '../../divisions/solar/SolarEnergyPage.jsx';

export default function ServicePageRenderer({
  activeService,
  catalog,
  activeTab,
  setActiveTab,
  isAdmin,
  rows,
  openEdit,
  deleteEnquiry,
  deleteMarineProject,
  notify,
  requestConfirmation,
  fileRef,
  marineWorkflowProjects,
  setMarineWorkflowProjects,
  setActiveDashboardSection,
  homeEnquiryTarget,
}) {
  const pages = {
    Marine: MarinePage,
    Land: LandPage,
    Bioenergy: BioenergyPage,
    'Solar Energy': SolarEnergyPage,
  };

  const Page = pages[activeService];

  if (!Page) return null;

  const handleUpload = () => {
    if (!fileRef.current) return;

    fileRef.current.dataset.serviceArea =
      activeService === 'Marine'
        ? 'Marine Boiler Solutions'
        : activeService;

    fileRef.current.click();
  };

  return (
    <Page
      catalog={catalog}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      isAdmin={isAdmin}
      rows={rows}
      onEdit={openEdit}
      onDelete={deleteEnquiry}
      onDeleteProject={deleteMarineProject}
      onUpload={handleUpload}
      projects={marineWorkflowProjects}
      onProjectsChange={setMarineWorkflowProjects}
      onOpenCaseStudy={() => setActiveDashboardSection('case-study')}
      homeEnquiryTarget={homeEnquiryTarget}
      notify={notify}
      requestConfirmation={requestConfirmation}
    />
  );
}
