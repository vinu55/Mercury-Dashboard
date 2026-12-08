import React from 'react';
import DivisionWorkflowPage from '../shared/DivisionWorkflowPage.jsx';
import { BIOENERGY_CONFIG } from './bioenergyConfig.js';

export default function BioenergyPage(props) {
  return <DivisionWorkflowPage {...props} divisionConfig={BIOENERGY_CONFIG} />;
}
