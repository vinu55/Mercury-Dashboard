import React from 'react';

export default function DivisionDrawer({ open, onClose, label, children }) {
  if (!open) return null;
  return (
    <>
      <button className="marine-drawer-backdrop" onClick={onClose} aria-label={`Close ${label} details`}/>
      <aside className="marine-detail-drawer" role="dialog" aria-modal="true" aria-label={label}>
        {children}
      </aside>
    </>
  );
}
