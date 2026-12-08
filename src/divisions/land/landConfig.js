import { Factory } from 'lucide-react';
import { MARINE_PHASES } from '../../marineWorkflowUtils.js';
import { listLandVendors, verifyLandVendor } from './landVendors.js';

export const LAND_CATALOG = {
  Services: [
    'Design and Engineering',
    'Fuel Conversion, Retrofits and Firing System Upgrades',
    'Upgrades and Conversion Services',
    'Annual Maintenance Contracts (AMC)',
    'Boiler Retrofitting and Upgrades',
    'Performance Improvement Studies',
    'Performance Optimization',
  ],
  Products: [
    'Industrial Boilers',
    'Firing Systems',
    'Heat Recovery & Thermal Systems',
  ],
  'Spare Parts': [
    'Boiler Spare Parts',
    'Burner Spare Parts',
    'Valve Spare Parts',
    'Pump Spare Parts',
    'Instrumentation Spare Parts',
  ],
};

export const LAND_CONFIG = {
  id: 'land',
  name: 'Land',
  areaName: 'Land',
  entityLabel: 'Client / site',
  searchPlaceholder: 'Search Master ID, client, site, or item...',
  heading: 'Land Enquiries',
  subtitle: 'Track intake, proposal, client confirmation, vendor management, then convert to execution',
  icon: Factory,
  stages: MARINE_PHASES,
  catalog: LAND_CATALOG,
  listVendors: listLandVendors,
  verifyVendor: verifyLandVendor,
};

export default LAND_CONFIG;
