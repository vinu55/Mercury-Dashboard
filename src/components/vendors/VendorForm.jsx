
import React, { useEffect, useState } from 'react';

const emptyVendor = {
  name: '',
  contactPerson: '',
  phone: '',
  email: '',
  location: '',
  capabilities: [],
  brands: '',
  notes: '',
  status: 'Active',
};

const capabilityOptions = [
  'Manpower',
  'Service',
  'Product Supply',
  'Spare Parts Supply',
];

export default function VendorForm({
  vendor,
  onSave,
  onCancel,
  submitLabel,
  submitDisabled = false,
}) {
  const [form, setForm] = useState(emptyVendor);

  useEffect(() => {
    const asText = (value) => Array.isArray(value)
      ? value.map((item) => String(item ?? '')).filter(Boolean).join(', ')
      : String(value ?? '');
    setForm(vendor ? {
      ...emptyVendor,
      ...vendor,
      name: asText(vendor.name),
      contactPerson: asText(vendor.contactPerson),
      phone: asText(vendor.phone),
      email: asText(vendor.email),
      location: asText(vendor.location),
      brands: asText(vendor.brands),
      notes: asText(vendor.notes),
      capabilities: Array.isArray(vendor.capabilities)
        ? vendor.capabilities.map((item) => String(item))
        : [],
    } : emptyVendor);
  }, [vendor]);

  const updateField = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const toggleCapability = (capability) => {
    setForm((current) => ({
      ...current,
      capabilities: current.capabilities.includes(capability)
        ? current.capabilities.filter((item) => item !== capability)
        : [...current.capabilities, capability],
    }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();

    const asText = (value) => Array.isArray(value)
      ? value.map((item) => String(item ?? '')).filter(Boolean).join(', ')
      : String(value ?? '');
    const name = asText(form.name).trim();
    if (!name) return;

    onSave({
      ...form,
      name,
      contactPerson: asText(form.contactPerson).trim(),
      phone: asText(form.phone).trim(),
      email: asText(form.email).trim(),
      location: asText(form.location).trim(),
      brands: asText(form.brands).trim(),
      notes: asText(form.notes).trim(),
    });
  };

  return (
    <form className="vendor-form" onSubmit={handleSubmit}>
      <div className="vendor-form-grid">
        <label className="vendor-field vendor-field-full">
          <span>Company / Vendor Name *</span>
          <input
            required
            value={form.name}
            onChange={(e) => updateField('name', e.target.value)}
            placeholder="Enter vendor company name"
          />
        </label>

        <label className="vendor-field">
          <span>Contact Person</span>
          <input
            value={form.contactPerson}
            onChange={(e) => updateField('contactPerson', e.target.value)}
            placeholder="Full name"
          />
        </label>

        <label className="vendor-field">
          <span>Phone</span>
          <input
            type="tel"
            value={form.phone}
            onChange={(e) => updateField('phone', e.target.value)}
            placeholder="Contact number"
          />
        </label>

        <label className="vendor-field">
          <span>Email</span>
          <input
            type="email"
            value={form.email}
            onChange={(e) => updateField('email', e.target.value)}
            placeholder="vendor@example.com"
          />
        </label>

        <label className="vendor-field">
          <span>Location</span>
          <input
            value={form.location}
            onChange={(e) => updateField('location', e.target.value)}
            placeholder="City, Country"
          />
        </label>

        <div className="vendor-field vendor-field-full">
          <span>Capabilities</span>
          <div className="vendor-capability-options">
            {capabilityOptions.map((capability) => (
              <label key={capability} className="vendor-checkbox">
                <input
                  type="checkbox"
                  checked={form.capabilities.includes(capability)}
                  onChange={() => toggleCapability(capability)}
                />
                <span>{capability}</span>
              </label>
            ))}
          </div>
        </div>

        <label className="vendor-field vendor-field-full">
          <span>Equipment / Brands Handled</span>
          <input
            value={form.brands}
            onChange={(e) => updateField('brands', e.target.value)}
            placeholder="e.g. Saacke, Kangrim, Greens"
          />
        </label>

        <label className="vendor-field vendor-field-full">
          <span>Notes / Additional Details</span>
          <textarea
            rows={4}
            value={form.notes}
            onChange={(e) => updateField('notes', e.target.value)}
            placeholder="Services, experience, specializations, terms..."
          />
        </label>

        <label className="vendor-field">
          <span>Status</span>
          <select
            value={form.status}
            onChange={(e) => updateField('status', e.target.value)}
          >
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
          </select>
        </label>
      </div>

      <div className="vendor-form-actions">
        <button type="button" className="vendor-button vendor-button-secondary" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" disabled={submitDisabled} className="vendor-button vendor-button-primary">
          {submitLabel || (vendor ? 'Save Changes' : 'Add Vendor')}
        </button>
      </div>
    </form>
  );
}
