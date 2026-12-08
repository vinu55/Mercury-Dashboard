import { generateDivisionVendorProposal } from '../shared/vendorProposal.js';

export const BIOENERGY_VENDOR_CAPABILITIES = ["BIOMASS","BIOENERGY SERVICES","FUEL HANDLING","PRODUCT / SPARE PARTS SUPPLY"];

// Vendor profiles are administered in the shared Vendors directory. Keep the
// division entry point explicit while using that single reviewed directory.
export const listBioenergyVendors = (vendors = []) =>
  vendors.filter((vendor) => vendor?.status !== 'Inactive');

export const verifyBioenergyVendor = (project, vendor) =>
  generateDivisionVendorProposal(project, vendor, 'Bioenergy');
