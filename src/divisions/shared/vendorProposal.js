export async function generateDivisionVendorProposal(project, vendor, division) {
  const response = await fetch('/api/vendors/proposal', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      project: {
        id: project.id,
        division,
        client: project.client,
        vessel: project.vessel,
        site: project.site || project.vessel,
        service: project.service || project.itemService || project.item,
        jobType: project.jobType,
        category: project.category,
        summary: project.summary,
        urgency: project.urgency,
        lineItems: project.lineItems,
        extractedDetails: project.extractedDetails,
        clientRequirements: project.clientRequirements,
      },
      vendor,
    }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.success || !result.content) {
    throw new Error(result.error || 'AI vendor proposal could not be generated.');
  }
  return result.content;
}
