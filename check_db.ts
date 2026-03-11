import { createClient } from '@supabase/supabase-js';
import * as fs from 'fs';
import * as path from 'path';

// Load directly from .env.local
const envFile = fs.readFileSync(path.join(process.cwd(), '.env.local'), 'utf8');
const envUrl = envFile.match(/EXPO_PUBLIC_SUPABASE_URL=(.*)/)?.[1];
const envServiceRole = envFile.match(/EXPO_PUBLIC_SUPABASE_SERVICE_ROLE_KEY=(.*)/)?.[1] || envFile.match(/EXPO_PUBLIC_SUPABASE_ANON_KEY=(.*)/)?.[1];

if (!envUrl || !envServiceRole) {
  console.error("Missing DB credentials in .env.local", {envUrl, envServiceRole});
  process.exit(1);
}

const supabase = createClient(envUrl, envServiceRole, {
    auth: { persistSession: false }
});

async function runSQL() {
    const sqlFile = fs.readFileSync(path.join(process.cwd(), 'supabase/migrations/20240312000000_user_tracking.sql'), 'utf8');
    
    // We cannot run multi-statement raw SQL safely with standard postgrest sometimes, 
    // but typically to bypass this without a raw SQL endpoint we can call a pre-existing exec function.
    // However, if we don't have one, we can just use the HTTP REST api with raw postgres if supported, or inform the user.
    // Let's try inserting via a quick RPC or log an error.
    console.log("Attempting to create tables... We recommend running the SQL in the Supabase Dashboard if this fails.");
    
    // Attempting a pseudo-query to see if the table already existed somehow
    const { error: chkError } = await supabase.from('user_transactions').select('id').limit(1);
    
    if (chkError && chkError.code === '42P01') {
        console.error("Tables DO NOT exist. Please copy the contents of `supabase/migrations/20240312000000_user_tracking.sql` and run it in the Supabase Dashboard SQL Editor.");
        console.log("SQL to run:\n\n" + sqlFile);
        process.exit(1);
    } else if (!chkError) {
        console.log("Tables already exist!");
        process.exit(0);
    } else {
        console.error("Unknown error:", chkError);
        process.exit(1);
    }
}

runSQL();
