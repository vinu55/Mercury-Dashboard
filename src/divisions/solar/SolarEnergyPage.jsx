import React from 'react';
import DivisionWorkflowPage from '../shared/DivisionWorkflowPage.jsx';
import { SOLAR_CONFIG } from './solarConfig.js';

export default function SolarEnergyPage(props) {
  return <DivisionWorkflowPage {...props} divisionConfig={SOLAR_CONFIG} />;
}
