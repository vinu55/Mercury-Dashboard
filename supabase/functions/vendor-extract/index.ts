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
const MAX_FILE_SIZE = 20 * 1024 * 1024;
const decodeXml = (value: string) => value.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'");
const base64Of = (bytes: Uint8Array) => {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(binary);
};
const readableOfficeText = async (name: string, bytes: Uint8Array) => {
  if (/\.(docx|xlsx|pptx)$/i.test(name)) {
    const zip = await JSZip.loadAsync(bytes);
    const entries = Object.entries(zip.files).filter(([path, entry]) => !entry.dir && (/^word\/document\.xml$/i.test(path) || /^xl\/(sharedStrings\.xml|worksheets\/sheet\d+\.xml)$/i.test(path) || /^ppt\/slides\/slide\d+\.xml$/i.test(path)));
    const parts = await Promise.all(entries.map(async ([path, entry]) => {
      const xml = await entry.async("text");
      const text = decodeXml(xml.replace(/<\/w:p>|<\/a:p>|<\/row>/g, "\n").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
      return text ? `${path}: ${text}` : "";
    }));
    return parts.filter(Boolean).join("\n").slice(0, 30000);
  }
  return new TextDecoder("windows-1252").decode(bytes).replace(/[^\x20-\x7E\r\n]+/g, " ").replace(/[ \t]{2,}/g, " ").slice(0, 16000);
};
const isPrivateHost = (host: string) => host === "localhost" || host === "::1" || host.endsWith(".local") || /^10\./.test(host) || /^127\./.test(host) || /^192\.168\./.test(host) || /^169\.254\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ success: false, error: "Method not allowed." }, 405);

  const temporaryPaths: string[] = [];
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const openaiKey = Deno.env.get("OPENAI_API_KEY");
    if (!supabaseUrl || !serviceKey || !openaiKey) throw new Error("Vendor extraction is not configured on the server.");

    const authorization = req.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) return jsonResponse({ success: false, error: "Authentication required." }, 401);
    const supabase = createClient(supabaseUrl, serviceKey);
    const { data: { user }, error: authError } = await supabase.auth.getUser(authorization.slice(7));
    if (authError || !user) return jsonResponse({ success: false, error: "Your login session is invalid. Please sign in again." }, 401);
    const { data: profile, error: profileError } = await supabase.from("profiles").select("role").eq("id", user.id).single();
    if (profileError || profile?.role !== "admin") return jsonResponse({ success: false, error: "Administrator access is required to analyze vendor sources." }, 403);

    const body = await req.json();
    const text = String(body.text || "").trim().slice(0, 30000);
    const files = Array.isArray(body.files) ? body.files : [];
    const urls = Array.isArray(body.urls) ? body.urls.map((value: unknown) => String(value || "").trim()).filter(Boolean) : [];
    if (files.length > 8) return jsonResponse({ success: false, error: "Add no more than 8 vendor files at a time." }, 400);
    if (urls.length > 10) return jsonResponse({ success: false, error: "Add no more than 10 vendor links at a time." }, 400);

    const parts: Array<Record<string, unknown>> = [];
    if (text) parts.push({ text: `Admin supplied vendor information:\n${text}` });
    for (const queued of files) {
      const storagePath = String(queued?.storage_path || "");
      if (!storagePath.startsWith(`${user.id}/vendor-extract/`)) return jsonResponse({ success: false, error: "A vendor source upload is invalid." }, 400);
      temporaryPaths.push(storagePath);
      const { data: file, error } = await supabase.storage.from("mercury-documents").download(storagePath);
      if (error || !file) throw new Error(`Could not read ${queued.name || "a vendor source file"}.`);
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (bytes.length > MAX_FILE_SIZE) return jsonResponse({ success: false, error: `${queued.name || "A vendor file"} exceeds the 20 MB limit.` }, 413);
      const name = String(queued.name || "vendor-source");
      const mime = String(queued.mime_type || file.type || "application/octet-stream");
      if (/\.(txt|md|csv)$/i.test(name) || mime.startsWith("text/")) {
        parts.push({ text: `Vendor source file (${name}):\n${new TextDecoder().decode(bytes).slice(0, 20000)}` });
      } else if (/\.(docx|xlsx|pptx|doc|xls|ppt)$/i.test(name)) {
        const extracted = await readableOfficeText(name, bytes);
        parts.push({ text: `Extracted vendor document content (${name}):\n${extracted || "No readable text could be extracted from this file."}` });
      } else if (/\.(pdf|png|jpe?g|webp)$/i.test(name) || mime === "application/pdf" || mime.startsWith("image/")) {
        parts.push({ text: `Read this vendor profile, business card, quotation or capability document and extract factual vendor details (${name}).` });
        parts.push({ inline_data: { mime_type: mime, data: base64Of(bytes) } });
      } else parts.push({ text: `A vendor file named ${name} was supplied, but its contents are not a supported readable format.` });
    }

    for (const sourceUrl of urls) {
      let parsed: URL;
      try { parsed = new URL(sourceUrl); } catch { return jsonResponse({ success: false, error: `Enter a valid vendor website link: ${sourceUrl}` }, 400); }
      if (!(["http:", "https:"].includes(parsed.protocol)) || isPrivateHost(parsed.hostname.toLowerCase())) {
        return jsonResponse({ success: false, error: "Vendor links must be public HTTP or HTTPS websites." }, 400);
      }
      const page = await fetch(parsed, { redirect: "manual", signal: AbortSignal.timeout(8000), headers: { accept: "text/html,text/plain" } });
      if (!page.ok || page.status >= 300) throw new Error(`Could not read vendor page (HTTP ${page.status}).`);
      const pageText = (await page.text()).slice(0, 80000).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").slice(0, 20000);
      parts.push({ text: `Vendor website ${sourceUrl}:\n${pageText}` });
    }
    if (!parts.length) return jsonResponse({ success: false, error: "Paste vendor details, add a file, or enter a vendor website link first." }, 400);

    parts.unshift({ text: "Extract one vendor profile from the supplied source materials. Use only explicitly supported details; leave missing fields empty and do not invent. Normalize capabilities only to these categories when supported: Manpower, Service, Product / Spare Parts Supply. Return valid JSON only with keys name, contact_person, phone, email, location, capabilities (array), brands, notes." });
    const result = await generateOpenAI(openaiKey, { contents: [{ parts }], generationConfig: { responseMimeType: "application/json" } });
    const extracted = parseOpenAIJson<Record<string, unknown>>(result, "Vendor extraction");
    const capabilities = Array.isArray(extracted.capabilities) ? extracted.capabilities.filter((value) => typeof value === "string") : [];
    return jsonResponse({ success: true, profile: {
      name: String(extracted.name || ""), contact_person: String(extracted.contact_person || ""), phone: String(extracted.phone || ""),
      email: String(extracted.email || ""), location: String(extracted.location || ""), capabilities,
      brands: String(extracted.brands || ""), notes: String(extracted.notes || ""),
    }, sourceUrls: urls });
  } catch (error) {
    console.error("Vendor extraction failed:", error);
    return jsonResponse({ success: false, error: error instanceof Error ? error.message : "Vendor extraction failed." }, 500);
  } finally {
    if (temporaryPaths.length) {
      const url = Deno.env.get("SUPABASE_URL");
      const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
      if (url && key) {
        const supabase = createClient(url, key);
        const { error } = await supabase.storage.from("mercury-documents").remove(temporaryPaths);
        if (error) console.warn("Temporary vendor uploads could not be removed:", error.message);
      }
    }
  }
});
