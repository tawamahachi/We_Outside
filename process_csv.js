const fs = require('fs');
const { createClient } = require('@supabase/supabase-js');
const { parse } = require('csv-parse/sync');
const path = require('path');

const SUPABASE_URL = 'https://jtyqoqyrfujwmiefbhba.supabase.co';
const SUPABASE_SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp0eXFvcXlyZnVqd21pZWZiaGJhIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3MzA5MDg3NiwiZXhwIjoyMDg4NjY2ODc2fQ.cwLDImEd_0k1xMl47aeUjXX25LIEi7PUmwYgpXZprD0';

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
const BUCKET_NAME = 'restaurant-images';

async function createBucketIfNotExists() {
  const { data, error } = await supabase.storage.getBucket(BUCKET_NAME);
  if (error && error.message.includes('Bucket not found')) {
    console.log(`Creating bucket ${BUCKET_NAME}...`);
    await supabase.storage.createBucket(BUCKET_NAME, { public: true });
  } else if (error) {
    console.error('Error checking bucket:', error);
  }
}

async function uploadImageFromUrl(url, slug) {
  try {
    const ext = 'jpg';
    const filePath = `${slug}-${Date.now()}.${ext}`;
    
    // Convert thumbnail to larger size
    const targetUrl = url.replace('=w408-h544-k-no', '=w800-h800-k-no');
    
    const resp = await fetch(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1'
      }
    });

    if (!resp.ok) {
        console.error(`Failed to download ${url}: ${resp.status}`);
        return null;
    }

    const buffer = await resp.arrayBuffer();

    const { data: uploadData, error: uploadError } = await supabase.storage
      .from(BUCKET_NAME)
      .upload(filePath, buffer, {
        contentType: resp.headers.get('content-type') || 'image/jpeg',
      });

    if (uploadError) {
      throw uploadError;
    }

    const { data: { publicUrl } } = supabase.storage
      .from(BUCKET_NAME)
      .getPublicUrl(filePath);

    return publicUrl;
  } catch (error) {
    console.error(`Error uploading image from ${url}:`, error.message);
    return null;
  }
}

async function processCsv(filePath) {
  await createBucketIfNotExists();

  const content = fs.readFileSync(filePath, 'utf-8');
  const records = parse(content, {
    columns: true,
    skip_empty_lines: true,
    relax_quotes: true,
    relax_column_count: true
  });

  console.log(`Loaded ${records.length} rows from CSV`);

  for (const record of records) {
    const title = record.title || record.Title;
    if (!title) continue;

    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 50);
    const thumbnailUrl = record.thumbnail;
    const description = record.Description;

    if (!thumbnailUrl) {
      console.log(`Skipping ${title} - Missing thumbnail URL`);
      continue;
    }

    console.log(`Processing ${title}...`);

    const newImageUrl = await uploadImageFromUrl(thumbnailUrl, slug);
    if (!newImageUrl) continue;

    console.log(`Uploaded image: ${newImageUrl}`);

    // 1. Update matching restaurant
    const { data: restList } = await supabase
      .from('restaurants')
      .select('id, name')
      .ilike('name', `%${title}%`)
      .limit(1);

    if (restList && restList.length > 0) {
      const rest = restList[0];
      console.log(`Updating restaurant: ${rest.name}`);
      const { error: restUpdateError } = await supabase
        .from('restaurants')
        .update({ description: description })
        .eq('id', rest.id);
      
      if (restUpdateError) console.error("Error updating restaurant:", restUpdateError.message);
    } else {
      console.log(`No direct match in 'restaurants' for ${title}`);
    }

    // 2. Update matching location
    const { data: locList } = await supabase
      .from('locations')
      .select('id, title')
      .ilike('title', `%${title}%`)
      .limit(1);

    if (locList && locList.length > 0) {
      const locMatch = locList[0];
      console.log(`Updating location: ${locMatch.title}`);
      const { error: locUpdateError } = await supabase
        .from('locations')
        .update({
          thumbnail: newImageUrl,
          about: description
        })
        .eq('id', locMatch.id);
      
      if (locUpdateError) console.error("Error updating location:", locUpdateError.message);
    } else {
      console.log(`No direct match in 'locations' for ${title}`);
    }
    
    console.log('---');
  }

  console.log('Done!');
}

processCsv('./descriptionfix.csv').catch(console.error);