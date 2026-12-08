import { supabase } from '../supabase.js';
import { getLetterheadConfig, saveLocalLetterheadConfig } from '../config/letterheadConfig.js';

const SETTINGS_TAG = 'workspace:company-letterhead';
let settingsTableUnavailable = false;
let settingsLoadPromise = null;

const settingsPayload = (value) => JSON.stringify({ recordType: 'mercury-letterhead-settings-v1', value });
const readSettings = (text) => {
  try {
    const parsed = JSON.parse(text || '{}');
    return parsed?.recordType === 'mercury-letterhead-settings-v1' ? parsed.value : null;
  } catch { return null; }
};

export async function loadLetterheadSettings() {
  const local = getLetterheadConfig();
  if (settingsTableUnavailable) return local;
  if (!settingsLoadPromise) settingsLoadPromise = (async () => {
    try {
      const { data, error } = await supabase.from('documents').select('extracted_text').contains('tags', [SETTINGS_TAG]).limit(1).maybeSingle();
      if (error) throw error;
      const shared = readSettings(data?.extracted_text);
      return shared && typeof shared === 'object' ? saveLocalLetterheadConfig({ ...local, ...shared }) : local;
    } catch {
      settingsTableUnavailable = true;
      return local;
    }
  })();
  return settingsLoadPromise;
}

export async function saveLetterheadSettings(config) {
  const saved = saveLocalLetterheadConfig(config);
  const { data: existing, error: lookupError } = await supabase.from('documents').select('id').contains('tags', [SETTINGS_TAG]).limit(1).maybeSingle();
  if (lookupError) throw lookupError;
  const values = { file_name: 'Company_Letterhead_Settings.json', category: 'Workspace Settings', summary: 'Shared company letterhead configuration', extracted_text: settingsPayload(saved), tags: [SETTINGS_TAG], processing_status: 'completed' };
  if (existing?.id) {
    const { error } = await supabase.from('documents').update(values).eq('id', existing.id);
    if (error) throw error;
  } else {
    const { error } = await supabase.from('documents').insert(values);
    if (error) throw error;
  }
  settingsTableUnavailable = false;
  settingsLoadPromise = Promise.resolve(saved);
  return saved;
}
