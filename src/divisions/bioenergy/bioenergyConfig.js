import { Leaf } from 'lucide-react';
import { MARINE_PHASES } from '../../marineWorkflowUtils.js';
import { listBioenergyVendors, verifyBioenergyVendor } from './bioenergyVendors.js';

export const BIOENERGY_CATALOG = {
  Services: [
    'Bioenergy Technology Consultation',
    'Engineering Feasibility & Assessment Study',
    'Bioenergy Conversion & Co-firing',
    'Agricultural Biomass Backward Integration',
  ],
  Products: [
    'Biomass Pellets',
    'Biomass Briquettes',
    'Biomass Fuel Supply (Briquettes & Pellets)',
    'Biomass Supply for CBG Plants',
  ],
  'Spare Parts': [
    'Fuel Feeding Spare Parts',
    'Fuel Handling Spare Parts',
    'Boiler Conversion Spare Parts',
  ],
};

export const BIOENERGY_CONFIG = {
  id: 'bioenergy',
  name: 'Bioenergy',
  areaName: 'Bioenergy',
  entityLabel: 'Client / plant',
  searchPlaceholder: 'Search Master ID, client, plant, or item...',
  heading: 'Bioenergy Enquiries',
  subtitle: 'Track intake, proposal, client confirmation, vendor management, then convert to execution',
  icon: Leaf,
  stages: MARINE_PHASES,
  catalog: BIOENERGY_CATALOG,
  listVendors: listBioenergyVendors,
  verifyVendor: verifyBioenergyVendor,
};

export default BIOENERGY_CONFIG;
