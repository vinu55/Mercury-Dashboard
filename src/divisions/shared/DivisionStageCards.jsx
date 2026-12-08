import React from 'react';

export default function DivisionStageCards({ stages, counts, activeStage, onSelect }) {
  return (
    <div className="marine-stage-cards">
      {stages.map((stage, index) => (
        <button
          aria-pressed={activeStage === index}
          className={`marine-stage-card stage-${index} ${activeStage === index ? 'active' : ''}`}
          key={stage.id}
          onClick={() => onSelect(activeStage === index ? 'all' : index)}
        >
          <span className="marine-stage-card-strip">{index + 1}. {stage.label}</span>
          <span className="marine-stage-card-count">{counts[index]}</span>
          <span className="marine-stage-card-foot">{counts[index] === 1 ? 'enquiry in stage' : 'enquiries in stage'}</span>
        </button>
      ))}
    </div>
  );
}
