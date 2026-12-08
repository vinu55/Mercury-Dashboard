import { areas } from '../constants/enquiryConfig.js';
export const formatDate = (value) => {
  if (!value) return '—';

  return new Date(value).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

export const localIntakeFileUrl = (filePath) =>
  `/api/intake/file?path=${encodeURIComponent(filePath || '')}`;

export const stageIndexFromEnquiryStatus = (status) => ({
  New: 0,
  'Processing Failed': 0,
  Quoted: 1,
  'Quotation Sent': 1,
  'Order Confirmed': 2,
  'In progress': 3,
  'In Progress': 3,
  Closed: 4,
}[status] ?? 0);

export const mapEnquiry = (item) => {
  const searchableText = [
    item.subject,
    item.message,
    item.company,
    item.contact_name,
    item.job_type,
  ].filter(Boolean).join(' ');

  const area = normalizeArea(item.area, searchableText);
  const savedMasterId = String(item.message || '')
    .match(/Master ID:\s*(ME-[A-Z0-9-]+)/i)?.[1];
  const sourceLinks = [...String(item.message || '').matchAll(/https?:\/\/[^\s,<>]+/gi)]
    .map((match) => match[0].replace(/[).]+$/, ''));

  return {
    dbId: item.id,
    documentId: item.document_id,
    id: savedMasterId || `ME-${String(item.id).replace(/-/g, '').slice(0, 8).toUpperCase()}`,
    date: formatDate(item.enquiry_date || item.created_at),
    client: item.company || item.contact_name || item.email || 'Unknown client',
    area,
    job: item.job_type || item.subject || 'General enquiry',
    urgency: item.urgency || item.priority || 'Normal',
    summary: item.ai_summary || item.message || item.subject || 'No description provided.',
    sourceLinks,
    status: item.status || 'New',
    advanceStatus: item.advance_status || item.advanceStatus || '',
    advanceDetails: item.advance_details || item.advanceDetails || {},
    commercialStatus: item.commercial_status || item.commercialStatus || '',
    owner: item.owner || 'Unassigned',
  };
  
};
export const getArea = (text = '') => {
  const value = String(text).toLowerCase();

  if (/marine|ship|vessel|naval/.test(value)) return areas[0].name;
  if (/land boiler|industrial boiler|burner|boilers/.test(value)) return areas[1].name;
  if (/bioenergy|biomass|biofuel/.test(value)) return areas[2].name;
  if (/solar|photovoltaic|inverter|pv system/.test(value)) return areas[3].name;
  if (/spare|valve|pump|parts|component/.test(value)) return areas[4].name;

  return areas[5].name;
};

export const normalizeArea = (value = '', fallbackText = '') => {
  const text = String(value).toLowerCase();

  if (text.includes('marine')) return areas[0].name;
  if (
    text.includes('land') ||
    text.includes('boiler') ||
    text === 'industry' ||
    text === 'engineering'
  ) return areas[1].name;

  if (text.includes('bio')) return areas[2].name;
  if (text.includes('solar')) return areas[3].name;
  if (text.includes('spare') || text.includes('procurement')) return areas[4].name;
  if (text && text !== 'other') return areas[5].name;

  return getArea(fallbackText);
};

export const areaColor = (name) =>
  areas.find((area) => area.name === name)?.color || areas[5].color;
