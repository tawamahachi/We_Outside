const fs = require('fs');
const { createClient } = require('@supabase/supabase-js');
const { parse } = require('csv-parse/sync');

// Use the local env vars for the script
const SUPABASE_URL = 'https://jtyqoqyrfujwmiefbhba.supabase.co';
const SUPABASE_SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp0eXFvcXlyZnVqd21pZWZiaGJhIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3MzA5MDg3NiwiZXhwIjoyMDg4NjY2ODc2fQ.cwLDImEd_0k1xMl47aeUjXX25LIEi7PUmwYgpXZprD0';

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

const BUCKET_NAME = 'restaurant-images';

async function uploadImageFromUrl(url, slug) {
  try {
    if (!url) return null;
    const ext = 'jpg';
    const filePath = `${slug}-${Date.now()}.${ext}`;
    
    // Attempt larger size
    const targetUrl = url.replace('=w408-h544-k-no', '=w800-h800-k-no');
    
    const resp = await fetch(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
      }
    });

    if (!resp.ok) return null;

    const buffer = await resp.arrayBuffer();

    const { data, error } = await supabase.storage
      .from(BUCKET_NAME)
      .upload(filePath, buffer, {
        contentType: resp.headers.get('content-type') || 'image/jpeg',
      });

    if (error) return null;

    return supabase.storage.from(BUCKET_NAME).getPublicUrl(filePath).data.publicUrl;
  } catch (error) {
    return null;
  }
}

async function fixKelly() {
  const content = fs.readFileSync('./locationss.csv', 'utf-8');
  const records = parse(content, { columns: true, skip_empty_lines: true, relax_quotes: true, relax_column_count: true });

  const kelly = records.find(r => r.title.includes('Kelly'));
  if (!kelly) return;

  const title = kelly.title;
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 50);

  // Find the exact existing restaurant 'Kelly's Kuttings'
  const { data: existing } = await supabase.from('restaurants').select('id, name').ilike('name', "%Kelly's Kuttings%");
  if (!existing || existing.length === 0) {
      console.log("Could not find Kelly's Restaurant in DB.");
      return;
  }
  const restaurantId = existing[0].id;

  console.log(`Found Kelly's Kuttings (${restaurantId}). Uploading image...`);
  let actualThumbnail = await uploadImageFromUrl(kelly.thumbnail, slug) || kelly.thumbnail;

  console.log(`Inserting location for ${title}...`);
  const locationData = {
    restaurant_id: restaurantId,
    title: title,
    address: kelly.address || kelly.complete_address || null,
    latitude: parseFloat(kelly.latitude) || null,
    longitude: parseFloat(kelly.longitude) || null,
    phone: kelly.phone || null,
    website: kelly.website || null,
    thumbnail: actualThumbnail,
    about: kelly.description || kelly.about || null,
    place_id: kelly.place_id || null,
    google_maps_link: kelly.link || null,
    status: kelly.status || null,
  };

  const { error: locErr } = await supabase.from('locations').insert([locationData]);
  if (locErr) console.error("Failed to insert location:", locErr.message);
  else console.log("Done fixing Kelly's Kuttings!");
}

fixKelly().catch(console.error);