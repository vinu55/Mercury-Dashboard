
import { supabase } from '../supabase.js';



export const uploadAndProcessDocument = async ({
  file,
  targetArea = 'Other',
  userId,
  onEnquiryCreated,
}) => {
  let documentId = null;
  let enquiryId = null;
  let isPdf = false;

  try {
    isPdf = /\.pdf$/i.test(file.name);

    const textExtract = /\.(txt|md|csv)$/i.test(file.name)
      ? await file.text()
      : '';

    const initialSummary = isPdf
      ? 'AI analysis in progress.'
      : textExtract
        ? textExtract.slice(0, 5000)
        : 'File uploaded. Admin review required.';

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const objectPath = `${userId}/${Date.now()}-${safeName}`;

    // 1. Upload file to Supabase Storage
    const { error: uploadError } = await supabase.storage
      .from('mercury-documents')
      .upload(objectPath, file, {
        contentType: file.type || 'application/octet-stream',
        upsert: false,
      });

    if (uploadError) throw uploadError;
    

    // 2. Create document record
    const { data: document, error: documentError } = await supabase
      .from('documents')
      .insert({
        file_name: file.name,
        file_path: objectPath,
        category: 'Other',
        summary: initialSummary,
        extracted_text: textExtract || null,
        tags: [],
        processing_status: 'pending',
        uploaded_by: userId,
      })
      .select('id')
      .single();

    if (documentError) throw documentError;

    documentId = document.id;

    // 3. Create enquiry record
    const { data: enquiry, error: enquiryError } = await supabase
      .from('enquiries')
      .insert({
        document_id: document.id,
        subject: file.name,
        message: textExtract || `File uploaded: ${file.name}. Admin review is required.`,
        ai_summary: initialSummary,
        area: targetArea,
        job_type: 'Document review',
        status: 'New',
        priority: 'Normal',
        urgency: 'Normal',
        created_by: userId,
      })
      .select('id')
      .single();

    if (enquiryError) throw enquiryError;

    enquiryId = enquiry.id;
    await onEnquiryCreated?.();

    // 4. Non-PDF files are saved for admin review
    if (!isPdf) {
      return {
        enquiryCreated: true,
        isPdf: false,
        aiProcessed: false,
      };
    }

    // 5. Process PDF using the secure AI Edge Function
    const { data: processed, error: processError } =
      await supabase.functions.invoke('process-enquiry', {
        body: { document_id: document.id },
      });

    if (processError) throw processError;

    if (!processed?.success) {
      throw new Error(processed?.error || 'AI processing failed.');
    }

    return {
      enquiryCreated: true,
      isPdf: true,
      aiProcessed: true,
    };

  } catch (error) {
    console.error('Document processing error:', error);

    // Preserve enquiry and mark processing as failed
    if (documentId) {
      await supabase
        .from('documents')
        .update({ processing_status: 'failed' })
        .eq('id', documentId);
    }

    if (enquiryId) {
      await supabase
        .from('enquiries')
        .update({
          status: 'Processing Failed',
          ai_summary: 'AI processing failed. Admin review required.',
        })
        .eq('id', enquiryId);
    }

    return {
      enquiryCreated: Boolean(enquiryId),
      isPdf,
      aiProcessed: false,
      error,
    };
  }
};
