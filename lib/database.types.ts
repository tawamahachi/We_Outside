/**
 * Auto-generated Supabase database types.
 * 
 * In production, generate this with:
 *   npx supabase gen types typescript --project-id YOUR_PROJECT_ID > lib/database.types.ts
 *
 * This file provides the type-safe shape for all tables, views, and functions.
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export interface Database {
  public: {
    Tables: {
      restaurants: {
        Row: {
          id: string;
          name: string;
          slug: string;
          description: string | null;
          price_range: string | null;
          menu_raw: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          slug: string;
          description?: string | null;
          price_range?: string | null;
          menu_raw?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          slug?: string;
          description?: string | null;
          price_range?: string | null;
          menu_raw?: string;
          updated_at?: string;
        };
      };
      locations: {
        Row: {
          id: string;
          restaurant_id: string;
          title: string | null;
          address: string | null;
          latitude: number | null;
          longitude: number | null;
          category: string | null;
          phone: string | null;
          website: string | null;
          status: string;
          place_id: string | null;
          google_cid: string | null;
          google_maps_link: string | null;
          thumbnail: string | null;
          timezone: string;
          review_count: number;
          review_rating: number | null;
          plus_code: string | null;
          images: Json;
          about: Json;
          owner: Json | null;
          complete_address: Json | null;
          reservations: Json | null;
          order_online: Json | null;
          emails: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          restaurant_id: string;
          title?: string | null;
          address?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          category?: string | null;
          phone?: string | null;
          website?: string | null;
          status?: string;
          place_id?: string | null;
          google_cid?: string | null;
          google_maps_link?: string | null;
          thumbnail?: string | null;
          timezone?: string;
          review_count?: number;
          review_rating?: number | null;
          plus_code?: string | null;
          images?: Json;
          about?: Json;
          owner?: Json | null;
          complete_address?: Json | null;
          reservations?: Json | null;
          order_online?: Json | null;
          emails?: string | null;
        };
        Update: Partial<Database['public']['Tables']['locations']['Insert']>;
      };
      menu_categories: {
        Row: {
          id: string;
          restaurant_id: string;
          name: string;
          sort_order: number;
          source: string;
        };
        Insert: {
          id?: string;
          restaurant_id: string;
          name: string;
          sort_order?: number;
          source?: string;
        };
        Update: Partial<Database['public']['Tables']['menu_categories']['Insert']>;
      };
      menu_items: {
        Row: {
          id: string;
          category_id: string;
          restaurant_id: string;
          name: string;
          price: number | null;
          description: string;
          item_type: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          category_id: string;
          restaurant_id: string;
          name: string;
          price?: number | null;
          description?: string;
          item_type?: string;
        };
        Update: Partial<Database['public']['Tables']['menu_items']['Insert']>;
      };
      open_hours: {
        Row: {
          id: string;
          location_id: string;
          day_of_week: number;
          time_ranges: string[];
        };
        Insert: {
          id?: string;
          location_id: string;
          day_of_week: number;
          time_ranges?: string[];
        };
        Update: Partial<Database['public']['Tables']['open_hours']['Insert']>;
      };
      popular_times: {
        Row: {
          id: string;
          location_id: string;
          day_of_week: number;
          hour: number;
          busyness_pct: number;
        };
        Insert: {
          id?: string;
          location_id: string;
          day_of_week: number;
          hour: number;
          busyness_pct?: number;
        };
        Update: Partial<Database['public']['Tables']['popular_times']['Insert']>;
      };
      reviews: {
        Row: {
          id: string;
          location_id: string;
          author_name: string | null;
          rating: number | null;
          description: string | null;
          review_date: string | null;
          profile_picture: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          location_id: string;
          author_name?: string | null;
          rating?: number | null;
          description?: string | null;
          review_date?: string | null;
          profile_picture?: string | null;
        };
        Update: Partial<Database['public']['Tables']['reviews']['Insert']>;
      };
      submissions: {
        Row: {
          id: string;
          name: string;
          address: string | null;
          category: string | null;
          image_url: string | null;
          source: string;
          menu_data: Json | null;
          status: string;
          submitted_at: string;
          reviewed_at: string | null;
        };
        Insert: {
          id?: string;
          name: string;
          address?: string | null;
          category?: string | null;
          image_url?: string | null;
          source?: string;
          menu_data?: Json | null;
          status?: string;
        };
        Update: Partial<Database['public']['Tables']['submissions']['Insert']>;
      };
    };
    Views: {
      restaurant_list_view: {
        Row: {
          id: string;
          name: string;
          slug: string;
          description: string | null;
          price_range: string | null;
          location: string | null;
          category: string | null;
          rating: number | null;
          review_count: number | null;
          image: string | null;
          latitude: number | null;
          longitude: number | null;
          about: Json | null;
          cost_per_person: number;
          price_level: string;
          trending: boolean;
          menu_item_count: number;
          created_at: string;
          updated_at: string;
        };
      };
      map_locations_view: {
        Row: {
          id: string;
          restaurant_name: string;
          slug: string;
          title: string | null;
          latitude: number;
          longitude: number;
          category: string | null;
          review_rating: number | null;
          price_level: string;
        };
      };
    };
    Functions: Record<string, never>;
    Enums: Record<string, never>;
  };
}
