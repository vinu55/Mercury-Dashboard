import { generateDivisionVendorProposal } from '../shared/vendorProposal.js';

export const LAND_VENDOR_CAPABILITIES = ["INDUSTRIAL SERVICES","BOILERS","BURNERS","CONTROLS","PRODUCT / SPARE PARTS SUPPLY"];

// Vendor profiles are administered in the shared Vendors directory. Keep the
// division entry point explicit while using that single reviewed directory.
export const listLandVendors = (vendors = []) =>
  vendors.filter((vendor) => vendor?.status !== 'Inactive');

export const verifyLandVendor = (project, vendor) =>
  generateDivisionVendorProposal(project, vendor, 'Land');
