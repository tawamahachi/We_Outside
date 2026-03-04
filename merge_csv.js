#!/usr/bin/env node
/**
 * merge_csv.js
 * ============
 * Merges menus2.0.csv (Google Maps places data) with the existing
 * merged_harare_restaurants.json.
 *
 * Strategy:
 *  1. Parse CSV rows into location objects (matching existing JSON key format).
 *  2. For each CSV row, try to match to an existing restaurant by:
 *     a) Exact title match against any location title in existing data.
 *     b) Fuzzy match against restaurant_name and location titles.
 *  3. If matched → update/add the location to that restaurant entry.
 *  4. If not matched → create a new restaurant entry (no menu yet).
 *  5. Preserve all existing menu_structured, menu_raw data.
 *  6. Write the result back to merged_harare_restaurants.json.
 */

const fs = require('fs');
const path = require('path');

// ─── Config ──────────────────────────────────────────────────────────────────
const CSV_PATH = path.join(__dirname, 'menus2.0.csv');
const JSON_PATH = path.join(__dirname, 'data', 'merged_harare_restaurants.json');
const OUTPUT_PATH = JSON_PATH; // overwrite in place
const BACKUP_PATH = path.join(__dirname, 'data', 'merged_harare_restaurants.backup.json');

// ─── CSV Parser (handles quoted fields with commas and newlines) ─────────────
function parseCSV(text) {
  const rows = [];
  let current = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++; // skip escaped quote
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        current.push(field);
        field = '';
      } else if (ch === '\n' || (ch === '\r' && next === '\n')) {
        current.push(field);
        field = '';
        if (current.length > 1) rows.push(current);
        current = [];
        if (ch === '\r') i++; // skip \n after \r
      } else {
        field += ch;
      }
    }
  }
  // last field
  if (field || current.length) {
    current.push(field);
    if (current.length > 1) rows.push(current);
  }

  return rows;
}

// ─── Safe JSON parse helper ──────────────────────────────────────────────────
function tryParseJSON(str) {
  if (!str || str.trim() === '') return null;
  try {
    return JSON.parse(str);
  } catch {
    return str; // return raw string if not valid JSON
  }
}

// ─── Normalize name for matching ─────────────────────────────────────────────
function normalize(name) {
  return (name || '')
    .toLowerCase()
    .replace(/[''`]/g, "'")
    .replace(/[^a-z0-9\s']/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// ─── Simple similarity score (token overlap) ─────────────────────────────────
function similarity(a, b) {
  const na = normalize(a);
  const nb = normalize(b);
  if (na === nb) return 1.0;

  const tokA = new Set(na.split(' '));
  const tokB = new Set(nb.split(' '));
  const intersection = [...tokA].filter(t => tokB.has(t));
  const union = new Set([...tokA, ...tokB]);
  const jaccard = intersection.length / union.size;

  // Also check substring containment
  const containsBonus = (na.includes(nb) || nb.includes(na)) ? 0.3 : 0;

  return Math.min(1.0, jaccard + containsBonus);
}

// ─── Main ────────────────────────────────────────────────────────────────────
function main() {
  // 1. Load existing data
  console.log('[1/5] Loading existing restaurant data...');
  const existing = JSON.parse(fs.readFileSync(JSON_PATH, 'utf-8'));
  console.log(`  Existing restaurants: ${existing.length}`);

  // Backup
  fs.writeFileSync(BACKUP_PATH, JSON.stringify(existing, null, 2), 'utf-8');
  console.log(`  Backup saved to ${BACKUP_PATH}`);

  // 2. Parse CSV
  console.log('[2/5] Parsing menus2.0.csv...');
  const csvText = fs.readFileSync(CSV_PATH, 'utf-8');
  const rows = parseCSV(csvText);
  const header = rows[0].map(h => h.trim());
  const dataRows = rows.slice(1);
  console.log(`  CSV columns: ${header.length}`);
  console.log(`  CSV data rows: ${dataRows.length}`);

  // Map CSV rows to location objects
  const csvLocations = dataRows.map(row => {
    const obj = {};
    header.forEach((col, i) => {
      obj[col] = row[i] || null;
    });
    return obj;
  });

  // 3. Build CSV location objects matching existing JSON format
  console.log('[3/5] Converting CSV rows to location objects...');

  const JSON_FIELDS = [
    'open_hours', 'popular_times', 'reviews_per_rating', 'images',
    'complete_address', 'about', 'user_reviews', 'user_reviews_extended',
    'owner', 'reservations', 'order_online', 'menu'
  ];
  const NUMBER_FIELDS = ['review_count', 'review_rating', 'latitude', 'longitude', 'cid'];

  const parsedLocations = csvLocations.map(raw => {
    const loc = {};
    for (const [key, val] of Object.entries(raw)) {
      if (JSON_FIELDS.includes(key)) {
        loc[key] = tryParseJSON(val);
      } else if (NUMBER_FIELDS.includes(key)) {
        const num = parseFloat(val);
        loc[key] = isNaN(num) ? null : num;
      } else {
        loc[key] = val === '' ? null : val;
      }
    }
    return loc;
  });

  // 4. Match and merge
  console.log('[4/5] Matching and merging...');

  // Build lookup: existing restaurant names and location titles → index
  const existingByNormTitle = new Map(); // normalized title → restaurant index
  const existingByNormName = new Map();  // normalized restaurant_name → index

  existing.forEach((rest, idx) => {
    existingByNormName.set(normalize(rest.restaurant_name), idx);
    for (const loc of rest.locations) {
      existingByNormTitle.set(normalize(loc.title), idx);
    }
  });

  let updatedCount = 0;
  let newCount = 0;
  let skippedDupes = 0;
  const newRestaurants = [];

  for (const loc of parsedLocations) {
    const title = loc.title || '';
    const normTitle = normalize(title);

    // Try exact match on title
    let matchIdx = existingByNormTitle.get(normTitle);

    // Try matching against restaurant_name
    if (matchIdx === undefined) {
      matchIdx = existingByNormName.get(normTitle);
    }

    // Fuzzy match
    if (matchIdx === undefined) {
      let bestScore = 0;
      let bestIdx = -1;

      existing.forEach((rest, idx) => {
        const nameScore = similarity(title, rest.restaurant_name);
        if (nameScore > bestScore) {
          bestScore = nameScore;
          bestIdx = idx;
        }
        for (const existLoc of rest.locations) {
          const locScore = similarity(title, existLoc.title);
          if (locScore > bestScore) {
            bestScore = locScore;
            bestIdx = idx;
          }
        }
      });

      // Also check against already-added new restaurants
      newRestaurants.forEach((rest, i) => {
        const nameScore = similarity(title, rest.restaurant_name);
        if (nameScore > bestScore) {
          bestScore = nameScore;
          bestIdx = -(i + 1); // negative = new restaurant index
        }
      });

      if (bestScore >= 0.55) {
        matchIdx = bestIdx;
      }
    }

    if (matchIdx !== undefined && matchIdx >= 0) {
      // Check if this exact location already exists (by title or coords)
      const existingLocs = existing[matchIdx].locations;
      const isDupe = existingLocs.some(el => {
        if (normalize(el.title) === normTitle) return true;
        if (el.latitude && loc.latitude && el.longitude && loc.longitude) {
          return Math.abs(el.latitude - loc.latitude) < 0.0001 &&
                 Math.abs(el.longitude - loc.longitude) < 0.0001;
        }
        return false;
      });

      if (isDupe) {
        // Update the existing location with fresh data (coords, reviews, etc.)
        const existLocIdx = existingLocs.findIndex(el =>
          normalize(el.title) === normTitle ||
          (el.latitude && loc.latitude && Math.abs(el.latitude - loc.latitude) < 0.0001 &&
           el.longitude && loc.longitude && Math.abs(el.longitude - loc.longitude) < 0.0001)
        );
        if (existLocIdx >= 0) {
          // Merge: CSV data overwrites where it has real values
          for (const [k, v] of Object.entries(loc)) {
            if (v !== null && v !== '' && v !== undefined) {
              existingLocs[existLocIdx][k] = v;
            }
          }
        }
        skippedDupes++;
      } else {
        existingLocs.push(loc);
        updatedCount++;
      }
    } else if (matchIdx !== undefined && matchIdx < 0) {
      // Matched a new restaurant we already created
      const newIdx = -(matchIdx + 1);
      newRestaurants[newIdx].locations.push(loc);
      skippedDupes++;
    } else {
      // Brand new restaurant
      const newRest = {
        restaurant_name: title
          .replace(/\s*-\s*(Borrowdale|Sam Levy|Avondale|Harare|Mount Pleasant|Chisipite|Eastlea|Highlands|Msasa|Greystone|Belgravia|CBD|Greendale|Mbare|Newlands|Ballantyne|Mandara|Braeside|Mabelreign|Hatfield|Waterfalls|Westgate|The Avenues|Emerald Hill|Marlborough|Warren Park|Milton Park).*$/i, '')
          .replace(/\s*\(.*?\)\s*$/, '')
          .trim(),
        locations: [loc],
        menu_structured: [],
        menu_raw: ''
      };
      newRestaurants.push(newRest);
      existingByNormTitle.set(normTitle, -(newRestaurants.length)); // track for future matches
      newCount++;
    }
  }

  // Merge new restaurants and also group them by similar names
  const groupedNew = [];
  const newUsed = new Set();

  for (let i = 0; i < newRestaurants.length; i++) {
    if (newUsed.has(i)) continue;
    const group = newRestaurants[i];
    newUsed.add(i);

    for (let j = i + 1; j < newRestaurants.length; j++) {
      if (newUsed.has(j)) continue;
      if (similarity(group.restaurant_name, newRestaurants[j].restaurant_name) >= 0.55) {
        group.locations.push(...newRestaurants[j].locations);
        newUsed.add(j);
      }
    }
    groupedNew.push(group);
  }

  const merged = [...existing, ...groupedNew];

  console.log(`  Existing locations updated/refreshed: ${skippedDupes}`);
  console.log(`  New locations added to existing restaurants: ${updatedCount}`);
  console.log(`  Brand new restaurants added: ${groupedNew.length}`);
  console.log(`  Total restaurants now: ${merged.length}`);

  // 5. Write output
  console.log('[5/5] Writing merged data...');
  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(merged, null, 2), 'utf-8');
  console.log(`  Written to ${OUTPUT_PATH}`);

  // Summary
  console.log('\n=== MERGE SUMMARY ===');
  console.log(`Before: ${existing.length} restaurants`);
  console.log(`CSV rows processed: ${parsedLocations.length}`);
  console.log(`After: ${merged.length} restaurants`);

  // Count locations with coords
  let withCoords = 0;
  let totalLocs = 0;
  for (const r of merged) {
    for (const l of r.locations) {
      totalLocs++;
      if (l.latitude && l.longitude) withCoords++;
    }
  }
  console.log(`Total locations: ${totalLocs} (${withCoords} with coords)`);

  // List new restaurants
  if (groupedNew.length > 0) {
    console.log('\nNew restaurants:');
    groupedNew.forEach((r, i) => {
      console.log(`  ${i + 1}. ${r.restaurant_name} (${r.locations.length} location(s))`);
    });
  }
}

main();
