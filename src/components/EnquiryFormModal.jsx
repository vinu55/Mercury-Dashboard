import React, { useEffect, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { MARINE_CATALOG } from '../divisions/marine/marineConfig.js';
import { LAND_CATALOG } from '../divisions/land/landConfig.js';
import { BIOENERGY_CATALOG } from '../divisions/bioenergy/bioenergyConfig.js';
import { SOLAR_ENERGY_CATALOG } from '../divisions/solar/solarConfig.js';

export const CATALOG_BY_SOLUTION = {
  Marine: MARINE_CATALOG,
  Land: LAND_CATALOG,
  Bioenergy: BIOENERGY_CATALOG,
  'Solar Energy': SOLAR_ENERGY_CATALOG,
};

const EMPTY_FORM = {
  client: '',
  solution: 'Marine',
  category: 'Services',
  item: '',
  service: '',
  urgency: 'Normal',
  status: 'New',
  enquiryDate: new Date().toISOString().slice(0, 10),
  submissionDate: '',
  summary: '',
};

export default function EnquiryFormModal({
  isOpen,
  initialEnquiry = null,
  defaultSolution = 'Marine',
  onClose,
  onSave,
}) {
  const [rawText, setRawText] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);

  useEffect(() => {
    if (!isOpen) return;
    if (initialEnquiry) {
      setForm({
        client: initialEnquiry.client || '',
        solution: initialEnquiry.solution || 'Marine',
        category: initialEnquiry.category || 'Services',
        item: initialEnquiry.item || '',
        service: initialEnquiry.service || '',
        urgency: initialEnquiry.urgency || 'Normal',
        status: initialEnquiry.status || 'New',
        enquiryDate:
          initialEnquiry.enquiryDate || new Date().toISOString().slice(0, 10),
        submissionDate: initialEnquiry.submissionDate || '',
        summary: initialEnquiry.summary || '',
      });
    } else {
      setForm({
        ...EMPTY_FORM,
        solution: defaultSolution || 'Marine',
      });
    }
    setRawText('');
  }, [isOpen, initialEnquiry, defaultSolution]);

  if (!isOpen) return null;

  const handleQuickExtract = () => {
    const lower = rawText.toLowerCase();
    let detectedSolution = form.solution;
    if (/marine|vessel|ship|boiler|burner|valve|pump/.test(lower)) {
      detectedSolution = 'Marine';
    } else if (/biomass|pellet|briquette|bioenergy/.test(lower)) {
      detectedSolution = 'Bioenergy';
    } else if (/solar|rooftop|pv|inverter/.test(lower)) {
      detectedSolution = 'Solar Energy';
    } else if (/plant|land|amc|industrial/.test(lower)) {
      detectedSolution = 'Land';
    }

    setForm((prev) => ({
      ...prev,
      solution: detectedSolution,
      summary: rawText.trim() || prev.summary,
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmedItem = form.item.trim();
    const trimmedService = form.service.trim();
    if (!form.client.trim() || (!trimmedItem && !trimmedService)) return;
    onSave(
      {
        ...form,
        client: form.client.trim(),
        item: trimmedItem,
        service: trimmedService,
        summary: form.summary.trim() || 'Enquiry logged for review.',
      },
      initialEnquiry?.id || null
    );
  };

  const productAndSpareOptions = [
    ...(CATALOG_BY_SOLUTION[form.solution]?.Products || []),
    ...(CATALOG_BY_SOLUTION[form.solution]?.['Spare Parts'] || []),
  ];
  const serviceOptions = CATALOG_BY_SOLUTION[form.solution]?.Services || [];

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-[#e9ecf2] bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-[#e9ecf2] pb-3">
          <div>
            <h3 className="text-base font-bold text-[#193663]">
              {initialEnquiry
                ? `Edit Enquiry (${initialEnquiry.id})`
                : 'New Enquiry'}
            </h3>
            <p className="text-[11px] text-[#64748b]">
              {initialEnquiry
                ? `Managing under ${form.solution} • ${form.category}`
                : 'Common intake across Marine, Land, Bioenergy & Solar Energy'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1 text-[#64748b] hover:bg-[#f1f3f7] hover:text-[#193663]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3 text-xs">
          {!initialEnquiry && (
            <div>
              <label className="mb-1 block font-medium text-[#334155]">
                Paste Email / WhatsApp / Notes
              </label>
              <textarea
                rows={3}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Paste client requirement here..."
                className="w-full rounded-lg border border-[#cbd5e1] p-2.5 outline-none focus:border-[#315ba7]"
              />
              <button
                type="button"
                onClick={handleQuickExtract}
                className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-[#fff3e6] px-2.5 py-1 font-semibold text-[#f58220]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Detect Solution from Text
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-[#334155]">
                Client / Vessel / Site *
              </label>
              <input
                type="text"
                required
                value={form.client}
                onChange={(e) => setForm({ ...form, client: e.target.value })}
                className="w-full rounded-lg border border-[#cbd5e1] px-3 py-2 outline-none focus:border-[#315ba7]"
              />
            </div>

            <div>
              <label className="mb-1 block font-medium text-[#334155]">
                Solution
              </label>
              <select
                value={form.solution}
                onChange={(e) =>
                  setForm({
                    ...form,
                    solution: e.target.value,
                    item: '',
                    service: '',
                  })
                }
                className="w-full rounded-lg border border-[#cbd5e1] px-3 py-2 outline-none focus:border-[#315ba7]"
              >
                <option value="Marine">Marine</option>
                <option value="Land">Land</option>
                <option value="Bioenergy">Bioenergy</option>
                <option value="Solar Energy">Solar Energy</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block font-medium text-[#334155]">
                Type
              </label>
              <select
                value={form.category}
                onChange={(e) =>
                  setForm({ ...form, category: e.target.value })
                }
                className="w-full rounded-lg border border-[#cbd5e1] px-3 py-2 outline-none focus:border-[#315ba7]"
              >
                <option value="Services">Services</option>
                <option value="Products">Products</option>
                <option value="Spare Parts">Spare Parts</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block font-medium text-[#334155]">
                Item (Products / Spares)
              </label>
              <input
                type="text"
                list="catalog-item-options"
                value={form.item}
                onChange={(e) => setForm({ ...form, item: e.target.value })}
                placeholder="Select or type product/spare..."
                className="w-full rounded-lg border border-[#cbd5e1] px-3 py-2 outline-none focus:border-[#315ba7]"
              />
              <datalist id="catalog-item-options">
                {productAndSpareOptions.map((opt) => (
                  <option key={opt} value={opt} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="mb-1 block font-medium text-[#334155]">
                Service
              </label>
              <input
                type="text"
                list="catalog-service-options"
                value={form.service}
                onChange={(e) => setForm({ ...form, service: e.target.value })}
                placeholder="Select or type service..."
                className="w-full rounded-lg border border-[#cbd5e1] px-3 py-2 outline-none focus:border-[#315ba7]"
              />
              <datalist id="catalog-service-options">
                {serviceOptions.map((opt) => (
                  <option key={opt} value={opt} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="mb-1 block font-medium text-[#334155]">
                Urgency
              </label>
              <select
                value={form.urgency}
                onChange={(e) => setForm({ ...form, urgency: e.target.value })}
                className="w-full rounded-lg border border-[#cbd5e1] px-3 py-2 outline-none focus:border-[#315ba7]"
              >
                <option value="Normal">Normal</option>
                <option value="High">High</option>
                <option value="Urgent">Urgent</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block font-medium text-[#334155]">
                Status
              </label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full rounded-lg border border-[#cbd5e1] px-3 py-2 outline-none focus:border-[#315ba7]"
              >
                <option value="New">New</option>
                <option value="Quotation Sent">Quotation Sent</option>
                <option value="In Progress">In Progress</option>
                <option value="Closed">Closed</option>
                <option value="Quotation Not Selected">
                  Quotation Not Selected
                </option>
                <option value="Dropped">Dropped</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block font-medium text-[#334155]">
                Enquiry Date
              </label>
              <input
                type="date"
                value={form.enquiryDate}
                onChange={(e) =>
                  setForm({ ...form, enquiryDate: e.target.value })
                }
                className="w-full rounded-lg border border-[#cbd5e1] px-3 py-2 outline-none focus:border-[#315ba7]"
              />
            </div>

            <div>
              <label className="mb-1 block font-medium text-[#334155]">
                Submission Date
              </label>
              <input
                type="date"
                value={form.submissionDate}
                onChange={(e) =>
                  setForm({ ...form, submissionDate: e.target.value })
                }
                className="w-full rounded-lg border border-[#cbd5e1] px-3 py-2 outline-none focus:border-[#315ba7]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-medium text-[#334155]">
              Scope / Notes
            </label>
            <textarea
              rows={2}
              value={form.summary}
              onChange={(e) => setForm({ ...form, summary: e.target.value })}
              className="w-full rounded-lg border border-[#cbd5e1] p-2.5 outline-none focus:border-[#315ba7]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#cbd5e1] px-4 py-2 font-medium text-[#475569]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#193663] px-4 py-2 font-semibold text-white hover:bg-[#315ba7]"
            >
              {initialEnquiry ? 'Update Enquiry' : 'Save Enquiry'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
