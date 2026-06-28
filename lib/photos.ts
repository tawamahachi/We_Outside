import { supabase } from "./supabase";
import { getStorageImageUrl } from "./image";

export interface RestaurantPhoto {
  id: string;
  restaurant_id: string;
  location_id: string | null;
  user_id: string;
  image_url: string;
  storage_path: string;
  caption: string | null;
  kind: "ambiance" | "dish" | "hero";
  menu_item_name: string | null;
  status: "pending" | "approved" | "rejected";
  created_at: string;
  moderated_at: string | null;
  restaurants?: { name: string; slug: string } | null;
}

function withOptimizedImage(photo: RestaurantPhoto): RestaurantPhoto {
  if (!photo.storage_path) return photo;

  return {
    ...photo,
    image_url: getStorageImageUrl("restaurant-photos", photo.storage_path, {
      width: 1600,
      quality: 80,
      resize: "cover",
    }),
  };
}

function getFileExtension(uri: string, mimeType?: string | null): string {
  const fromUri = uri.split(".").pop()?.toLowerCase();
  if (fromUri && fromUri.length <= 5) return fromUri;

  if (mimeType?.includes("/")) {
    return mimeType.split("/")[1].toLowerCase();
  }

  return "jpg";
}

async function getCurrentUserId(): Promise<string> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    throw new Error("Sign in to upload photos.");
  }
  return user.id;
}

export async function getRestaurantPhotos(
  restaurantId: string,
): Promise<RestaurantPhoto[]> {
  const { data, error } = await supabase
    .from("restaurant_photos")
    .select("*")
    .eq("restaurant_id", restaurantId)
    .eq("status", "approved")
    .order("created_at", { ascending: false })
    .limit(24);

  if (error || !data) {
    throw new Error(error?.message ?? "Failed to load restaurant photos.");
  }

  return (data as RestaurantPhoto[]).map(withOptimizedImage);
}

export async function listPendingRestaurantPhotos(): Promise<
  RestaurantPhoto[]
> {
  const { data, error } = await supabase
    .from("restaurant_photos")
    .select("*")
    .eq("status", "pending")
    .order("created_at", { ascending: true });

  if (error || !data) {
    throw new Error(error?.message ?? "Failed to load pending photos.");
  }

  const restaurantIds = Array.from(
    new Set(data.map((photo) => photo.restaurant_id).filter(Boolean)),
  );

  const { data: restaurants } = restaurantIds.length
    ? await supabase
        .from("restaurants")
        .select("id, name, slug")
        .in("id", restaurantIds)
    : { data: [] };

  const restaurantMap = new Map(
    (restaurants ?? []).map((restaurant) => [
      restaurant.id,
      { name: restaurant.name, slug: restaurant.slug },
    ]),
  );

  return data.map((photo) =>
    withOptimizedImage({
      ...(photo as RestaurantPhoto),
      restaurants: restaurantMap.get(photo.restaurant_id) ?? null,
    }),
  );
}

export async function uploadRestaurantPhoto(params: {
  restaurantId: string;
  locationId?: string | null;
  uri: string;
  mimeType?: string | null;
  caption?: string;
  kind?: "ambiance" | "dish" | "hero";
  menuItemName?: string;
}): Promise<RestaurantPhoto> {
  const userId = await getCurrentUserId();
  const extension = getFileExtension(params.uri, params.mimeType);
  const storagePath = `${params.restaurantId}/${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${extension}`;

  const response = await fetch(params.uri);
  const blob = await response.blob();

  const upload = await supabase.storage
    .from("restaurant-photos")
    .upload(storagePath, blob, {
      contentType: params.mimeType ?? blob.type ?? `image/${extension}`,
      upsert: false,
    });

  if (upload.error) {
    throw new Error(upload.error.message ?? "Failed to upload photo.");
  }

  const publicUrl = getStorageImageUrl("restaurant-photos", storagePath, {
    width: 1600,
    quality: 80,
    resize: "cover",
  });

  const { data, error } = await supabase
    .from("restaurant_photos")
    .insert({
      restaurant_id: params.restaurantId,
      location_id: params.locationId ?? null,
      user_id: userId,
      image_url: publicUrl,
      storage_path: storagePath,
      caption: params.caption?.trim() || null,
      kind: params.kind ?? "ambiance",
      menu_item_name: params.menuItemName?.trim() || null,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "Failed to save photo metadata.");
  }

  return withOptimizedImage(data as RestaurantPhoto);
}

export async function moderateRestaurantPhoto(
  photoId: string,
  status: "approved" | "rejected",
): Promise<void> {
  const { error } = await supabase
    .from("restaurant_photos")
    .update({
      status,
      moderated_at: new Date().toISOString(),
    })
    .eq("id", photoId);

  if (error) {
    throw new Error(error.message ?? "Failed to update photo status.");
  }
}

/**
 * Admin upload: uploads a photo and immediately approves it so it skips the
 * moderation queue and appears publicly straight away. Reuses uploadRestaurantPhoto
 * (which inserts as "pending") + moderateRestaurantPhoto. A "hero" photo becomes the
 * venue's cover — it leads the detail-page hero carousel and (via the cover column on
 * restaurant_list_view) replaces the home/discover card thumbnail.
 */
export async function adminUploadRestaurantPhoto(params: {
  restaurantId: string;
  locationId?: string | null;
  uri: string;
  mimeType?: string | null;
  caption?: string;
  kind?: "ambiance" | "dish" | "hero";
  menuItemName?: string;
}): Promise<RestaurantPhoto> {
  const photo = await uploadRestaurantPhoto(params);
  await moderateRestaurantPhoto(photo.id, "approved");
  return { ...photo, status: "approved", moderated_at: new Date().toISOString() };
}

/**
 * Delete a restaurant photo: removes both the storage object and the metadata row.
 * Both deletes are permitted to authenticated users by the existing RLS policies.
 */
export async function deleteRestaurantPhoto(
  photoId: string,
  storagePath: string,
): Promise<void> {
  if (storagePath) {
    await supabase.storage.from("restaurant-photos").remove([storagePath]);
  }

  const { error } = await supabase
    .from("restaurant_photos")
    .delete()
    .eq("id", photoId);

  if (error) {
    throw new Error(error.message ?? "Failed to delete photo.");
  }
}
