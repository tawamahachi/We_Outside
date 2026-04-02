const fs = require('fs');

async function main() {
  try {
    const sbUrl = 'https://jtyqoqyrfujwmiefbhba.supabase.co';
    const sbKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp0eXFvcXlyZnVqd21pZWZiaGJhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMwOTA4NzYsImV4cCI6MjA4ODY2Njg3Nn0.t7pwC2VwesLUrW7OEg3m-5CATD7Bd5aLkRzG1FXMV_0';

    const res = await fetch(`${sbUrl}/rest/v1/restaurants?select=id,name`, {
      headers: {
        'apikey': sbKey,
        'Authorization': `Bearer ${sbKey}`
      }
    });
    
    const dbRestaurants = await res.json();
    const dbNames = dbRestaurants.map(r => r.name.toLowerCase().trim());

    const csvData = fs.readFileSync('munchlist.csv', 'utf8');
    const lines = csvData.split('\n');
    const csvNames = new Set();
    
    // Skip header
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      
      let cols = [];
      let cur = '';
      let inQuote = false;
      for (let c = 0; c < line.length; c++) {
        const ch = line[c];
        if (ch === '"') { inQuote = !inQuote; }
        else if (ch === ',' && !inQuote) { cols.push(cur); cur = ''; }
        else { cur += ch; }
      }
      cols.push(cur);
      
      if (cols.length >= 3) {
        csvNames.add(cols[0].trim().toLowerCase());
      }
    }

    const unmapped = [];
    for (const name of csvNames) {
      if (!dbNames.includes(name)) {
        unmapped.push(name);
      }
    }

    console.log(`Total DB restaurants: ${dbRestaurants.length}`);
    console.log(`Total unique CSV restaurants: ${csvNames.size}`);
    console.log(`Restaurants in CSV not matched in DB: ${unmapped.length}`);
    if (unmapped.length > 0) {
      console.log('Unmatched names:');
      unmapped.forEach(n => console.log(` - ${n}`));
    }
  } catch(e) {
    console.error(e);
  }
}

main();
