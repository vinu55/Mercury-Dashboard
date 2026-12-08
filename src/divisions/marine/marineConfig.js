import { Ship } from 'lucide-react';
import { MARINE_PHASES } from '../../marineWorkflowUtils.js';
import { listMarineVendors, verifyMarineVendor } from './marineVendors.js';

export const MARINE_CATALOG = {
  Services: [
    'Insulation Repair and Re-application',
    'Commissioning Support',
    'Refractory Re-installation & Repair',
    'Chemical Cleaning and Descaling',
    'Surface Preparation and Re-painting',
    'Onboard Boiler Inspection, Operation, Troubleshooting and Maintenance',
    'Boiler Repairs, Design Upgrades & Retrofit Solutions',
    'Burner Automation, BMS & Ignition System Services',
    'Electrical & Instrumentation Services',
    'Performance Optimization & Efficiency Study',
    'Non-destructive Examination (NDE) & Borescope Inspection',
    'Life Extension and Fitness-for-Service (FFS) Assessment – API 579-1 / ASME FFS',
    'Boiler Tube Assessment, Plugging & Renewal',
  ],
  Products: [
    'Economiser',
    'Auxiliary Boiler',
    'Composite Boiler',
    'WHRB',
    'Heat Exchanger',
    'Incinerator',
  ],
  'Spare Parts': [
    'Pressure Parts',
    'Burner Spare Parts',
    'Electrical & Instrumentation Spare',
    'Automation Spare Parts',
    'Consumables',
    'Marine Engine Part',
    'Pressure Switch',
    'Pressure Sensor',
    'Pressure Gauge',
    'Tank Management System',
    'Relay',
    'Solenoid Valve',
    'Oil Meter',
    'Temperature Sensor',
    'Burner Electrode',
    'Burner Controller Unit',
    'Burner Transformer Unit',
    'Control Valves',
    'Manual Valves',
    'Flame Amplifier',
    'Motors',
    'Pumps',
    'Burner Oil Pump',
    'Water Gauge Glass',
    'Programmable Logic Controllers',
  ],
};

export const MARINE_CONFIG = {
  id: 'marine',
  name: 'Marine',
  areaName: 'Marine',
  entityLabel: 'Client / vessel',
  searchPlaceholder: 'Search Master ID, vessel, or item...',
  heading: 'Marine Enquiries',
  subtitle: 'Track intake, proposal, client confirmation, vendor management, then convert to execution',
  icon: Ship,
  stages: MARINE_PHASES,
  catalog: MARINE_CATALOG,
  listVendors: listMarineVendors,
  verifyVendor: verifyMarineVendor,
};

export default MARINE_CONFIG;
