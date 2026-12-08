
import React from 'react';
import ServiceCatalogue from '../settings/ServiceCatalogue.jsx';
import LetterheadSettings from '../settings/LetterheadSettings.jsx';

export default function AdminPageRenderer({
  activeDashboardSection,
  catalog,
  isAdmin,
  serviceTabs,
  serviceIcon,
  newService,
  setNewService,
  saveCatalog,
  notify,
}) {
  if (activeDashboardSection !== 'settings') return null;

  return <>
    <ServiceCatalogue
      catalog={catalog}
      isAdmin={isAdmin}
      serviceTabs={serviceTabs}
      serviceIcon={serviceIcon}
      newService={newService}
      setNewService={setNewService}
      saveCatalog={saveCatalog}
      notify={notify}
    />
    <LetterheadSettings isAdmin={isAdmin} notify={notify}/>
  </>;
}
