import { createClient } from "npm:@supabase/supabase-js@2";
import JSZip from "npm:jszip@3.10.1";
import { generateOpenAI, parseOpenAIJson } from "../_shared/openai.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const jsonResponse = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { ...corsHeaders, "Content-Type": "application/json" },
});
const base64Of = (bytes: Uint8Array) => {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(binary);
};
const decodeXml = (value: string) => value.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'");
const officeText = async (name: string, bytes: Uint8Array) => {
  if (/\.(docx|xlsx)$/i.test(name)) {
    const zip = await JSZip.loadAsync(bytes);
    const xmlFiles = Object.entries(zip.files).filter(([path, entry]) => !entry.dir && (/^word\/document\.xml$/i.test(path) || /^xl\/(sharedStrings\.xml|worksheets\/sheet\d+\.xml)$/i.test(path)));
    const fragments = await Promise.all(xmlFiles.map(async ([path, entry]) => {
      const xml = await entry.async("text");
      return `${path}: ${decodeXml(xml.replace(/<\/w:p>/g, "\n").replace(/<\/row>/g, "\n").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim()}`;
    }));
    return fragments.join("\n").slice(0, 30000);
  }
  // Legacy DOC/XLS files are binary formats; retain readable embedded text for analysis.
  return new TextDecoder("windows-1252").decode(bytes).replace(/[^\x20-\x7E\r\n]+/g, " ").replace(/[ \t]{2,}/g, " ").slice(0, 16000);
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const openaiKey = Deno.env.get("OPENAI_API_KEY");
    if (!supabaseUrl || !serviceKey || !openaiKey) throw new Error("Required server secrets are missing.");

    const authorization = req.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) return jsonResponse({ error: "Authentication required." }, 401);
    const supabase = createClient(supabaseUrl, serviceKey);
    const { data: { user }, error: authError } = await supabase.auth.getUser(authorization.replace("Bearer ", ""));
    if (authError || !user) return jsonResponse({ error: "Invalid login session." }, 401);
    const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
    if (profile?.role !== "admin") return jsonResponse({ error: "Admin access required." }, 403);

    const body = await req.json();
    const files = Array.isArray(body.files) ? body.files : [];
    const textItems = Array.isArray(body.text_items) ? body.text_items : [];
    if (!files.length && !textItems.some((item: { text?: string }) => item.text?.trim())) {
      return jsonResponse({ error: "Add at least one file or text note to analyze." }, 400);
    }

    const parts: Array<Record<string, unknown>> = [];
    for (const item of textItems) {
      if (typeof item?.text === "string" && item.text.trim()) {
        parts.push({ text: `Text note (${String(item.name || "Admin note")}):\n${item.text.slice(0, 12000)}` });
      }
    }

    for (const queued of files) {
      if (typeof queued?.path !== "string" || !queued.path.startsWith(`${user.id}/intake-queue/`)) {
        return jsonResponse({ error: "An uploaded intake file is invalid or has expired. Please add it again." }, 400);
      }
      const { data: file, error } = await supabase.storage.from("mercury-documents").download(queued.path);
      if (error || !file) throw new Error(`Could not read ${queued.name || "an intake file"}.`);
      const bytes = new Uint8Array(await file.arrayBuffer());
      const name = String(queued.name || "Enquiry file");
      const mime = String(queued.mime_type || file.type || "application/octet-stream");
      if (/\.(txt|md|csv)$/i.test(name) || mime.startsWith("text/")) {
        parts.push({ text: `File text (${name}):\n${new TextDecoder().decode(bytes).slice(0, 20000)}` });
      } else if (/\.(doc|docx|xls|xlsx)$/i.test(name)) {
        const text = await officeText(name, bytes);
        parts.push({ text: `Extracted office document content (${name}):\n${text || "No readable text could be extracted from this file."}` });
      } else {
        parts.push({ text: `Review this attached client enquiry file: ${name}` });
        parts.push({ inline_data: { mime_type: mime, data: base64Of(bytes) } });
      }
    }

    parts.unshift({ text: `You are a careful Mercury Energy Solutions enquiry analyst. Analyze all the attached files and notes together as one enquiry. Merge related facts, preserve distinct requested items and quantities, and do not invent missing values. Return only JSON with these keys: company, vessel_or_site, contact_name, email, phone, client_reference, division (Marine, Land, Bioenergy, or Solar Energy), job_type (Services, Products, or Spare Parts), item_or_service, technical_specs, urgency (Normal, High, or Urgent), consolidated_summary, enquiry_date (YYYY-MM-DD or null). Include specific part/drawing/model references and quantities in technical_specs and summary when present. Use empty strings for unknown text fields. Keep the consolidated summary factual and readable.` });

    const result = await generateOpenAI(openaiKey, { contents: [{ parts }], generationConfig: { responseMimeType: "application/json" } });
    let extraction;
    try { extraction = parseOpenAIJson(result, "Analysis service"); } catch { throw new Error("Analysis service returned unreadable fields. Please retry or complete the review manually."); }
    return jsonResponse({ success: true, extraction });
  } catch (error) {
    console.error("Intake analysis error:", error);
    return jsonResponse({ error: error instanceof Error ? error.message : "Intake analysis failed." }, (error as { status?: number })?.status || 500);
  }
});
