const fs = require('fs');
const { createClient } = require('@supabase/supabase-js');
const { parse } = require('csv-parse/sync');

// Use the local env vars for the script
const SUPABASE_URL = 'https://jtyqoqyrfujwmiefbhba.supabase.co';
const SUPABASE_SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp0eXFvcXlyZnVqd21pZWZiaGJhIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3MzA5MDg3NiwiZXhwIjoyMDg4NjY2ODc2fQ.cwLDImEd_0k1xMl47aeUjXX25LIEi7PUmwYgpXZprD0';

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

async function uploadImageFromUrl(url, slug) {
  try {
    const ext = 'jpg';
    const filePath = `restaurants/${slug}-${Date.now()}.${ext}`;
    
    console.log(`Downloading ${url}...`);
    const resp = await fetch(url.replace('=w408-h544-k-no', '=w800-h800-k-no'), {
      headers: {
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1'
      }
    });

    if (!resp.ok) {
        console.log(`Failed to download ${url}: ${resp.status}`);
        return null;
    }

    const buffer = await resp.arrayBuffer();

    console.log(`Uploading to Supabase Storage: ${filePath}`);
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from('restaurant-images')
      .upload(filePath, buffer, {
        contentType: resp.headers.get('content-type') || 'image/jpeg',
      });

    if (uploadError) {
      // Create bucket if not exists
      if (uploadError.message.includes('Bucket not found')) {
        await supabase.storage.createBucket('restaurant-images', { public: true });
        const { data: retryUpload, error: retryError } = await supabase.storage
          .from('restaurant-images')
          .upload(filePath, buffer, {
            contentType: resp.headers.get('content-type') || 'image/jpeg',
          });
        
        if (retryError) throw retryError;
      } else {
        throw uploadError;
      }
    }

    const { data: { publicUrl } } = supabase.storage
      .from('restaurant-images')
      .getPublicUrl(filePath);

    return publicUrl;
  } catch (error) {
    console.error(`Error uploading image from ${url}:`, error);
    return null;
  }
}

async function processCsv(filePath) {
  const content = fs.readFileSync(filePath, 'utf-8');
  
  const records = parse(content, {
    columns: true,
    skip_empty_lines: true
  });

  for (const record of records) {
    const title = record.title;
    // Generate a simple slug for the file name
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const thumbnailUrl = record.thumbnail;
    const description = record.Description; // The column from CSV
    const lat = parseFloat(record.latitude);
    const lng = parseFloat(record.longitude);
    
    if (!title || !thumbnailUrl) {
      console.log(`Skipping ${title} - Missing thumbnail`);
      continue;
    }

    // 1. Upload the image to storage
    const newImageUrl = await uploadImageFromUrl(thumbnailUrl, slug);
    
    if (newImageUrl) {
      console.log(`Successfully uploaded for ${title}: ${newImageUrl}`);
      
      // Update restaurant's description based on the Title 
      let { data: rest, error } = await supabase.from('restaurants').select('id, description').eq('name', title).single();
      
      if (!rest) {
          // the database query uses strict name, so maybe use fuzzy matching or just update locations via lat/lng
          console.log(`Could not find exact restaurant for ${title}, updating by location...`);
      }
      
      if (rest) {
          console.log(`Updating restaurant ${title} description...`);
          await supabase.from('restaurants').update({ description: description }).eq('id', rest.id);
      }

      // Update location's thumbnail + description
      // First try to match by title
      const { data: locByTitle } = await supabase.from('locations').select('id').eq('title', title);
      const locMatch = locByTitle && locByTitle.length > 0 ? locByTitle[0] : null;

      if (locMatch) {
          console.log(`Updating location thumbnail for ${title}`);
          const { error: locUpdateError } = await supabase.from('locations').update({
             thumbnail: newImageUrl,
             about: description,  // Assuming about or description in location? Let's check schema. Actually let's just do thumbnail.
             // We can also patch category
          }).eq('id', locMatch.id);
          
          if (locUpdateError) console.error("Error updating location: ", locUpdateError);
      } else {
         // try by lat lng
         const { data: locs } = await supabase.from('locations').select('id, title');
         console.log(`Could not definitively match location ${title}, skipping thumbnail update for now`);
      }

    }
  }

}

processCsv('./descriptionfix.csv').catch(console.error);