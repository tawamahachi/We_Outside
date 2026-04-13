/**
 * Auto-generated Supabase database types.
 *
 * In production, generate this with:
 *   npx supabase gen types typescript --project-id YOUR_PROJECT_ID > lib/database.types.ts
 *
 * This file provides the type-safe shape for all tables, views, and functions.
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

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
        Relationships: [];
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
        Update: Partial<Database["public"]["Tables"]["locations"]["Insert"]>;
        Relationships: [];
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
        Update: Partial<
          Database["public"]["Tables"]["menu_categories"]["Insert"]
        >;
        Relationships: [];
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
        Update: Partial<Database["public"]["Tables"]["menu_items"]["Insert"]>;
        Relationships: [];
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
        Update: Partial<Database["public"]["Tables"]["open_hours"]["Insert"]>;
        Relationships: [];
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
        Update: Partial<
          Database["public"]["Tables"]["popular_times"]["Insert"]
        >;
        Relationships: [];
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
        Update: Partial<Database["public"]["Tables"]["reviews"]["Insert"]>;
        Relationships: [];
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
        Update: Partial<Database["public"]["Tables"]["submissions"]["Insert"]>;
        Relationships: [];
      };
      push_tokens: {
        Row: {
          id: string;
          user_id: string;
          token: string;
          platform: string;
          prefs: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          token: string;
          platform: string;
          prefs?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["push_tokens"]["Insert"]>;
        Relationships: [];
      };
      user_public_profiles: {
        Row: {
          id: string;
          username: string | null;
          full_name: string | null;
          avatar_url: string | null;
          city: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          username?: string | null;
          full_name?: string | null;
          avatar_url?: string | null;
          city?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<
          Database["public"]["Tables"]["user_public_profiles"]["Insert"]
        >;
        Relationships: [];
      };
      user_saved_spots: {
        Row: {
          id: string;
          user_id: string;
          restaurant_id: string;
          saved_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          restaurant_id: string;
          saved_at?: string;
        };
        Update: Partial<
          Database["public"]["Tables"]["user_saved_spots"]["Insert"]
        >;
        Relationships: [];
      };
      user_xp_events: {
        Row: {
          id: string;
          user_id: string;
          event_type: string;
          source_key: string;
          points: number;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          event_type: string;
          source_key: string;
          points: number;
          metadata?: Json;
          created_at?: string;
        };
        Update: Partial<
          Database["public"]["Tables"]["user_xp_events"]["Insert"]
        >;
        Relationships: [];
      };
      user_badges: {
        Row: {
          id: string;
          user_id: string;
          badge_key: string;
          badge_name: string;
          description: string;
          metadata: Json;
          awarded_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          badge_key: string;
          badge_name: string;
          description: string;
          metadata?: Json;
          awarded_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["user_badges"]["Insert"]>;
        Relationships: [];
      };
      user_reviews: {
        Row: {
          id: string;
          restaurant_id: string;
          user_id: string;
          rating: number;
          body: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          restaurant_id: string;
          user_id: string;
          rating: number;
          body?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["user_reviews"]["Insert"]>;
        Relationships: [];
      };
      user_visits: {
        Row: {
          id: string;
          user_id: string | null;
          restaurant_id: string | null;
          visit_date: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string | null;
          restaurant_id?: string | null;
          visit_date?: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["user_visits"]["Insert"]>;
        Relationships: [];
      };
      user_transactions: {
        Row: {
          id: string;
          user_id: string | null;
          restaurant_id: string | null;
          amount: number;
          transaction_date: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string | null;
          restaurant_id?: string | null;
          amount: number;
          transaction_date?: string;
          created_at?: string;
        };
        Update: Partial<
          Database["public"]["Tables"]["user_transactions"]["Insert"]
        >;
        Relationships: [];
      };
      saved_plans: {
        Row: {
          id: string;
          user_id: string;
          title: string;
          budget: number;
          vibe: string | null;
          location: string | null;
          transport: string | null;
          people: number;
          stops: number;
          cuisine: string | null;
          total_estimated_spend: number;
          share_token: string;
          plan_data: Json;
          input_params: Json;
          completed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          title: string;
          budget: number;
          vibe?: string | null;
          location?: string | null;
          transport?: string | null;
          people: number;
          stops: number;
          cuisine?: string | null;
          total_estimated_spend: number;
          share_token?: string;
          plan_data: Json;
          input_params: Json;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["saved_plans"]["Insert"]>;
        Relationships: [];
      };
      plan_polls: {
        Row: {
          id: string;
          creator_id: string;
          title: string;
          question: string;
          share_token: string;
          options: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          creator_id: string;
          title: string;
          question: string;
          share_token?: string;
          options: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["plan_polls"]["Insert"]>;
        Relationships: [];
      };
      plan_poll_votes: {
        Row: {
          id: string;
          poll_id: string;
          option_index: number;
          voter_name: string | null;
          voter_token: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          poll_id: string;
          option_index: number;
          voter_name?: string | null;
          voter_token: string;
          created_at?: string;
        };
        Update: Partial<
          Database["public"]["Tables"]["plan_poll_votes"]["Insert"]
        >;
        Relationships: [];
      };
      restaurant_photos: {
        Row: {
          id: string;
          restaurant_id: string;
          location_id: string | null;
          user_id: string;
          image_url: string;
          storage_path: string;
          caption: string | null;
          kind: string;
          menu_item_name: string | null;
          status: string;
          created_at: string;
          moderated_at: string | null;
        };
        Insert: {
          id?: string;
          restaurant_id: string;
          location_id?: string | null;
          user_id: string;
          image_url: string;
          storage_path: string;
          caption?: string | null;
          kind?: string;
          menu_item_name?: string | null;
          status?: string;
          created_at?: string;
          moderated_at?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["restaurant_photos"]["Insert"]
        >;
        Relationships: [];
      };
      app_admins: {
        Row: {
          user_id: string;
          role: string;
          created_at: string;
        };
        Insert: {
          user_id: string;
          role?: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["app_admins"]["Insert"]>;
        Relationships: [];
      };
      occupancy_report_logs: {
        Row: {
          id: string;
          user_id: string;
          location_id: string;
          day_of_week: number;
          hour: number;
          busyness_pct: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          location_id: string;
          day_of_week: number;
          hour: number;
          busyness_pct: number;
          created_at?: string;
        };
        Update: Partial<
          Database["public"]["Tables"]["occupancy_report_logs"]["Insert"]
        >;
        Relationships: [];
      };
      user_subscriptions: {
        Row: {
          id: string;
          user_id: string;
          tier: string;
          status: string;
          billing_cycle: string;
          payment_method: string | null;
          amount_usd: number;
          currency: string;
          started_at: string;
          current_period_end: string | null;
          cancelled_at: string | null;
          metadata: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          tier?: string;
          status?: string;
          billing_cycle?: string;
          payment_method?: string | null;
          amount_usd?: number;
          currency?: string;
          started_at?: string;
          current_period_end?: string | null;
          cancelled_at?: string | null;
          metadata?: Json;
        };
        Update: Partial<
          Database["public"]["Tables"]["user_subscriptions"]["Insert"]
        >;
        Relationships: [];
      };
      credit_packs: {
        Row: {
          id: string;
          user_id: string;
          pack_type: string;
          total_credits: number;
          remaining_credits: number;
          price_usd: number;
          purchased_at: string;
          expires_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          pack_type: string;
          total_credits: number;
          remaining_credits: number;
          price_usd: number;
          purchased_at?: string;
          expires_at?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["credit_packs"]["Insert"]
        >;
        Relationships: [];
      };
      venue_subscriptions: {
        Row: {
          id: string;
          user_id: string;
          restaurant_id: string;
          tier: string;
          status: string;
          billing_cycle: string;
          payment_method: string | null;
          amount_usd: number;
          features: Json;
          started_at: string;
          current_period_end: string | null;
          cancelled_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          restaurant_id: string;
          tier: string;
          status?: string;
          billing_cycle?: string;
          payment_method?: string | null;
          amount_usd?: number;
          features?: Json;
          started_at?: string;
          current_period_end?: string | null;
          cancelled_at?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["venue_subscriptions"]["Insert"]
        >;
        Relationships: [];
      };
      ai_plan_usage: {
        Row: {
          id: string;
          user_id: string;
          month_key: string;
          plan_count: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          month_key: string;
          plan_count?: number;
        };
        Update: Partial<
          Database["public"]["Tables"]["ai_plan_usage"]["Insert"]
        >;
        Relationships: [];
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
        Relationships: [];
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
        Relationships: [];
      };
    };
    Functions: {
      check_and_increment_ai_rate_limit: {
        Args: {
          subject_key_input: string;
          max_requests?: number;
          window_seconds?: number;
        };
        Returns: {
          allowed: boolean;
          request_count: number;
          reset_at: string;
        }[];
      };
      get_monthly_leaderboard: {
        Args: { limit_count?: number };
        Returns: {
          rank: number;
          user_id: string;
          full_name: string;
          username: string | null;
          avatar_url: string | null;
          xp: number;
          visits: number;
          badges: number;
        }[];
      };
      get_shared_plan: {
        Args: { share_token_input: string };
        Returns: Database["public"]["Tables"]["saved_plans"]["Row"][];
      };
      get_shared_poll: {
        Args: { share_token_input: string };
        Returns: Database["public"]["Tables"]["plan_polls"]["Row"][];
      };
      is_app_admin: {
        Args: { check_user_id?: string };
        Returns: boolean;
      };
      submit_popularity_report: {
        Args: {
          location_id_input: string;
          day_of_week_input: number;
          hour_input: number;
          busyness_pct_input: number;
        };
        Returns: Database["public"]["Tables"]["popular_times"]["Row"];
      };
      get_user_subscription: {
        Args: { p_user_id: string };
        Returns: Json;
      };
      check_ai_plan_quota: {
        Args: { p_user_id: string };
        Returns: Json;
      };
      increment_ai_plan_usage: {
        Args: { p_user_id: string; p_source?: string };
        Returns: void;
      };
    };
    Enums: Record<string, never>;
  };
}
