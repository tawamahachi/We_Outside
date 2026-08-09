// Copies the venue embedding-text builder into supabase/functions/_shared so
// the embed-venues Edge Function embeds the SAME document text as the app and
// the Node ingestion script. Edge functions can only bundle files under
// supabase/functions/, hence the copy; lib/venue-embedding-text.ts is the
// single source — never edit the _shared copy directly.
// Runs automatically as part of `npm run deploy:edge`.
import { cpSync, mkdirSync } from "node:fs";

mkdirSync("supabase/functions/_shared", { recursive: true });
cpSync("lib/venue-embedding-text.ts", "supabase/functions/_shared/venue-embedding-text.ts");
cpSync("lib/ecocash-sms.ts", "supabase/functions/_shared/ecocash-sms.ts");
cpSync("lib/partner-intake.ts", "supabase/functions/_shared/partner-intake.ts");
console.log(
  "✅  Synced lib/{venue-embedding-text,ecocash-sms,partner-intake}.ts → supabase/functions/_shared/",
);
