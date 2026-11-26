
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const jsonResponse = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const geminiKey = Deno.env.get("GEMINI_API_KEY");

    if (!supabaseUrl || !serviceKey || !geminiKey) {
      throw new Error("Required server secrets are missing.");
    }

    const authorization = req.headers.get("Authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return jsonResponse({ error: "Authentication required." }, 401);
    }

    const token = authorization.replace("Bearer ", "");
    const supabase = createClient(supabaseUrl, serviceKey);

    // Verify logged-in user
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(token);

    if (authError || !user) {
      return jsonResponse({ error: "Invalid login session." }, 401);
    }

    // Admin-only processing
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (profileError || profile?.role !== "admin") {
      return jsonResponse({ error: "Admin access required." }, 403);
    }

    const { document_id } = await req.json();

    if (!document_id) {
      return jsonResponse({ error: "document_id is required." }, 400);
    }

    // Find document
    const { data: document, error: documentError } = await supabase
      .from("documents")
      .select("*")
      .eq("id", document_id)
      .single();

    if (documentError || !document) {
      return jsonResponse({ error: "Document not found." }, 404);
    }

    if (!document.file_name.toLowerCase().endsWith(".pdf")) {
      return jsonResponse({
        error: "PDF files only. Word support is not enabled yet.",
      }, 415);
    }

    console.log("Downloading PDF:", document.file_name);

    // Download PDF from private Storage
    const { data: file, error: downloadError } = await supabase.storage
      .from("mercury-documents")
      .download(document.file_path);

    if (downloadError || !file) {
      throw new Error(
        `PDF download failed: ${downloadError?.message || "File not found"}`
      );
    }

    const fileBytes = new Uint8Array(await file.arrayBuffer());

    if (fileBytes.length === 0) {
      throw new Error("The uploaded PDF is empty.");
    }

    // Convert PDF to Base64
    let binary = "";
    const chunkSize = 32768;

    for (let i = 0; i < fileBytes.length; i += chunkSize) {
      binary += String.fromCharCode(
        ...fileBytes.subarray(i, i + chunkSize)
      );
    }

    const base64File = btoa(binary);

    console.log(
      "PDF downloaded. Size:",
      fileBytes.length,
      "bytes"
    );

    // Gemini prompt
    const prompt = `
You are an expert business enquiry analyst for an engineering company.

Read the attached PDF and extract the enquiry information.

Return ONLY valid JSON with these fields:

{
  "company": "Company or client name",
  "contact_name": "Contact person's name",
  "email": "Email address or null",
  "phone": "Phone number or null",
  "subject": "Enquiry subject",
  "message": "Original enquiry details in concise form",
  "enquiry_date": "YYYY-MM-DD or null",
  "area": "Marine, Boilers, Industry, Engineering, Solar, Procurement, Finance, Legal, Other",
  "job_type": "Type of requested work",
  "urgency": "High, Normal, Low",
  "ai_summary": "Short professional summary",
  "tags": ["tag1", "tag2"]
}

Rules:
- Do not invent missing information.
- Use null for unavailable dates or contact details.
- Classify based on actual enquiry content.
- Urgency must be High, Normal or Low.
- Keep the summary concise and useful for business review.
`;

    // Gemini API with automatic retries
    let geminiResponse: Response | null = null;
    let geminiResult: any = null;

    for (let attempt = 1; attempt <= 3; attempt++) {
      console.log(
        `Gemini processing attempt ${attempt}/3:`,
        document.file_name
      );

      geminiResponse = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": geminiKey,
          },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { text: prompt },
                  {
                    inline_data: {
                      mime_type: "application/pdf",
                      data: base64File,
                    },
                  },
                ],
              },
            ],
            generationConfig: {
              responseMimeType: "application/json",
            },
          }),
        }
      );

      try {
        geminiResult = await geminiResponse.json();
      } catch {
        geminiResult = {};
      }

      if (geminiResponse.ok) {
        console.log("Gemini response received successfully.");
        break;
      }

      const status = geminiResponse.status;
      const message =
        geminiResult?.error?.message || "Unknown Gemini API error.";

      console.error(
        `Gemini attempt ${attempt} failed:`,
        status,
        message
      );

      // Retry temporary errors only
      if (![429, 500, 503].includes(status)) {
        throw new Error(`Gemini API error (${status}): ${message}`);
      }

      if (attempt < 3) {
        const waitTime = attempt * 5000;
        console.log(`Retrying Gemini in ${waitTime / 1000} seconds...`);

        await new Promise((resolve) =>
          setTimeout(resolve, waitTime)
        );
      }
    }

    if (!geminiResponse?.ok) {
      const message =
        geminiResult?.error?.message || "Unknown Gemini API error.";

      throw new Error(
        `Gemini unavailable after 3 attempts: ${message}`
      );
    }

    // Read AI response
    const aiText =
      geminiResult?.candidates?.[0]?.content?.parts
        ?.map((part: any) => part.text || "")
        .join("")
        .trim();

    if (!aiText) {
      throw new Error("Gemini returned an empty response.");
    }

    let extracted: any;

    try {
      extracted = JSON.parse(aiText);
    } catch {
      console.error("Invalid Gemini JSON response:", aiText);
      throw new Error("Gemini returned invalid JSON.");
    }

    console.log("AI extraction completed:", document.file_name);

    // Validate extracted information
    const allowedAreas = [
      "Marine",
      "Boilers",
      "Industry",
      "Engineering",
      "Solar",
      "Procurement",
      "Finance",
      "Legal",
      "Other",
    ];

    const area = allowedAreas.includes(extracted.area)
      ? extracted.area
      : "Other";

    const urgency = ["High", "Normal", "Low"].includes(
      extracted.urgency
    )
      ? extracted.urgency
      : "Normal";

    const enquiryDate =
      /^\d{4}-\d{2}-\d{2}$/.test(extracted.enquiry_date || "")
        ? extracted.enquiry_date
        : null;

    // Update existing document
    const { error: updateDocumentError } = await supabase
      .from("documents")
      .update({
        category: area,
        summary: extracted.ai_summary || "",
        extracted_text: aiText,
        tags: Array.isArray(extracted.tags)
          ? extracted.tags.filter(
              (tag: unknown) => typeof tag === "string"
            )
          : [],
        processing_status: "completed",
      })
      .eq("id", document_id);

    if (updateDocumentError) {
      throw new Error(
        `Document update failed: ${updateDocumentError.message}`
      );
    }

    // Prepare enquiry information
    const enquiryData = {
      document_id: document.id,
      company: extracted.company || "Unknown",
      contact_name: extracted.contact_name || null,
      email: extracted.email || null,
      phone: extracted.phone || null,
      subject: extracted.subject || document.file_name,
      message: extracted.message || "",
      enquiry_date: enquiryDate,
      area,
      job_type: extracted.job_type || "General Enquiry",
      urgency,
      ai_summary: extracted.ai_summary || "",
      priority: urgency,
      created_by: user.id,
    };

    // Find existing enquiry for this document
    const { data: existing, error: existingError } = await supabase
      .from("enquiries")
      .select("id")
      .eq("document_id", document.id)
      .maybeSingle();

    if (existingError) {
      throw new Error(
        `Could not find existing enquiry: ${existingError.message}`
      );
    }

    let savedEnquiry;
    let saveError;

    if (existing) {
      // Update the row created during upload
      const result = await supabase
        .from("enquiries")
        .update(enquiryData)
        .eq("id", existing.id)
        .select()
        .single();

      savedEnquiry = result.data;
      saveError = result.error;
    } else {
      // Create a row only if one does not already exist
      const result = await supabase
        .from("enquiries")
        .insert(enquiryData)
        .select()
        .single();

      savedEnquiry = result.data;
      saveError = result.error;
    }

    if (saveError) {
      throw new Error(`Enquiry save failed: ${saveError.message}`);
    }

    console.log(
      "Enquiry processing completed successfully:",
      document.file_name
    );

    return jsonResponse({
      success: true,
      message: "Enquiry processed successfully.",
      enquiry: savedEnquiry,
    });

  } catch (error) {
    console.error("Processing error:", error);

    return jsonResponse({
      success: false,
      error: error instanceof Error
        ? error.message
        : "Unexpected processing error.",
    }, 500);
  }
});
