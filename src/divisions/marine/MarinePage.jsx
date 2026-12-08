import React from 'react';
import DivisionWorkflowPage from '../shared/DivisionWorkflowPage.jsx';
import { MARINE_CONFIG } from './marineConfig.js';

export default function MarinePage(props) {
  return <DivisionWorkflowPage {...props} divisionConfig={MARINE_CONFIG} />;
}
