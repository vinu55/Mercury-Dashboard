# Mercury Enquiry Desk

A React and Supabase dashboard for Mercury Energy Solutions enquiry workflows.

## Run locally

```sh
npm install
npm run dev
```

AI requests are handled by the local Vite server and Supabase Edge Functions. Configure `OPENAI_API_KEY` only in the server environment (never in a `VITE_` variable or browser code). The default model is `gpt-6-luna`; optionally set `OPENAI_MODEL` or a comma-separated `OPENAI_MODEL_FALLBACKS` in the server environment.

For Supabase Edge Functions, set the server secret with `supabase secrets set OPENAI_API_KEY=...`. Deploy `analyze-intake` and `process-enquiry` after changing their code. Keep Supabase credentials and the OpenAI key out of client builds.

The local development API saves uploaded intake originals under `local-data/enquiries/<MasterID>` and supports retrying analysis from those saved files.
