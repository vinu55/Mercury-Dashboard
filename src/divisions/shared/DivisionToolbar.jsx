import React from 'react';
import { Download, Search } from 'lucide-react';

export default function DivisionToolbar({ query, setQuery, placeholder, count, onExport, onClear }) {
  return (
    <section className="marine-clean-toolbar">
      <div className="marine-toolbar-left">
        <label className="marine-clean-search">
          <Search size={15}/>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={placeholder}/>
        </label>
        <span className="marine-total-count">{count} enquiries</span>
      </div>
      <div className="marine-toolbar-right">
        <button className="marine-tool-button" onClick={onExport}><Download size={14}/>Export CSV</button>
        <button className="marine-clear-filter" onClick={onClear}>Clear filters</button>
      </div>
    </section>
  );
}
