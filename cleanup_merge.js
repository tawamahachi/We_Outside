#!/usr/bin/env node
/**
 * cleanup_merge.js — Post-merge cleanup:
 *  1. Remove the empty-name restaurant (all-null locations)
 *  2. Consolidate brand variants (Cafe Nush x4, Cafe De Paris x2, RocoMamas x2)
 *  3. Remove restaurants where ALL locations lack a title
 */

const fs = require('fs');
const path = require('path');

const JSON_PATH = path.join(__dirname, 'data', 'merged_harare_restaurants.json');
let data = JSON.parse(fs.readFileSync(JSON_PATH, 'utf-8'));

console.log(`Starting with ${data.length} restaurants`);

// 1. Remove entries with empty/null name and all-null locations
const before = data.length;
data = data.filter(r => {
  if (!r.restaurant_name || r.restaurant_name.trim() === '') {
    const hasAnyRealLoc = r.locations.some(l => l.title || l.latitude);
    if (!hasAnyRealLoc) {
      console.log(`  Removed empty-name entry with ${r.locations.length} null locations`);
      return false;
    }
  }
  return true;
});
console.log(`After removing empty entries: ${data.length} (removed ${before - data.length})`);

// 2. Consolidation rules: merge locations from multiple entries into one
const consolidations = [
  {
    target: 'Cafe Nush',
    patterns: [/cafe.nush|café.nush/i],
  },
  {
    target: 'Café de Paris',
    patterns: [/caf[eé]\s*de\s*paris/i],
  },
  {
    target: 'RocoMamas',
    patterns: [/rocomamas/i],
  },
  {
    target: 'The Cafe',
    patterns: [/^the\s*caf[eé]$/i],
  },
  {
    target: 'KONKE Restaurant and Bar',
    patterns: [/konke/i],
  },
];

for (const rule of consolidations) {
  const matchingIndices = [];
  data.forEach((r, i) => {
    if (rule.patterns.some(p => p.test(r.restaurant_name))) {
      matchingIndices.push(i);
    }
  });

  if (matchingIndices.length > 1) {
    // Keep the first, merge locations from the rest
    const primaryIdx = matchingIndices[0];
    const primary = data[primaryIdx];
    primary.restaurant_name = rule.target;

    for (let k = 1; k < matchingIndices.length; k++) {
      const donor = data[matchingIndices[k]];
      console.log(`  Merging "${donor.restaurant_name}" → "${rule.target}" (${donor.locations.length} locs)`);
      primary.locations.push(...donor.locations);
      // Merge menu data if the donor has any and primary doesn't    
      if (donor.menu_structured?.length && !primary.menu_structured?.length) {
        primary.menu_structured = donor.menu_structured;
        primary.menu_raw = donor.menu_raw;
      }
    }

    // Remove the donor entries (in reverse order to preserve indices)
    for (let k = matchingIndices.length - 1; k >= 1; k--) {
      data.splice(matchingIndices[k], 1);
    }

    console.log(`  "${rule.target}" now has ${primary.locations.length} location(s)`);
  }
}

console.log(`After consolidation: ${data.length} restaurants`);

// 3. Sort alphabetically
data.sort((a, b) => a.restaurant_name.localeCompare(b.restaurant_name, 'en', { sensitivity: 'base' }));

// 4. Stats
let totalLocs = 0, withCoords = 0, withMenu = 0;
for (const r of data) {
  for (const l of r.locations) {
    totalLocs++;
    if (l.latitude && l.longitude) withCoords++;
  }
  if (r.menu_structured?.length) withMenu++;
}

console.log(`\n=== FINAL STATS ===`);
console.log(`Restaurants: ${data.length}`);
console.log(`Total locations: ${totalLocs}`);
console.log(`Locations with coords: ${withCoords}`);
console.log(`Restaurants with menus: ${withMenu}`);
console.log(`Restaurants without menus: ${data.length - withMenu}`);

// Write
fs.writeFileSync(JSON_PATH, JSON.stringify(data, null, 2), 'utf-8');
console.log(`\nWritten to ${JSON_PATH}`);
