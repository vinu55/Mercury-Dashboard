import { useEffect, useState } from 'react';
import { Mail, Save } from 'lucide-react';
import { getLetterheadConfig, saveLocalLetterheadConfig } from '../../config/letterheadConfig.js';
import { loadLetterheadSettings, saveLetterheadSettings } from '../../services/letterheadSettingsService.js';

const fields = [
  ['companyName', 'Company name'], ['tagline', 'Tagline'], ['website', 'Website'],
  ['phone', 'Phone'], ['email', 'Email'], ['puneAddress', 'Pune address'],
  ['gulbargaAddress', 'Gulbarga address'], ['logoPath', 'Logo path'], ['stampPath', 'Stamp path'],
];

export default function LetterheadSettings({ isAdmin, notify }) {
  const [config, setConfig] = useState(() => getLetterheadConfig());
  const [saving, setSaving] = useState(false);
  useEffect(() => { loadLetterheadSettings().then(setConfig); }, []);
  const update = (key, value) => setConfig((current) => ({ ...current, [key]: value }));
  return <section className="panel catalog-settings">
    <div className="settings-page-title"><span><Mail size={18}/></span><div><h2>Letterhead settings</h2><p>Shared company identity used by AI Intake Reports, proposals, invoices, and future documents.</p></div></div>
    {!isAdmin ? <div className="readonly-note">Administrator access is required to edit letterhead settings.</div> : <>
      <div className="letterhead-settings-grid">{fields.map(([key, label]) => <label key={key}>{label}<input value={config[key] || ''} onChange={(e) => update(key, e.target.value)}/></label>)}</div>
      <h3 className="letterhead-colors-title">Brand colors</h3><div className="letterhead-settings-grid">{Object.entries(config.colors).map(([key, value]) => <label key={key}>{key.replace(/[A-Z]/g, (letter) => ` ${letter}`).replace(/^./, (letter) => letter.toUpperCase())}<span className="letterhead-color-input"><input type="color" value={value} onChange={(e) => setConfig((current) => ({ ...current, colors: { ...current.colors, [key]: e.target.value } }))}/><input value={value} onChange={(e) => setConfig((current) => ({ ...current, colors: { ...current.colors, [key]: e.target.value } }))}/></span></label>)}</div>
      <div className="letterhead-settings-actions"><button className="button button-primary" disabled={saving} onClick={async () => { setSaving(true); const local = saveLocalLetterheadConfig(config); setConfig(local); try { await saveLetterheadSettings(local); notify('Letterhead settings saved to the shared workspace.'); } catch (error) { notify(`Saved on this device. Supabase settings could not be updated: ${error.message}`); } finally { setSaving(false); } }}><Save size={15}/>{saving ? 'Saving…' : 'Save letterhead'}</button></div>
    </>}
  </section>;
}
