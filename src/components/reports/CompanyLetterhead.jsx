import { useEffect, useState } from 'react';
import { getLetterheadConfig } from '../../config/letterheadConfig.js';

export default function CompanyLetterhead({ reportTitle, subject, metaItems = [], children, className = '', config: configOverride, documentType, overrides = {} }) {
  const [config, setConfig] = useState(() => getLetterheadConfig({ ...overrides, ...(configOverride || {}) }));
  useEffect(() => {
    const refresh = () => setConfig(getLetterheadConfig({ ...overrides, ...(configOverride || {}) }));
    window.addEventListener('mercury-letterhead-updated', refresh);
    return () => window.removeEventListener('mercury-letterhead-updated', refresh);
  }, [configOverride, documentType, overrides]);
  const seen = new Set();
  const items = (Array.isArray(metaItems) ? metaItems : []).filter((item) => {
    const key = String(item?.label || '').trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key); return true;
  });
  const title = reportTitle || overrides.documentTitle || (documentType === 'invoice' ? 'Invoice' : documentType === 'proposal' ? 'AI Proposal' : 'AI Intake Report');
  return <div className={`company-letterhead ${className}`}>
      <div className="company-letterhead-band" style={{ background: config.colors.primaryBlue }}/>
    <header className="company-letterhead-header">
      <div className="company-letterhead-brand"><img src={config.logoPath} alt="Mercury Energy Solutions"/><b>{config.companyName}</b><span>{config.tagline}</span></div>
      <div className="company-letterhead-contact"><b className="company-letterhead-website">{config.website}</b><span>{config.phone} &nbsp;|&nbsp; {config.email}</span><span>{config.puneAddress}</span><span>{config.gulbargaAddress}</span></div>
    </header>
    <div className="company-letterhead-rule" style={{ borderColor: config.colors.primaryBlue }}/>
    <section className="company-letterhead-title"><div><b>{title}</b>{subject && <span>{subject}</span>}</div><div className="company-letterhead-meta">{items.map((item, index) => <div key={`${item.label}-${index}`}><b>{item.label}</b><span>{item.value}</span></div>)}</div></section>
    <div className="company-letterhead-content">{children}</div>
    <footer className="company-letterhead-footer" style={{ borderColor: config.colors.primaryBlue }}><div><span>{config.companyName} · {config.phone} · {config.email} · {config.website}</span><span>{config.puneAddress} | {config.gulbargaAddress}</span></div><span>Page 1 of 1</span></footer>
    <div className="company-letterhead-bottom-band" style={{ background: config.colors.primaryBlue }}/>
  </div>;
}
