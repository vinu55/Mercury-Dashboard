import { Sun } from 'lucide-react';
import { MARINE_PHASES } from '../../marineWorkflowUtils.js';
import { listSolarEnergyVendors, verifySolarEnergyVendor } from './solarVendors.js';

export const SOLAR_ENERGY_CATALOG = {
  Services: [
    'Solar Rooftop EPC & Installation',
    'Solar Water Heating System Installation',
    'Operation & Maintenance (O&M)',
    'Site Feasibility & Solar Yield Assessment',
  ],
  Products: [
    'Solar Rooftop Systems',
    'Solar Water Heating Systems',
    'Solar Thermal Systems',
  ],
  'Spare Parts': [
    'Solar Inverters',
    'PV Modules & Mounting Accessories',
    'DC/AC Switchgear, Cables & Sensors',
  ],
};

export const SOLAR_CONFIG = {
  id: 'solar',
  name: 'Solar Energy',
  areaName: 'Solar Energy',
  entityLabel: 'Client / site',
  searchPlaceholder: 'Search Master ID, client, site, or item...',
  heading: 'Solar Energy Enquiries',
  subtitle: 'Track intake, proposal, client confirmation, vendor management, then convert to execution',
  icon: Sun,
  stages: MARINE_PHASES,
  catalog: SOLAR_ENERGY_CATALOG,
  listVendors: listSolarEnergyVendors,
  verifyVendor: verifySolarEnergyVendor,
};

export default SOLAR_CONFIG;
