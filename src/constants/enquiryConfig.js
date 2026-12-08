
export const areas = [
  { name: 'Marine', short: 'Marine', color: '#315ba7' },
  { name: 'Land', short: 'Land', color: '#d16b43' },
  { name: 'Bioenergy', short: 'Bioenergy', color: '#278c6d' },
  { name: 'Solar Energy', short: 'Solar', color: '#d5a12d' },
  { name: 'Spare Parts', short: 'Spare parts', color: '#54828b' },
  { name: 'Other', short: 'Other', color: '#8c83a8' },
];

export const serviceTabs = ['Services', 'Products', 'Spare Parts'];

export const HOME_STAGE_DB_STATUSES = [
  'New',
  'Quoted',
  'Order Confirmed',
  'In progress',
  'Closed',
];

export const jobTypes = [
  'Installation',
  'Inspection',
  'Maintenance',
  'Repair',
  'Overhauling',
  'Spare Parts Requirement',
  'Technical Support',
  'Quotation Request',
  'Consultation',
  'Other',
];

export const serviceCatalogDefaults = {
  Marine: {
    color: '#315ba7',
    icon: 'marine',
    Services: [
      'Boiler servicing',
      'Inspection & maintenance',
      'Repairs & overhauling',
      'Technical support',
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
      'Pressure Parts', 'Burner Spare Parts',
      'Electrical & Instrumentation Spare',
      'Automation Spare Parts', 'Consumables',
      'Boilers', 'Burners', 'Pumps', 'Water Control',
      'Engine', 'Tank Management System', 'Smoke Density',
      'Valves', 'Water Level', 'Blower',
      'Electrical Equipment', 'Other Equipment',
      'Pressure Switch', 'Solenoid Valve',
      'Burner Controller Unit', 'Flame Amplifier',
      'Water Gauge Glass', 'PLC', 'Temperature Sensor',
      'Pressure Transmitter', 'Level Controller',
      'Flame Scanner', 'Ignition Transformer',
      'Fuel Pump', 'Oil Nozzle', 'Fuel Filter',
      'Safety Valve', 'Relay', 'Contactor',
      'Thermocouple', 'Flow Switch', 'Control Panel',
    ],
  },
  Land: {
    color: '#d16b43',
    icon: 'land',
    Services: [
      'Design & Engineering',
      'Fuel Conversion & Firing Upgrades',
      'Upgrades & Conversion',
      'AMC',
      'Boiler Retrofitting',
      'Performance Studies',
      'Performance Optimization',
    ],
    Products: ['Industrial Boilers', 'Firing Systems', 'Thermal Systems'],
    'Spare Parts': [
      'Boiler Spare Parts', 'Burner Spare Parts',
      'Pumps & Valves', 'Electrical & Instrumentation',
      'Automation Spare Parts', 'Consumables',
    ],
  },
  Bioenergy: {
    color: '#278c6d',
    icon: 'bio',
    Services: [
      'Bioenergy Technology',
      'Feasibility Study',
      'Conversion & Co-firing',
      'Biomass Backward Integration',
    ],
    Products: ['Biomass Pellets', 'Biomass Briquettes', 'CBG Feedstock Supply'],
    'Spare Parts': [
      'Biomass Boiler Parts', 'Feeding System Parts',
      'Conveyor & Handling Parts',
      'Electrical & Instrumentation', 'Consumables',
    ],
  },
  'Solar Energy': {
    color: '#d5a12d',
    icon: 'solar',
    Services: ['Solar Rooftop EPC', 'Solar Water Heating', 'O&M'],
    Products: ['Solar Rooftop Systems', 'Solar Water Heating Systems'],
    'Spare Parts': [
      'Solar Modules', 'Inverters', 'Mounting Structures',
      'Pumps & Controllers', 'Cables & Protection Devices',
    ],
  },
};
