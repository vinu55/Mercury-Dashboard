
import { supabase } from '../supabase.js';
import { mapMarineWorkflowRecord } from '../marineWorkflowUtils.js';

export const fetchMarineWorkflows = async () => {
  const { data, error } = await supabase
    .from('marine_workflows')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw error;

  return (data || [])
    .map(mapMarineWorkflowRecord)
    .filter(Boolean);
};

export const createMarineWorkflow = async ({
  enquiryId,
  masterId,
  stageIndex = 0,
  status = 'Active',
  history = [],
  projectData = {},
}) => {
  const { data, error } = await supabase
    .from('marine_workflows')
    .insert({
      enquiry_id: enquiryId,
      master_id: masterId,
      stage_index: stageIndex,
      status,
      project_data: projectData,
      history,
    })
    .select()
    .single();

  if (error) throw error;
  return data;
};

export const updateMarineWorkflow = async (enquiryId, updates, workflowRowId = null) => {
  let query = supabase.from('marine_workflows').update({
      ...updates,
      updated_at: new Date().toISOString(),
    });
  query = workflowRowId ? query.eq('id', workflowRowId) : query.eq('enquiry_id', enquiryId);
  const { data, error } = await query.select().single();

  if (error) throw error;
  return data;
};

export const deleteMarineWorkflow = async (enquiryId, workflowRowId = null) => {
  let query = supabase.from('marine_workflows').delete();
  query = workflowRowId ? query.eq('id', workflowRowId) : query.eq('enquiry_id', enquiryId);
  const { error } = await query;
  if (error) throw error;
};
