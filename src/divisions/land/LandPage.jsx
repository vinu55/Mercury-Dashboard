import React from 'react';
import DivisionWorkflowPage from '../shared/DivisionWorkflowPage.jsx';
import { LAND_CONFIG } from './landConfig.js';

export default function LandPage(props) {
  return <DivisionWorkflowPage {...props} divisionConfig={LAND_CONFIG} />;
}
