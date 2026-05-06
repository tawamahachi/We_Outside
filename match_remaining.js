const { createClient } = require('@supabase/supabase-js');

// Use the local env vars for the script
const SUPABASE_URL = 'https://jtyqoqyrfujwmiefbhba.supabase.co';
const SUPABASE_SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp0eXFvcXlyZnVqd21pZWZiaGJhIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3MzA5MDg3NiwiZXhwIjoyMDg4NjY2ODc2fQ.cwLDImEd_0k1xMl47aeUjXX25LIEi7PUmwYgpXZprD0';

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

async function matchRemainingOrphans() {
  const manualMatches = [
    { orphanName: 'Delicious Fine', searchLocTitle: 'Deli-cious Fine Food Emporium' },
    { orphanName: 'Pogos Kamfinsa', searchLocTitle: "Pogo's Great Pizza and Chicken Msasa" },
    { orphanName: 'Tin Roof', searchLocTitle: 'Tin Roof Bucket Bar and Bistro' },
    { orphanName: 'Tinroof', searchLocTitle: 'Tin Roof Bucket Bar and Bistro' }, // They might have two orphans for tin roof
    { orphanName: 'Coimbra', searchLocTitle: 'Coimbra Restaurant' },
    { orphanName: "Kelly's Kuttings", searchLocTitle: "Kelly’s Kuttings" },
    { orphanName: "Kelly’s Kuttings", searchLocTitle: "Kelly's Kuttings" }
  ];

  console.log("Linking specific edges cases and overlaps...");

  for (const match of manualMatches) {
    console.log(`\nAttempting to link Orphan: "${match.orphanName}" to Location: "${match.searchLocTitle}"`);
    
    const cleanOrphan = match.orphanName.replace(/'/g, '_').replace(/’/g, '_');
    const listRes = await supabase.from('restaurants').select('id, name, locations(id)').ilike('name', `%${cleanOrphan}%`);
    const orphans = listRes.data || [];
    
    // Find the one that actually has 0 locations
    let orphanId = null;
    for (const r of orphans) {
        if (!r.locations || r.locations.length === 0) {
            orphanId = r.id;
            break;
        }
    }
    
    if (!orphanId) {
      console.log(' -> Orphan not found or has locations already.');
      continue;
    }
    
    const cleanLoc = match.searchLocTitle.replace(/'/g, '_').replace(/’/g, '_');
    const { data: locList } = await supabase.from('locations').select('id, restaurant_id').ilike('title', `%${cleanLoc}%`);
    const loc = locList && locList.length > 0 ? locList[0] : null;
    
    if (!loc) {
      console.log(' -> Location not found.');
      continue;
    }
    
    console.log(' -> Linking...');
    await supabase.from('locations').update({ restaurant_id: orphanId }).eq('id', loc.id);
    
    if (loc.restaurant_id && loc.restaurant_id !== orphanId) {
       const { data: rem } = await supabase.from('locations').select('id').eq('restaurant_id', loc.restaurant_id);
       if (!rem || rem.length === 0) {
         console.log(' -> Deleting empty duplicate restaurant ID: ' + loc.restaurant_id);
         await supabase.from('restaurants').delete().eq('id', loc.restaurant_id);
       }
    }
  }
}

matchRemainingOrphans().catch(console.error);