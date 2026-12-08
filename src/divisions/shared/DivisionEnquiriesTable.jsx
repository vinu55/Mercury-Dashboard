import React from 'react';

export default function DivisionEnquiriesTable({ children }) {
  return (
    <section className="marine-clean-table-wrap">
      <div className="marine-clean-table-scroll">{children}</div>
    </section>
  );
}
