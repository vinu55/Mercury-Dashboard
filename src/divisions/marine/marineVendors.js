import { generateDivisionVendorProposal } from '../shared/vendorProposal.js';

export const MARINE_VENDOR_CAPABILITIES = ["MANPOWER","SERVICE","PRODUCT / SPARE PARTS SUPPLY"];

// Vendor profiles are administered in the shared Vendors directory. Keep the
// division entry point explicit while using that single reviewed directory.
export const listMarineVendors = (vendors = []) =>
  vendors.filter((vendor) => vendor?.status !== 'Inactive');

export const verifyMarineVendor = (project, vendor) =>
  generateDivisionVendorProposal(project, vendor, 'Marine');
