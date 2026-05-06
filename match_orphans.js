const { createClient } = require('@supabase/supabase-js');

// Use the local env vars for the script
const SUPABASE_URL = 'https://jtyqoqyrfujwmiefbhba.supabase.co';
const SUPABASE_SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp0eXFvcXlyZnVqd21pZWZiaGJhIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3MzA5MDg3NiwiZXhwIjoyMDg4NjY2ODc2fQ.cwLDImEd_0k1xMl47aeUjXX25LIEi7PUmwYgpXZprD0';

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

// Levenshtein distance helper
function levenshteinDistance(a, b) {
  const matrix = [];
  for (let i = 0; i <= b.length; i++) matrix[i] = [i];
  for (let j = 0; j <= a.length; j++) matrix[0][j] = j;

  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1, // substitution
          Math.min(matrix[i][j - 1] + 1, matrix[i - 1][j] + 1) // insertion / deletion
        );
      }
    }
  }
  return matrix[b.length][a.length];
}

function getSimilarity(s1, s2) {
  let longer = s1;
  let shorter = s2;
  if (s1.length < s2.length) {
    longer = s2;
    shorter = s1;
  }
  let longerLength = longer.length;
  if (longerLength == 0) return 1.0;
  return (longerLength - levenshteinDistance(longer, shorter)) / parseFloat(longerLength);
}

function normalizeStr(str) {
  if (!str) return '';
  return str.toLowerCase()
    .replace(/['’´`]/g, '') // remove apostrophes
    .replace(/[^a-z0-9]/g, ' ') // replace non-alphanumeric with spaces
    .replace(/\s+/g, ' ') // merge multiple spaces
    .trim();
}

async function matchOrphans() {
  console.log("Fetching all restaurants and locations...");

  // Get all restaurants and their locations
  const { data: allRestaurants, error: restErr } = await supabase
    .from('restaurants')
    .select('id, name, created_at, locations(id)');
    
  if (restErr) throw restErr;

  const orphans = allRestaurants.filter(r => !r.locations || r.locations.length === 0);
  console.log(`Found ${orphans.length} "No Location" restaurants.`);

  const { data: allLocations, error: locErr } = await supabase
    .from('locations')
    .select('id, title, restaurant_id');
    
  if (locErr) throw locErr;
  
  const matches = [];

  for (const orphan of orphans) {
    const orphanNorm = normalizeStr(orphan.name);
    let bestMatch = null;
    let bestScore = 0;

    for (const loc of allLocations) {
      const locNorm = normalizeStr(loc.title);
      
      // Exact normalized match OR very high similarity OR one contains the other entirely
      const exactNorm = locNorm === orphanNorm;
      const contains = locNorm.includes(orphanNorm) || orphanNorm.includes(locNorm);
      const similarity = getSimilarity(orphanNorm, locNorm);
      
      let finalScore = similarity;
      if (exactNorm) finalScore = 1.0;
      else if (contains && similarity > 0.4) finalScore += 0.2; // boost if it contains

      if (finalScore > bestScore && finalScore > 0.6) {
        bestScore = finalScore;
        bestMatch = loc;
      }
    }

    if (bestMatch) {
      console.log(`[MATCH] Orphan: "${orphan.name}" (${orphan.id}) -> Location: "${bestMatch.title}" (Score: ${bestScore.toFixed(2)})`);
      matches.push({
        orphanId: orphan.id,
        locationId: bestMatch.id,
        oldRestaurantId: bestMatch.restaurant_id // the duplicate restaurant id that we might want to delete
      });
    } else {
      console.log(`[NO MATCH] Could not find a location for "${orphan.name}"`);
    }
  }

  // Execute updates
  console.log(`\nReady to link ${matches.length} orphaned restaurants.\n`);
  
  for (const match of matches) {
    // 1. Point the location to the original orphan restaurant
    const { error: updateErr } = await supabase
      .from('locations')
      .update({ restaurant_id: match.orphanId })
      .eq('id', match.locationId);
      
    if (updateErr) {
      console.error(`Error updating location ${match.locationId}:`, updateErr.message);
      continue;
    }
    
    // 2. See if the old restaurant that the location used to belong to now has 0 locations
    // If it was created recently by our script and is now empty, delete it
    if (match.oldRestaurantId && match.oldRestaurantId !== match.orphanId) {
      const { data: remainingLocs } = await supabase.from('locations').select('id').eq('restaurant_id', match.oldRestaurantId);
      if (!remainingLocs || remainingLocs.length === 0) {
        console.log(`Deleting duplicate restaurant ID: ${match.oldRestaurantId}`);
        await supabase.from('restaurants').delete().eq('id', match.oldRestaurantId);
      }
    }
  }

  console.log("Fuzzy matching complete!");
}

matchOrphans().catch(console.error);