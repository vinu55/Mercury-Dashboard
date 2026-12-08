import { generateDivisionVendorProposal } from '../shared/vendorProposal.js';

export const SOLAR_VENDOR_CAPABILITIES = ["SOLAR EPC","PHOTOVOLTAIC","O&M","PRODUCT / SPARE PARTS SUPPLY"];

// Vendor profiles are administered in the shared Vendors directory. Keep the
// division entry point explicit while using that single reviewed directory.
export const listSolarEnergyVendors = (vendors = []) =>
  vendors.filter((vendor) => vendor?.status !== 'Inactive');

export const verifySolarEnergyVendor = (project, vendor) =>
  generateDivisionVendorProposal(project, vendor, 'Solar Energy');
