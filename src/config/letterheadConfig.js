export const LETTERHEAD_CONFIG = Object.freeze({
  companyName: 'Mercury Energy Solution Private Limited',
  tagline: 'Marine & Industrial Engineering',
  website: 'mercuryenergysolutions.com',
  phone: '+91 74836 51445',
  email: 'enquiries@mercuryenergysolutions.com',
  puneAddress: 'Pune: Office No. 529, 5th Floor, A-Wing, Gera’s Imperium Gateway, Pune, Maharashtra - 411034, India.',
  gulbargaAddress: 'Gulbarga: 1st Floor, Ghanshyam Complex, Gulbarga, Karnataka - 585103, India.',
  logoPath: '/mercury-logo.png',
  stampPath: '/Stamp.png',
  colors: { primaryBlue: '#1E3A6D', deepNavy: '#13274B', accentOrange: '#EA580C', softBlue: '#F1F5FB', border: '#CBD5E1' },
});

export const LETTERHEAD_STORAGE_KEY = 'mercury-letterhead-config';
export const normalizeLetterheadConfig = (config = {}) => ({
  ...LETTERHEAD_CONFIG,
  ...config,
  colors: { ...LETTERHEAD_CONFIG.colors, ...(config.colors || {}) },
});

export function getLetterheadConfig(overrides = {}) {
  let stored = {};
  try { stored = JSON.parse(localStorage.getItem(LETTERHEAD_STORAGE_KEY) || '{}'); } catch { /* use defaults */ }
  return normalizeLetterheadConfig({ ...stored, ...overrides, colors: { ...(stored.colors || {}), ...(overrides.colors || {}) } });
}

export function saveLocalLetterheadConfig(config) {
  const next = normalizeLetterheadConfig(config);
  localStorage.setItem(LETTERHEAD_STORAGE_KEY, JSON.stringify(next));
  window.dispatchEvent(new CustomEvent('mercury-letterhead-updated', { detail: next }));
  return next;
}
