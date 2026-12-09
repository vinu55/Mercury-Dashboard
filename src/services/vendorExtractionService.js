import { supabase } from '../supabase.js';

const safeFileName = (name = 'vendor-source') =>
  String(name).split(/[\\/]/).pop().replace(/[^a-zA-Z0-9._ ()-]/g, '_').slice(0, 140) || 'vendor-source';

export async function extractVendorProfile({ text = '', urls = [], files = [] }) {
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) throw new Error('Please sign in again before analyzing vendor sources.');

  const requestId = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const uploadedPaths = [];
  try {
    const uploadedFiles = [];
    for (const file of files) {
      const storagePath = `${user.id}/vendor-extract/${requestId}/${safeFileName(file.name)}`;
      const { error } = await supabase.storage.from('mercury-documents').upload(storagePath, file, {
        contentType: file.type || 'application/octet-stream',
        upsert: false,
      });
      if (error) throw new Error(`Could not upload ${file.name} for analysis: ${error.message}`);
      uploadedPaths.push(storagePath);
      uploadedFiles.push({ storage_path: storagePath, name: file.name, mime_type: file.type || 'application/octet-stream', size: file.size });
    }

    const { data, error } = await supabase.functions.invoke('vendor-extract', {
      body: { text, urls, files: uploadedFiles },
    });
    if (error) {
      let detail = error.message || 'Vendor extraction request failed.';
      try {
        const response = error.context;
        if (response && typeof response.json === 'function') {
          const payload = await response.json();
          detail = payload.error || detail;
        }
      } catch { /* Keep the function client's useful message. */ }
      throw new Error(detail);
    }
    if (!data?.success || !data.profile) throw new Error(data?.error || 'Vendor extraction returned an empty profile.');
    return data;
  } finally {
    if (uploadedPaths.length) {
      const { error } = await supabase.storage.from('mercury-documents').remove(uploadedPaths);
      if (error) console.warn('Temporary vendor analysis files could not be removed:', error.message);
    }
  }
}
