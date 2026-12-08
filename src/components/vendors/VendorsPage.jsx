
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Search,
  Users,
  MapPin,
  Phone,
  Mail,
  Pencil,
  Trash2,
  X,
  Building2,
  Filter,
  Power,
  Sparkles,
  Upload,
  ExternalLink,
  Eye,
} from 'lucide-react';

import VendorForm from './VendorForm.jsx';
import AIWorkingOverlay from '../common/AIWorkingOverlay.jsx';
import { getMarineFilePayload, saveMarineFilePayload } from '../../marineWorkflowUtils.js';

const STORAGE_KEY = 'mercury-vendors';

const readVendors = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
};

export default function VendorsPage({ isAdmin = false }) {
  const [vendors, setVendors] = useState(readVendors);
  const [search, setSearch] = useState('');
  const [capabilityFilter, setCapabilityFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [formOpen, setFormOpen] = useState(false);
  const [editingVendor, setEditingVendor] = useState(null);
  const [aiAddOpen, setAiAddOpen] = useState(false);
  const [aiSourceText, setAiSourceText] = useState('');
  const [aiSourceUrls, setAiSourceUrls] = useState('');
  const [aiSourceFiles, setAiSourceFiles] = useState([]);
  const [aiExtracting, setAiExtracting] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiReviewVendor, setAiReviewVendor] = useState(null);
  const [aiSaving, setAiSaving] = useState(false);
  const aiFileInputRef = useRef(null);
  const [sourcePreview, setSourcePreview] = useState(null);
  const [sourcePreviewUrl, setSourcePreviewUrl] = useState('');
  const [sourcePreviewText, setSourcePreviewText] = useState('');
  const [sourcePreviewError, setSourcePreviewError] = useState('');

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(vendors));
  }, [vendors]);

  const filteredVendors = useMemo(() => {
    const term = search.trim().toLowerCase();

    return vendors.filter((vendor) => {
      const searchable = [
        vendor.name,
        vendor.contactPerson,
        vendor.phone,
        vendor.email,
        vendor.location,
        vendor.brands,
        vendor.notes,
        vendor.sourceText,
        ...(vendor.sourceLinks || []),
        ...(vendor.capabilities || []),
      ].join(' ').toLowerCase();

      const matchesSearch = !term || searchable.includes(term);
      const matchesCapability =
        capabilityFilter === 'All' ||
        (vendor.capabilities || []).includes(capabilityFilter);
      const matchesStatus =
        statusFilter === 'All' || vendor.status === statusFilter;

      return matchesSearch && matchesCapability && matchesStatus;
    });
  }, [vendors, search, capabilityFilter, statusFilter]);

  const activeCount = vendors.filter((vendor) => vendor.status === 'Active').length;

  const openAddForm = () => {
    setEditingVendor(null);
    setFormOpen(true);
  };

  const openAiAdd = () => {
    setAiSourceText(''); setAiSourceUrls(''); setAiSourceFiles([]);
    setAiReviewVendor(null); setAiError(''); setAiAddOpen(true);
  };

  const closeAiAdd = () => {
    if (aiExtracting || aiSaving) return;
    setAiAddOpen(false); setAiReviewVendor(null); setAiError('');
  };

  const addAiFiles = (inputFiles) => {
    const additions = Array.from(inputFiles || []);
    if (aiSourceFiles.length + additions.length > 8) {
      setAiError('Add no more than 8 vendor files at a time.');
      return;
    }
    const tooLarge = additions.find((file) => file.size > 20 * 1024 * 1024);
    if (tooLarge) {
      setAiError(`${tooLarge.name} is larger than the 20 MB limit.`);
      return;
    }
    setAiError('');
    setAiSourceFiles((current) => [...current, ...additions]);
  };

  const analyzeVendorSources = async () => {
    const sourceUrls = aiSourceUrls.split(/[\n]+/).map((url) => url.trim()).filter(Boolean);
    if (aiExtracting || (!aiSourceText.trim() && !sourceUrls.length && !aiSourceFiles.length)) return;
    setAiExtracting(true); setAiError('');
    try {
      const body = new FormData();
      body.append('text', aiSourceText); body.append('urls', JSON.stringify(sourceUrls));
      aiSourceFiles.forEach((file) => body.append('files', file, file.name));
      const response = await fetch('/api/vendors/extract', { method: 'POST', body });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success || !result.profile) throw new Error(result.error || `Vendor extraction returned ${response.status}.`);
      const profile = result.profile;
      setAiReviewVendor({ name: profile.name || '', contactPerson: profile.contact_person || '', phone: profile.phone || '', email: profile.email || '', location: profile.location || '', capabilities: Array.isArray(profile.capabilities) ? profile.capabilities : [], brands: profile.brands || '', notes: profile.notes || '', status: 'Active', sourceLinks: sourceUrls, sourceText: aiSourceText });
    } catch (error) {
      setAiError(error.message || 'Could not extract vendor details.');
    } finally {
      setAiExtracting(false);
    }
  };

  const saveAnalyzedVendor = async (profile) => {
    if (aiSaving || !profile.name.trim()) return;
    setAiSaving(true); setAiError('');
    const now = new Date().toISOString();
    const vendorId = `VEN-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const sourceDocuments = [];
    try {
      for (const [index, file] of aiSourceFiles.entries()) {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const storageKey = `vendors/${vendorId}/${Date.now()}-${safeName}`;
        await saveMarineFilePayload(storageKey, file);
        sourceDocuments.push({ id: `VENDOR-SOURCE-${Date.now()}-${index}`, name: file.name, type: file.type || 'application/octet-stream', size: file.size, storageKey, addedAt: now });
      }
      saveVendor({ ...profile, id: vendorId, sourceLinks: profile.sourceLinks || [], sourceDocuments });
      setAiAddOpen(false); setAiReviewVendor(null); setAiSourceFiles([]); setAiSourceText(''); setAiSourceUrls('');
    } catch (error) {
      setAiError(error.message || 'Could not save the vendor source files.');
    } finally {
      setAiSaving(false);
    }
  };

  const downloadVendorSource = async (source) => {
    const blob = source.storageKey ? await getMarineFilePayload(source.storageKey) : null;
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href = url; link.download = source.name; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const closeSourcePreview = () => {
    if (sourcePreviewUrl) URL.revokeObjectURL(sourcePreviewUrl);
    setSourcePreviewUrl(''); setSourcePreviewText(''); setSourcePreviewError(''); setSourcePreview(null);
  };

  const openSourcePreview = async (source) => {
    closeSourcePreview();
    setSourcePreview(source);
    try {
      const blob = source.storageKey ? await getMarineFilePayload(source.storageKey) : null;
      if (!blob) throw new Error('The saved source file could not be found in browser storage.');
      if (/^text\//i.test(source.type || '') || /\.(txt|md|csv)$/i.test(source.name || '')) {
        setSourcePreviewText(await blob.text());
      } else {
        setSourcePreviewUrl(URL.createObjectURL(blob));
      }
    } catch (error) {
      setSourcePreviewError(error.message || 'Could not preview this source file.');
    }
  };

  const openEditForm = (vendor) => {
    setEditingVendor(vendor);
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingVendor(null);
  };

  const saveVendor = (formData) => {
    if (editingVendor) {
      setVendors((current) =>
        current.map((vendor) =>
          vendor.id === editingVendor.id
            ? { ...vendor, ...formData, updatedAt: new Date().toISOString() }
            : vendor
        )
      );
    } else {
      const newVendor = {
        ...formData,
        id: formData.id || `VEN-${Date.now()}`,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      setVendors((current) => [newVendor, ...current]);
    }

    closeForm();
  };

  const deleteVendor = (vendor) => {
    const confirmed = window.confirm(
      `Delete ${vendor.name}? This action cannot be undone.`
    );

    if (!confirmed) return;

    setVendors((current) =>
      current.filter((item) => item.id !== vendor.id)
    );
  };

  const toggleStatus = (vendor) => {
    setVendors((current) =>
      current.map((item) =>
        item.id === vendor.id
          ? {
              ...item,
              status: item.status === 'Active' ? 'Inactive' : 'Active',
              updatedAt: new Date().toISOString(),
            }
          : item
      )
    );
  };

  return (
    <section className="vendors-page">
      <AIWorkingOverlay open={aiExtracting} title="Analyzing vendor details" description="AI is reading the vendor documents, images, text, and links to prepare a profile for your review." />
      <style>{`
        .vendors-page {
          color: var(--text-primary, #172033);
          padding-bottom: 32px;
        }
        .vendors-header {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 16px;
          margin-bottom: 22px;
        }
        .vendors-header h2 {
          margin: 0 0 6px;
          font-size: 21px;
          font-weight: 700;
        }
        .vendors-header p {
          margin: 0;
          color: var(--text-muted, #748094);
          font-size: 13px;
        }
        .vendor-button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          min-height: 38px;
          padding: 0 14px;
          border: 1px solid transparent;
          border-radius: 8px;
          font: inherit;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          transition: .18s ease;
        }
        .vendor-button-primary {
          background: #f58220;
          color: white;
        }
        .vendor-button-primary:hover { background: #df7015; }
        .vendor-button-secondary {
          background: var(--surface, #fff);
          color: var(--text-primary, #172033);
          border-color: var(--border, #e3e7ed);
        }
        .vendor-button-secondary:hover { background: var(--surface-hover, #f5f7fa); }
        .vendor-stats {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 12px;
          margin-bottom: 18px;
        }
        .vendor-stat {
          padding: 16px;
          border: 1px solid var(--border, #e5e9ef);
          border-radius: 11px;
          background: var(--surface, #fff);
        }
        .vendor-stat span {
          display: block;
          color: var(--text-muted, #748094);
          font-size: 12px;
        }
        .vendor-stat strong {
          display: block;
          margin-top: 7px;
          font-size: 23px;
          font-weight: 700;
        }
        .vendors-toolbar {
          display: flex;
          gap: 10px;
          flex-wrap: wrap;
          margin-bottom: 16px;
        }
        .vendor-search {
          position: relative;
          flex: 1 1 240px;
        }
        .vendor-search svg {
          position: absolute;
          top: 50%;
          left: 12px;
          transform: translateY(-50%);
          color: #8a94a5;
        }
        .vendor-search input,
        .vendors-toolbar select {
          width: 100%;
          min-height: 40px;
          padding: 0 12px;
          border: 1px solid var(--border, #e1e6ed);
          border-radius: 8px;
          background: var(--surface, #fff);
          color: var(--text-primary, #172033);
          font: inherit;
          font-size: 13px;
          outline: none;
        }
        .vendor-search input { padding-left: 36px; }
        .vendor-search input:focus,
        .vendors-toolbar select:focus,
        .vendor-field input:focus,
        .vendor-field textarea:focus,
        .vendor-field select:focus {
          border-color: #f58220;
          box-shadow: 0 0 0 3px rgba(245,130,32,.10);
        }
        .vendors-toolbar select { width: auto; min-width: 160px; }
        .vendors-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 14px;
        }
        .vendor-card {
          min-width: 0;
          padding: 17px;
          border: 1px solid var(--border, #e5e9ef);
          border-radius: 11px;
          background: var(--surface, #fff);
        }
        .vendor-card-top {
          display: flex;
          justify-content: space-between;
          gap: 12px;
        }
        .vendor-card-title {
          display: flex;
          gap: 11px;
          min-width: 0;
        }
        .vendor-company-icon {
          display: grid;
          flex: 0 0 40px;
          width: 40px;
          height: 40px;
          place-items: center;
          border-radius: 10px;
          background: rgba(245,130,32,.10);
          color: #e87919;
        }
        .vendor-card h3 {
          overflow-wrap: anywhere;
          margin: 1px 0 5px;
          font-size: 14px;
          font-weight: 700;
        }
        .vendor-card-subtitle {
          color: var(--text-muted, #748094);
          font-size: 12px;
        }
        .vendor-status {
          align-self: flex-start;
          padding: 4px 8px;
          border-radius: 20px;
          font-size: 10px;
          font-weight: 700;
          white-space: nowrap;
        }
        .vendor-status.active {
          background: #e8f6ef;
          color: #218653;
        }
        .vendor-status.inactive {
          background: #f0f1f3;
          color: #737b88;
        }
        .vendor-card-details {
          display: grid;
          gap: 8px;
          margin: 17px 0 14px;
          color: var(--text-muted, #687589);
          font-size: 12px;
        }
        .vendor-card-details div {
          display: flex;
          align-items: flex-start;
          gap: 8px;
          overflow-wrap: anywhere;
        }
        .vendor-card-details svg { flex: 0 0 14px; }
        .vendor-tags {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          margin-bottom: 14px;
        }
        .vendor-tag {
          padding: 5px 8px;
          border: 1px solid var(--border, #e5e9ef);
          border-radius: 6px;
          color: var(--text-secondary, #566174);
          font-size: 10px;
          font-weight: 600;
        }
        .vendor-brands,
        .vendor-notes {
          margin-top: 10px;
          color: var(--text-muted, #748094);
          font-size: 12px;
          line-height: 1.55;
          overflow-wrap: anywhere;
        }
        .vendor-brands strong,
        .vendor-notes strong {
          color: var(--text-primary, #344054);
        }
        .vendor-sources { margin-top:12px; color:var(--text-muted,#748094); font-size:11px; }
        .vendor-sources summary { cursor:pointer; color:var(--text-secondary,#566174); font-weight:600; }
        .vendor-sources-list { display:grid; gap:6px; margin-top:8px; }
        .vendor-sources-list a,.vendor-sources-list button { display:flex; align-items:center; gap:6px; max-width:100%; overflow-wrap:anywhere; border:0; color:#315ba7; background:transparent; font:inherit; font-size:11px; text-align:left; text-decoration:none; cursor:pointer; }
        .vendor-source-actions { display:flex; align-items:center; gap:8px; }
        .vendor-source-actions button { padding:4px 7px; border:1px solid var(--border,#e5e9ef); border-radius:6px; }
        .vendor-source-preview-backdrop { position:fixed; inset:0; z-index:1100; display:grid; place-items:center; padding:18px; background:rgba(10,18,32,.58); }
        .vendor-source-preview { width:min(760px,100%); max-height:90vh; overflow:hidden; display:flex; flex-direction:column; border:1px solid var(--border,#e5e9ef); border-radius:12px; background:var(--surface,#fff); box-shadow:0 22px 70px rgba(0,0,0,.22); }
        .vendor-source-preview header { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:14px 18px; border-bottom:1px solid var(--border,#e5e9ef); }
        .vendor-source-preview header h3 { margin:0; font-size:14px; overflow-wrap:anywhere; }
        .vendor-source-preview header button { display:grid; width:32px; height:32px; place-items:center; border:0; border-radius:7px; background:transparent; color:var(--text-muted,#748094); cursor:pointer; }
        .vendor-source-preview-body { min-height:180px; overflow:auto; display:grid; place-items:center; padding:16px; color:var(--text-secondary,#566174); font-size:12px; }
        .vendor-source-preview-body img,.vendor-source-preview-body iframe { width:100%; height:min(68vh,620px); border:0; object-fit:contain; }
        .vendor-source-preview-body pre { width:100%; margin:0; white-space:pre-wrap; overflow-wrap:anywhere; font:12px/1.6 ui-monospace,monospace; }
        .vendor-source-preview footer { display:flex; justify-content:flex-end; gap:8px; padding:12px 16px; border-top:1px solid var(--border,#e5e9ef); }
        .vendor-source-preview footer button { min-height:34px; padding:0 11px; border:1px solid var(--border,#e5e9ef); border-radius:7px; background:#fff; color:#344054; cursor:pointer; }
        .vendor-sources-text { max-height:120px; overflow:auto; white-space:pre-wrap; overflow-wrap:anywhere; }
        .vendor-card-actions {
          display: flex;
          justify-content: flex-end;
          gap: 7px;
          padding-top: 12px;
          margin-top: 14px;
          border-top: 1px solid var(--border, #edf0f4);
        }
        .vendor-icon-button {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          min-height: 31px;
          padding: 0 9px;
          border: 1px solid var(--border, #e5e9ef);
          border-radius: 7px;
          background: transparent;
          color: var(--text-secondary, #566174);
          font-size: 11px;
          cursor: pointer;
        }
        .vendor-icon-button:hover { background: var(--surface-hover, #f5f7fa); }
        .vendor-icon-button.danger { color: #d14c4c; }
        .vendors-empty {
          grid-column: 1 / -1;
          padding: 48px 20px;
          text-align: center;
          border: 1px dashed var(--border, #dfe4eb);
          border-radius: 11px;
          color: var(--text-muted, #748094);
        }
        .vendors-empty svg { margin-bottom: 10px; }
        .vendors-empty h3 {
          margin: 0 0 5px;
          color: var(--text-primary, #344054);
          font-size: 15px;
        }
        .vendors-empty p { margin: 0; font-size: 12px; }
        .vendor-modal-backdrop {
          position: fixed;
          inset: 0;
          z-index: 1000;
          display: grid;
          place-items: center;
          padding: 18px;
          background: rgba(10, 18, 32, .55);
        }
        .vendor-modal {
          width: min(650px, 100%);
          max-height: 90vh;
          overflow-y: auto;
          border: 1px solid var(--border, #e5e9ef);
          border-radius: 13px;
          background: var(--surface, #fff);
          box-shadow: 0 22px 70px rgba(0,0,0,.22);
        }
        .vendor-modal-header {
          position: sticky;
          top: 0;
          z-index: 1;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 17px 20px;
          border-bottom: 1px solid var(--border, #e5e9ef);
          background: var(--surface, #fff);
        }
        .vendor-modal-header h3 { margin: 0; font-size: 16px; }
        .vendor-modal-close {
          display: grid;
          width: 32px;
          height: 32px;
          place-items: center;
          border: 0;
          border-radius: 7px;
          background: transparent;
          color: var(--text-muted, #748094);
          cursor: pointer;
        }
        .vendor-modal-close:hover { background: var(--surface-hover, #f5f7fa); }
        .vendor-form { padding: 20px; }
        .vendors-header-actions { display:flex; gap:8px; flex-wrap:wrap; }
        .vendor-ai-body { padding:20px; display:grid; gap:15px; }
        .vendor-ai-intro { margin:0; color:var(--text-muted,#748094); font-size:13px; line-height:1.5; }
        .vendor-ai-sources { display:grid; gap:12px; }
        .vendor-ai-sources label { display:grid; gap:6px; color:var(--text-secondary,#465267); font-size:12px; font-weight:600; }
        .vendor-ai-sources textarea,.vendor-ai-sources input[type=url] { width:100%; box-sizing:border-box; padding:10px 11px; border:1px solid var(--border,#e1e6ed); border-radius:8px; background:var(--surface,#fff); color:var(--text-primary,#172033); font:inherit; font-size:13px; }
        .vendor-ai-drop { display:flex!important; align-items:center; gap:10px; min-height:60px; padding:12px; border:1px dashed #cbd5e1; border-radius:9px; cursor:pointer; }
        .vendor-ai-drop input { display:block; margin-top:5px; font-size:11px; }
        .vendor-ai-drop .vendor-ai-file-input { display:none; }
        .vendor-ai-drop span { flex:1; }
        .vendor-ai-drop small { display:block; margin-top:4px; color:var(--text-muted,#748094); font-size:10px; font-weight:400; }
        .vendor-ai-files { display:grid; gap:6px; padding:0; list-style:none; }
        .vendor-ai-files li { display:flex; justify-content:space-between; gap:8px; padding:7px 9px; border:1px solid var(--border,#e5e9ef); border-radius:7px; color:var(--text-secondary,#566174); font-size:11px; }
        .vendor-ai-files li span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
        .vendor-ai-file-remove { display:grid; width:28px; height:28px; flex:0 0 28px; place-items:center; padding:0; border:1px solid #fecaca!important; border-radius:7px; color:#dc2626!important; background:#fff7f7!important; cursor:pointer; }
        .vendor-ai-file-remove:hover { border-color:#fca5a5!important; background:#fee2e2!important; }
        .vendor-ai-error { margin:0; color:#b42318; font-size:12px; overflow-wrap:anywhere; }
        .vendor-ai-error { color:#b42318; }
        .vendor-ai-actions { display:flex; justify-content:flex-end; gap:8px; padding-top:12px; border-top:1px solid var(--border,#e5e9ef); }
        .vendor-ai-review { padding-top:14px; border-top:1px solid var(--border,#e5e9ef); }
        .vendor-ai-review h4 { margin:0 0 4px; font-size:14px; }
        .vendor-ai-review p { margin:0 0 12px; color:var(--text-muted,#748094); font-size:12px; }
        .vendor-form-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 15px;
        }
        .vendor-field {
          display: flex;
          min-width: 0;
          flex-direction: column;
          gap: 7px;
          color: var(--text-secondary, #465267);
          font-size: 12px;
          font-weight: 600;
        }
        .vendor-field-full { grid-column: 1 / -1; }
        .vendor-field input,
        .vendor-field textarea,
        .vendor-field select {
          width: 100%;
          min-width: 0;
          padding: 10px 11px;
          border: 1px solid var(--border, #e1e6ed);
          border-radius: 7px;
          background: var(--surface, #fff);
          color: var(--text-primary, #172033);
          font: inherit;
          font-size: 13px;
          font-weight: 400;
          outline: none;
          box-sizing: border-box;
        }
        .vendor-field textarea { resize: vertical; }
        .vendor-capability-options {
          display: flex;
          flex-wrap: wrap;
          gap: 10px 16px;
        }
        .vendor-checkbox {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          font-size: 12px;
          font-weight: 500;
          cursor: pointer;
        }
        .vendor-checkbox input { accent-color: #f58220; }
        .vendor-form-actions {
          display: flex;
          justify-content: flex-end;
          gap: 9px;
          margin-top: 22px;
          padding-top: 16px;
          border-top: 1px solid var(--border, #e5e9ef);
        }
        @media (max-width: 760px) {
          .vendors-grid { grid-template-columns: 1fr; }
          .vendor-stats { gap: 8px; }
          .vendor-stat { padding: 12px; }
          .vendor-stat strong { font-size: 20px; }
        }
        @media (max-width: 520px) {
          .vendors-header { align-items: stretch; flex-direction: column; }
          .vendors-header-actions { display:grid; grid-template-columns:1fr 1fr; }
          .vendors-header .vendor-button { width: 100%; }
          .vendor-form-grid { grid-template-columns: 1fr; }
          .vendor-field-full { grid-column: auto; }
          .vendors-toolbar select { flex: 1; min-width: 0; }
        }
      `}</style>

      <div className="vendors-header">
        <div>
          <h2>Vendor Directory</h2>
          <p>Manage suppliers, service providers and manpower partners.</p>
        </div>

        {isAdmin && <div className="vendors-header-actions">
          <button className="vendor-button vendor-button-secondary" onClick={openAiAdd}><Sparkles size={15}/>Add with AI</button>
          <button className="vendor-button vendor-button-primary" onClick={openAddForm}><Plus size={16}/>Add Vendor</button>
        </div>}
      </div>

      <div className="vendor-stats">
        <div className="vendor-stat">
          <span>Total Vendors</span>
          <strong>{vendors.length}</strong>
        </div>
        <div className="vendor-stat">
          <span>Active Vendors</span>
          <strong>{activeCount}</strong>
        </div>
        <div className="vendor-stat">
          <span>Shown Results</span>
          <strong>{filteredVendors.length}</strong>
        </div>
      </div>

      <div className="vendors-toolbar">
        <div className="vendor-search">
          <Search size={16} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search vendor, contact, location, brand..."
            aria-label="Search vendors"
          />
        </div>

        <select
          value={capabilityFilter}
          onChange={(e) => setCapabilityFilter(e.target.value)}
          aria-label="Filter by capability"
        >
          <option value="All">All capabilities</option>
          <option value="Manpower">Manpower</option>
          <option value="Service">Service</option>
          <option value="Product Supply">Product Supply</option>
          <option value="Spare Parts Supply">Spare Parts Supply</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
        >
          <option value="All">All statuses</option>
          <option value="Active">Active</option>
          <option value="Inactive">Inactive</option>
        </select>
      </div>

      <div className="vendors-grid">
        {filteredVendors.length === 0 ? (
          <div className="vendors-empty">
            <Users size={30} />
            <h3>{vendors.length ? 'No matching vendors' : 'No vendors added yet'}</h3>
            <p>
              {vendors.length
                ? 'Try changing your search or filters.'
                : isAdmin
                  ? 'Add your first vendor to start building the directory.'
                  : 'Vendor records will appear here when they are added.'}
            </p>
          </div>
        ) : (
          filteredVendors.map((vendor) => (
            <article className="vendor-card" key={vendor.id}>
              <div className="vendor-card-top">
                <div className="vendor-card-title">
                  <div className="vendor-company-icon">
                    <Building2 size={19} />
                  </div>
                  <div>
                    <h3>{vendor.name}</h3>
                    <div className="vendor-card-subtitle">
                      {vendor.contactPerson || 'Contact person not specified'}
                    </div>
                  </div>
                </div>

                <span className={`vendor-status ${(vendor.status || 'Active').toLowerCase()}`}>
                  {vendor.status || 'Active'}
                </span>
              </div>

              <div className="vendor-card-details">
                {vendor.location && (
                  <div><MapPin size={14} />{vendor.location}</div>
                )}
                {vendor.phone && (
                  <div><Phone size={14} />{vendor.phone}</div>
                )}
                {vendor.email && (
                  <div><Mail size={14} />{vendor.email}</div>
                )}
              </div>

              <div className="vendor-tags">
                {(vendor.capabilities || []).length ? (
                  vendor.capabilities.map((capability) => (
                    <span className="vendor-tag" key={capability}>{capability}</span>
                  ))
                ) : (
                  <span className="vendor-tag">No capabilities specified</span>
                )}
              </div>

              {vendor.brands && (
                <div className="vendor-brands">
                  <strong>Equipment / Brands:</strong> {vendor.brands}
                </div>
              )}

              {vendor.notes && (
                <div className="vendor-notes">
                  <strong>Notes:</strong> {vendor.notes}
                </div>
              )}

              {(vendor.sourceLinks?.length || vendor.sourceDocuments?.length || vendor.sourceText) ? <details className="vendor-sources">
                <summary>Source material · {(vendor.sourceLinks?.length || 0) + (vendor.sourceDocuments?.length || 0) + (vendor.sourceText ? 1 : 0)} items</summary>
                <div className="vendor-sources-list">
                  {vendor.sourceLinks?.map((link) => <a key={link} href={link} target="_blank" rel="noreferrer"><ExternalLink size={12}/>{link}</a>)}
                  {vendor.sourceDocuments?.map((source) => <span className="vendor-source-actions" key={source.id}><button type="button" onClick={() => void openSourcePreview(source)}><Eye size={12}/>{source.name} · View</button><button type="button" onClick={() => void downloadVendorSource(source)}>Download</button></span>)}
                  {vendor.sourceText && <pre className="vendor-sources-text">{vendor.sourceText}</pre>}
                </div>
              </details> : null}

              {isAdmin && (
                <div className="vendor-card-actions">
                  <button
                    className="vendor-icon-button"
                    onClick={() => toggleStatus(vendor)}
                    title={vendor.status === 'Active' ? 'Deactivate vendor' : 'Activate vendor'}
                  >
                    <Power size={13} />
                    {vendor.status === 'Active' ? 'Deactivate' : 'Activate'}
                  </button>
                  <button
                    className="vendor-icon-button"
                    onClick={() => openEditForm(vendor)}
                  >
                    <Pencil size={13} />
                    Edit
                  </button>
                  <button
                    className="vendor-icon-button danger"
                    onClick={() => deleteVendor(vendor)}
                  >
                    <Trash2 size={13} />
                    Delete
                  </button>
                </div>
              )}
            </article>
          ))
        )}
      </div>

      {formOpen && (
        <div
          className="vendor-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeForm();
          }}
        >
          <div
            className="vendor-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="vendor-modal-title"
          >
            <div className="vendor-modal-header">
              <h3 id="vendor-modal-title">
                {editingVendor ? 'Edit Vendor' : 'Add New Vendor'}
              </h3>
              <button
                className="vendor-modal-close"
                onClick={closeForm}
                aria-label="Close vendor form"
              >
                <X size={18} />
              </button>
            </div>

            <VendorForm
              vendor={editingVendor}
              onSave={saveVendor}
              onCancel={closeForm}
            />
          </div>
        </div>
      )}

      {aiAddOpen && (
        <div className="vendor-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closeAiAdd(); }}>
          <div className="vendor-modal" role="dialog" aria-modal="true" aria-labelledby="vendor-ai-title">
            <div className="vendor-modal-header">
              <h3 id="vendor-ai-title">Add vendor with AI</h3>
              <button type="button" className="vendor-modal-close" onClick={closeAiAdd} aria-label="Close AI vendor form"><X size={18}/></button>
            </div>
            <div className="vendor-ai-body">
              <p className="vendor-ai-intro">Provide a vendor document, image, website link, or pasted details. AI will prepare a profile for review. Nothing is saved until you approve it.</p>
              {!aiReviewVendor ? <>
                <div className="vendor-ai-sources">
                  <label>Vendor information<textarea rows={4} value={aiSourceText} onChange={(event) => setAiSourceText(event.target.value)} placeholder="Paste company profile, contact information, capabilities, or quotation details"/></label>
                  <label>Vendor website or profile links<textarea rows={2} value={aiSourceUrls} onChange={(event) => setAiSourceUrls(event.target.value)} placeholder="Add one or more links, one per line"/></label>
                  <div className="vendor-ai-drop" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); addAiFiles(event.dataTransfer.files); }}>
                    <Upload size={17}/><span>Drop vendor documents or images here, or choose files<small>PDF, Word, PowerPoint, text, CSV, PNG, JPG, WebP · Up to 8 files, 20 MB each</small></span>
                    <button type="button" className="vendor-button vendor-button-secondary" onClick={() => aiFileInputRef.current?.click()}>Choose files</button>
                    <input ref={aiFileInputRef} className="vendor-ai-file-input" type="file" multiple accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.md,.csv,.xls,.xlsx,.png,.jpg,.jpeg,.webp" onChange={(event) => { addAiFiles(event.target.files); event.target.value = ''; }}/>
                  </div>
                  {aiSourceFiles.length > 0 && <ul className="vendor-ai-files">{aiSourceFiles.map((file, index) => <li key={`${file.name}-${file.lastModified}-${index}`}><span>{file.name}</span><button type="button" className="vendor-ai-file-remove" onClick={() => setAiSourceFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))} aria-label={`Remove ${file.name}`} title="Remove file"><X size={14}/></button></li>)}</ul>}
                </div>
                {aiError && <p className="vendor-ai-error" role="alert">{aiError}</p>}
                  <div className="vendor-ai-actions"><button type="button" className="vendor-button vendor-button-secondary" onClick={closeAiAdd}>Cancel</button><button type="button" className="vendor-button vendor-button-primary" disabled={aiExtracting || (!aiSourceText.trim() && !aiSourceUrls.trim() && !aiSourceFiles.length)} onClick={analyzeVendorSources}><Sparkles size={15}/>{aiExtracting ? 'Analyzing…' : 'Analyze vendor details'}</button></div>
              </> : <div className="vendor-ai-review">
                <h4>Review extracted vendor profile</h4>
                <p>Confirm before adding this profile. Edit any field, then click <b>Add Vendor</b> to save it to the directory.</p>
                <VendorForm vendor={aiReviewVendor} submitLabel={aiSaving ? 'Saving…' : 'Add Vendor'} submitDisabled={aiSaving} onSave={saveAnalyzedVendor} onCancel={() => setAiReviewVendor(null)} />
                {aiError && <p className="vendor-ai-error" role="alert">{aiError}</p>}
              </div>}
            </div>
          </div>
        </div>
      )}
      {sourcePreview && <div className="vendor-source-preview-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closeSourcePreview(); }}><section className="vendor-source-preview" role="dialog" aria-modal="true" aria-label={`View ${sourcePreview.name}`}><header><h3>{sourcePreview.name}</h3><button type="button" aria-label="Close source preview" onClick={closeSourcePreview}><X size={17}/></button></header><div className="vendor-source-preview-body">{sourcePreviewError ? <p role="alert">{sourcePreviewError}</p> : sourcePreviewText ? <pre>{sourcePreviewText}</pre> : /^image\//i.test(sourcePreview.type || '') && sourcePreviewUrl ? <img src={sourcePreviewUrl} alt={sourcePreview.name}/> : sourcePreview.type === 'application/pdf' && sourcePreviewUrl ? <iframe src={sourcePreviewUrl} title={sourcePreview.name}/> : sourcePreviewUrl ? <div>Preview is unavailable for this file type. Download the original file to inspect it.</div> : <div>Loading source preview…</div>}</div><footer><button type="button" onClick={() => void downloadVendorSource(sourcePreview)}>Download original</button><button type="button" onClick={closeSourcePreview}>Close</button></footer></section></div>}
    </section>
  );
}
