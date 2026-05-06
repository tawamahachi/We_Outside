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

    if (!resp.ok) {
        return null;
    }

    const buffer = await resp.arrayBuffer();

    const { data: uploadData, error: uploadError } = await supabase.storage
      .from(BUCKET_NAME)
      .upload(filePath, buffer, {
        contentType: resp.headers.get('content-type') || 'image/jpeg',
      });

    if (uploadError) return null;

    const { data: { publicUrl } } = supabase.storage
      .from(BUCKET_NAME)
      .getPublicUrl(filePath);

    return publicUrl;
  } catch (error) {
    return null;
  }
}

async function processCsv(filePath) {
  const content = fs.readFileSync(filePath, 'utf-8');
  const records = parse(content, {
    columns: true,
    skip_empty_lines: true,
    relax_quotes: true,
    relax_column_count: true
  });

  console.log(`Loaded ${records.length} rows from ${filePath}. Starting import...`);

  for (const record of records) {
    const title = record.title || record.Title;
    if (!title) continue;

    console.log(`Processing: ${title}`);

    // Map fields
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 50);
    const description = record.description || record.Description || record.about || null;
    const phone = record.phone || null;
    const address = record.address || record.complete_address || null;
    const website = record.website || null;
    const category = Array.isArray(record.category) ? record.category.join(',') : (record.category || null);
    
    const lat = parseFloat(record.latitude);
    const lng = parseFloat(record.longitude);
    const review_count = parseInt(record.review_count) || null;
    const review_rating = parseFloat(record.review_rating) || null;

    // 1. Ensure Restaurant exists
    let restaurantId;
    const { data: restMatch } = await supabase
      .from('restaurants')
      .select('id')
      .ilike('name', `%${title}%`)
      .limit(1);

    if (restMatch && restMatch.length > 0) {
      restaurantId = restMatch[0].id;
    } else {
      console.log(`Creating missing restaurant: ${title}`);
      const { data: newRest, error: restErr } = await supabase
        .from('restaurants')
        .insert([{ 
          name: title,
          slug: slug,
          description: description
        }])
        .select('id')
        .single();
      
      if (restErr) {
        console.error("Failed to create restaurant:", restErr.message);
        continue;
      }
      restaurantId = newRest.id;
    }

    // 2. Upload thumbnail if possible
    let thumbnail = record.thumbnail;
    let actualThumbnail = null;
    if (thumbnail) {
      console.log(`Uploading thumbnail for ${title}...`);
      actualThumbnail = await uploadImageFromUrl(thumbnail, slug) || thumbnail; // fallback to original url if fails
    }

    // 3. Create or update location
    const { data: locMatch } = await supabase
      .from('locations')
      .select('id')
      .ilike('title', `%${title}%`)
      .limit(1);

    const locationData = {
      restaurant_id: restaurantId,
      title: title,
      address: address,
      latitude: isNaN(lat) ? null : lat,
      longitude: isNaN(lng) ? null : lng,
      phone: phone,
      website: website,
      thumbnail: actualThumbnail,
      review_count: review_count,
      review_rating: review_rating,
      about: description,
      place_id: record.place_id || null,
      google_maps_link: record.link || null,
      status: record.status || null,
      emails: record.emails || null,
      reservations: record.reservations || null,
    };

    if (locMatch && locMatch.length > 0) {
      // Update
      console.log(`Updating existing location: ${title}`);
      await supabase.from('locations').update(locationData).eq('id', locMatch[0].id);
    } else {
      // Insert
      console.log(`Inserting new location: ${title}`);
      const { error: locErr } = await supabase.from('locations').insert([locationData]);
      if (locErr) {
          console.error("Failed to insert location:", locErr.message);
      }
    }
  }
  console.log("Import complete.");
}

processCsv('./locationss.csv').catch(console.error);