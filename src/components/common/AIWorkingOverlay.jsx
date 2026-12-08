import React from 'react';
import './ai-working-overlay.css';

export default function AIWorkingOverlay({ open, title = 'AI is working', description = 'Reviewing the information provided.', note = 'This may take a moment.' }) {
  if (!open) return null;

  return (
    <div className="ai-working-overlay" role="status" aria-live="polite" aria-busy="true">
      <section className="ai-working-card" aria-label={title}>
        <video src="/logo.webm" autoPlay loop muted playsInline aria-hidden="true" />
        <div className="ai-working-copy">
          <b>{title}</b>
          <span>{description}</span>
          {note && <small>{note}</small>}
        </div>
      </section>
    </div>
  );
}
