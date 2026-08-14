export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      ai_content_reports: {
        Row: {
          content: string
          created_at: string
          id: string
          reason: string | null
          surface: string
          user_id: string
        }
        Insert: {
          content: string
          created_at?: string
          id?: string
          reason?: string | null
          surface: string
          user_id?: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          reason?: string | null
          surface?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_plan_usage: {
        Row: {
          created_at: string | null
          id: string
          month_key: string
          plan_count: number
          updated_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          month_key: string
          plan_count?: number
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          month_key?: string
          plan_count?: number
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      ai_plans_cache: {
        Row: {
          action: string
          cache_key: string
          created_at: string
          id: string
          response_data: Json
        }
        Insert: {
          action: string
          cache_key: string
          created_at?: string
          id?: string
          response_data: Json
        }
        Update: {
          action?: string
          cache_key?: string
          created_at?: string
          id?: string
          response_data?: Json
        }
        Relationships: []
      }
      ai_rate_limits: {
        Row: {
          last_request_at: string
          request_count: number
          subject_key: string
          window_start: string
        }
        Insert: {
          last_request_at?: string
          request_count?: number
          subject_key: string
          window_start: string
        }
        Update: {
          last_request_at?: string
          request_count?: number
          subject_key?: string
          window_start?: string
        }
        Relationships: []
      }
      app_admins: {
        Row: {
          created_at: string
          invited_at: string | null
          invited_by: string | null
          role: string
          user_id: string
        }
        Insert: {
          created_at?: string
          invited_at?: string | null
          invited_by?: string | null
          role?: string
          user_id: string
        }
        Update: {
          created_at?: string
          invited_at?: string | null
          invited_by?: string | null
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      credit_packs: {
        Row: {
          expires_at: string | null
          id: string
          pack_type: string
          price_usd: number
          purchased_at: string
          remaining_credits: number
          total_credits: number
          updated_at: string | null
          user_id: string
        }
        Insert: {
          expires_at?: string | null
          id?: string
          pack_type: string
          price_usd: number
          purchased_at?: string
          remaining_credits: number
          total_credits: number
          updated_at?: string | null
          user_id: string
        }
        Update: {
          expires_at?: string | null
          id?: string
          pack_type?: string
          price_usd?: number
          purchased_at?: string
          remaining_credits?: number
          total_credits?: number
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      custom_tags: {
        Row: {
          category: string | null
          created_at: string
          created_by: string | null
          id: string
          key: string
          label: string
          type: string
        }
        Insert: {
          category?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          key: string
          label: string
          type: string
        }
        Update: {
          category?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          key?: string
          label?: string
          type?: string
        }
        Relationships: []
      }
      locations: {
        Row: {
          about: Json | null
          address: string | null
          category: string | null
          complete_address: Json | null
          created_at: string | null
          emails: string | null
          google_cid: number | null
          google_maps_link: string | null
          id: string
          images: Json | null
          is_active: boolean
          latitude: number | null
          longitude: number | null
          order_online: Json | null
          owner: Json | null
          phone: string | null
          place_id: string | null
          plus_code: string | null
          reservations: Json | null
          restaurant_id: string
          review_count: number | null
          review_rating: number | null
          status: string | null
          thumbnail: string | null
          timezone: string | null
          title: string | null
          updated_at: string | null
          website: string | null
        }
        Insert: {
          about?: Json | null
          address?: string | null
          category?: string | null
          complete_address?: Json | null
          created_at?: string | null
          emails?: string | null
          google_cid?: number | null
          google_maps_link?: string | null
          id?: string
          images?: Json | null
          is_active?: boolean
          latitude?: number | null
          longitude?: number | null
          order_online?: Json | null
          owner?: Json | null
          phone?: string | null
          place_id?: string | null
          plus_code?: string | null
          reservations?: Json | null
          restaurant_id: string
          review_count?: number | null
          review_rating?: number | null
          status?: string | null
          thumbnail?: string | null
          timezone?: string | null
          title?: string | null
          updated_at?: string | null
          website?: string | null
        }
        Update: {
          about?: Json | null
          address?: string | null
          category?: string | null
          complete_address?: Json | null
          created_at?: string | null
          emails?: string | null
          google_cid?: number | null
          google_maps_link?: string | null
          id?: string
          images?: Json | null
          is_active?: boolean
          latitude?: number | null
          longitude?: number | null
          order_online?: Json | null
          owner?: Json | null
          phone?: string | null
          place_id?: string | null
          plus_code?: string | null
          reservations?: Json | null
          restaurant_id?: string
          review_count?: number | null
          review_rating?: number | null
          status?: string | null
          thumbnail?: string | null
          timezone?: string | null
          title?: string | null
          updated_at?: string | null
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "locations_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_list_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "locations_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_categories: {
        Row: {
          id: string
          name: string
          restaurant_id: string
          sort_order: number | null
          source: string | null
        }
        Insert: {
          id?: string
          name: string
          restaurant_id: string
          sort_order?: number | null
          source?: string | null
        }
        Update: {
          id?: string
          name?: string
          restaurant_id?: string
          sort_order?: number | null
          source?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "menu_categories_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_list_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "menu_categories_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_items: {
        Row: {
          category_id: string
          created_at: string | null
          description: string | null
          id: string
          item_type: string | null
          name: string
          price: number | null
          restaurant_id: string
        }
        Insert: {
          category_id: string
          created_at?: string | null
          description?: string | null
          id?: string
          item_type?: string | null
          name: string
          price?: number | null
          restaurant_id: string
        }
        Update: {
          category_id?: string
          created_at?: string | null
          description?: string | null
          id?: string
          item_type?: string | null
          name?: string
          price?: number | null
          restaurant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "menu_items_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "menu_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "menu_items_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_list_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "menu_items_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      occupancy_report_logs: {
        Row: {
          busyness_pct: number
          created_at: string
          day_of_week: number
          hour: number
          id: string
          location_id: string
          user_id: string
        }
        Insert: {
          busyness_pct: number
          created_at?: string
          day_of_week: number
          hour: number
          id?: string
          location_id: string
          user_id: string
        }
        Update: {
          busyness_pct?: number
          created_at?: string
          day_of_week?: number
          hour?: number
          id?: string
          location_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "occupancy_report_logs_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "occupancy_report_logs_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "map_locations_view"
            referencedColumns: ["id"]
          },
        ]
      }
      open_hours: {
        Row: {
          day_of_week: number
          id: string
          location_id: string
          time_ranges: string[] | null
        }
        Insert: {
          day_of_week: number
          id?: string
          location_id: string
          time_ranges?: string[] | null
        }
        Update: {
          day_of_week?: number
          id?: string
          location_id?: string
          time_ranges?: string[] | null
        }
        Relationships: [
          {
            foreignKeyName: "open_hours_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "open_hours_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "map_locations_view"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_invites: {
        Row: {
          created_at: string
          created_by: string | null
          expires_at: string
          id: string
          moderated_at: string | null
          moderated_by: string | null
          payload: Json | null
          restaurant_id: string | null
          status: string
          submitted_at: string | null
          token: string
          venue_label: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          moderated_at?: string | null
          moderated_by?: string | null
          payload?: Json | null
          restaurant_id?: string | null
          status?: string
          submitted_at?: string | null
          token?: string
          venue_label: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          moderated_at?: string | null
          moderated_by?: string | null
          payload?: Json | null
          restaurant_id?: string | null
          status?: string
          submitted_at?: string | null
          token?: string
          venue_label?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_invites_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_list_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_invites_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_exceptions: {
        Row: {
          created_at: string
          detail: Json
          id: string
          notified_at: string | null
          payment_id: string | null
          pending_id: string | null
          reason: string
          resolved_at: string | null
          resolved_by: string | null
          status: string
          submission_id: string | null
        }
        Insert: {
          created_at?: string
          detail?: Json
          id?: string
          notified_at?: string | null
          payment_id?: string | null
          pending_id?: string | null
          reason: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          submission_id?: string | null
        }
        Update: {
          created_at?: string
          detail?: Json
          id?: string
          notified_at?: string | null
          payment_id?: string | null
          pending_id?: string | null
          reason?: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          submission_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_exceptions_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments_received"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_exceptions_pending_id_fkey"
            columns: ["pending_id"]
            isOneToOne: false
            referencedRelation: "pending_payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_exceptions_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "payment_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_submissions: {
        Row: {
          admin_note: string | null
          amount_usd: number
          billing_cycle: string
          created_at: string
          ecocash_reference: string | null
          id: string
          payment_method: string
          proof_url: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          tier: string
          updated_at: string
          user_email: string | null
          user_id: string | null
        }
        Insert: {
          admin_note?: string | null
          amount_usd: number
          billing_cycle?: string
          created_at?: string
          ecocash_reference?: string | null
          id?: string
          payment_method?: string
          proof_url?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          tier: string
          updated_at?: string
          user_email?: string | null
          user_id?: string | null
        }
        Update: {
          admin_note?: string | null
          amount_usd?: number
          billing_cycle?: string
          created_at?: string
          ecocash_reference?: string | null
          id?: string
          payment_method?: string
          proof_url?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          tier?: string
          updated_at?: string
          user_email?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      payments_received: {
        Row: {
          amount: number | null
          consumed: boolean
          created_at: string
          currency: string
          external_ref: string | null
          id: string
          parsed_ok: boolean
          raw_sms: string | null
          received_at: string
          sender_name: string | null
          source: string
        }
        Insert: {
          amount?: number | null
          consumed?: boolean
          created_at?: string
          currency?: string
          external_ref?: string | null
          id?: string
          parsed_ok?: boolean
          raw_sms?: string | null
          received_at?: string
          sender_name?: string | null
          source?: string
        }
        Update: {
          amount?: number | null
          consumed?: boolean
          created_at?: string
          currency?: string
          external_ref?: string | null
          id?: string
          parsed_ok?: boolean
          raw_sms?: string | null
          received_at?: string
          sender_name?: string | null
          source?: string
        }
        Relationships: []
      }
      pending_payments: {
        Row: {
          billing_cycle: string
          created_at: string
          currency: string
          expected_amount: number
          expires_at: string
          id: string
          matched_payment_id: string | null
          payer_name: string
          status: string
          tier: string
          user_id: string
        }
        Insert: {
          billing_cycle: string
          created_at?: string
          currency?: string
          expected_amount: number
          expires_at: string
          id?: string
          matched_payment_id?: string | null
          payer_name: string
          status?: string
          tier: string
          user_id: string
        }
        Update: {
          billing_cycle?: string
          created_at?: string
          currency?: string
          expected_amount?: number
          expires_at?: string
          id?: string
          matched_payment_id?: string | null
          payer_name?: string
          status?: string
          tier?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pending_payments_matched_payment_id_fkey"
            columns: ["matched_payment_id"]
            isOneToOne: false
            referencedRelation: "payments_received"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_poll_votes: {
        Row: {
          created_at: string
          id: string
          option_index: number
          poll_id: string
          voter_name: string | null
          voter_token: string
        }
        Insert: {
          created_at?: string
          id?: string
          option_index: number
          poll_id: string
          voter_name?: string | null
          voter_token: string
        }
        Update: {
          created_at?: string
          id?: string
          option_index?: number
          poll_id?: string
          voter_name?: string | null
          voter_token?: string
        }
        Relationships: [
          {
            foreignKeyName: "plan_poll_votes_poll_id_fkey"
            columns: ["poll_id"]
            isOneToOne: false
            referencedRelation: "plan_polls"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_polls: {
        Row: {
          created_at: string
          creator_id: string
          id: string
          options: Json
          question: string
          share_token: string
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          creator_id: string
          id?: string
          options: Json
          question?: string
          share_token?: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          creator_id?: string
          id?: string
          options?: Json
          question?: string
          share_token?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      popular_times: {
        Row: {
          busyness_pct: number | null
          day_of_week: number
          hour: number
          id: string
          location_id: string
        }
        Insert: {
          busyness_pct?: number | null
          day_of_week: number
          hour: number
          id?: string
          location_id: string
        }
        Update: {
          busyness_pct?: number | null
          day_of_week?: number
          hour?: number
          id?: string
          location_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "popular_times_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "popular_times_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "map_locations_view"
            referencedColumns: ["id"]
          },
        ]
      }
      push_tokens: {
        Row: {
          created_at: string
          id: string
          platform: string
          prefs: Json
          token: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          platform: string
          prefs?: Json
          token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          platform?: string
          prefs?: Json
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      restaurant_photos: {
        Row: {
          caption: string | null
          created_at: string
          id: string
          image_url: string
          kind: string
          location_id: string | null
          menu_item_name: string | null
          moderated_at: string | null
          restaurant_id: string
          status: string
          storage_path: string
          user_id: string
        }
        Insert: {
          caption?: string | null
          created_at?: string
          id?: string
          image_url: string
          kind?: string
          location_id?: string | null
          menu_item_name?: string | null
          moderated_at?: string | null
          restaurant_id: string
          status?: string
          storage_path: string
          user_id: string
        }
        Update: {
          caption?: string | null
          created_at?: string
          id?: string
          image_url?: string
          kind?: string
          location_id?: string | null
          menu_item_name?: string | null
          moderated_at?: string | null
          restaurant_id?: string
          status?: string
          storage_path?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "restaurant_photos_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "restaurant_photos_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "map_locations_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "restaurant_photos_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_list_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "restaurant_photos_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurants: {
        Row: {
          activities: string[]
          city: string
          country: string | null
          created_at: string | null
          cuisines: string[]
          description: string | null
          id: string
          is_active: boolean
          menu_raw: string | null
          name: string
          needs_reembed: boolean
          price_range: string | null
          slug: string
          updated_at: string | null
          vibes: string[]
        }
        Insert: {
          activities?: string[]
          city?: string
          country?: string | null
          created_at?: string | null
          cuisines?: string[]
          description?: string | null
          id?: string
          is_active?: boolean
          menu_raw?: string | null
          name: string
          needs_reembed?: boolean
          price_range?: string | null
          slug: string
          updated_at?: string | null
          vibes?: string[]
        }
        Update: {
          activities?: string[]
          city?: string
          country?: string | null
          created_at?: string | null
          cuisines?: string[]
          description?: string | null
          id?: string
          is_active?: boolean
          menu_raw?: string | null
          name?: string
          needs_reembed?: boolean
          price_range?: string | null
          slug?: string
          updated_at?: string | null
          vibes?: string[]
        }
        Relationships: []
      }
      reviews: {
        Row: {
          author_name: string | null
          created_at: string | null
          description: string | null
          id: string
          location_id: string
          profile_picture: string | null
          rating: number | null
          review_date: string | null
        }
        Insert: {
          author_name?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          location_id: string
          profile_picture?: string | null
          rating?: number | null
          review_date?: string | null
        }
        Update: {
          author_name?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          location_id?: string
          profile_picture?: string | null
          rating?: number | null
          review_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reviews_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "map_locations_view"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_plans: {
        Row: {
          budget: number
          completed_at: string | null
          created_at: string
          cuisine: string | null
          id: string
          input_params: Json
          location: string | null
          people: number
          plan_data: Json
          share_token: string
          stops: number
          title: string
          total_estimated_spend: number
          transport: string | null
          updated_at: string
          user_id: string
          vibe: string | null
        }
        Insert: {
          budget?: number
          completed_at?: string | null
          created_at?: string
          cuisine?: string | null
          id?: string
          input_params?: Json
          location?: string | null
          people?: number
          plan_data: Json
          share_token?: string
          stops?: number
          title: string
          total_estimated_spend?: number
          transport?: string | null
          updated_at?: string
          user_id: string
          vibe?: string | null
        }
        Update: {
          budget?: number
          completed_at?: string | null
          created_at?: string
          cuisine?: string | null
          id?: string
          input_params?: Json
          location?: string | null
          people?: number
          plan_data?: Json
          share_token?: string
          stops?: number
          title?: string
          total_estimated_spend?: number
          transport?: string | null
          updated_at?: string
          user_id?: string
          vibe?: string | null
        }
        Relationships: []
      }
      submissions: {
        Row: {
          address: string | null
          category: string | null
          id: string
          image_url: string | null
          latitude: number | null
          longitude: number | null
          menu_data: Json | null
          name: string
          reviewed_at: string | null
          source: string | null
          status: string | null
          submitted_at: string | null
        }
        Insert: {
          address?: string | null
          category?: string | null
          id?: string
          image_url?: string | null
          latitude?: number | null
          longitude?: number | null
          menu_data?: Json | null
          name: string
          reviewed_at?: string | null
          source?: string | null
          status?: string | null
          submitted_at?: string | null
        }
        Update: {
          address?: string | null
          category?: string | null
          id?: string
          image_url?: string | null
          latitude?: number | null
          longitude?: number | null
          menu_data?: Json | null
          name?: string
          reviewed_at?: string | null
          source?: string | null
          status?: string | null
          submitted_at?: string | null
        }
        Relationships: []
      }
      test_unlimited_accounts: {
        Row: {
          created_at: string
          email: string
          note: string | null
        }
        Insert: {
          created_at?: string
          email: string
          note?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          note?: string | null
        }
        Relationships: []
      }
      user_badges: {
        Row: {
          awarded_at: string
          badge_key: string
          badge_name: string
          description: string
          id: string
          metadata: Json
          user_id: string
        }
        Insert: {
          awarded_at?: string
          badge_key: string
          badge_name: string
          description: string
          id?: string
          metadata?: Json
          user_id: string
        }
        Update: {
          awarded_at?: string
          badge_key?: string
          badge_name?: string
          description?: string
          id?: string
          metadata?: Json
          user_id?: string
        }
        Relationships: []
      }
      user_public_profiles: {
        Row: {
          avatar_url: string | null
          city: string
          created_at: string
          full_name: string | null
          id: string
          updated_at: string
          username: string | null
          welcomed_at: string | null
        }
        Insert: {
          avatar_url?: string | null
          city?: string
          created_at?: string
          full_name?: string | null
          id: string
          updated_at?: string
          username?: string | null
          welcomed_at?: string | null
        }
        Update: {
          avatar_url?: string | null
          city?: string
          created_at?: string
          full_name?: string | null
          id?: string
          updated_at?: string
          username?: string | null
          welcomed_at?: string | null
        }
        Relationships: []
      }
      user_reviews: {
        Row: {
          body: string | null
          created_at: string
          id: string
          rating: number
          restaurant_id: string
          user_id: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          rating: number
          restaurant_id: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          rating?: number
          restaurant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_reviews_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_list_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_reviews_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      user_saved_spots: {
        Row: {
          id: string
          restaurant_id: string
          saved_at: string
          user_id: string
        }
        Insert: {
          id?: string
          restaurant_id: string
          saved_at?: string
          user_id: string
        }
        Update: {
          id?: string
          restaurant_id?: string
          saved_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_saved_spots_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_list_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_saved_spots_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      user_subscriptions: {
        Row: {
          amount_usd: number
          billing_cycle: string
          cancelled_at: string | null
          created_at: string | null
          currency: string
          current_period_end: string | null
          id: string
          metadata: Json | null
          payment_method: string | null
          started_at: string
          status: string
          tier: string
          updated_at: string | null
          user_id: string
        }
        Insert: {
          amount_usd?: number
          billing_cycle?: string
          cancelled_at?: string | null
          created_at?: string | null
          currency?: string
          current_period_end?: string | null
          id?: string
          metadata?: Json | null
          payment_method?: string | null
          started_at?: string
          status?: string
          tier?: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          amount_usd?: number
          billing_cycle?: string
          cancelled_at?: string | null
          created_at?: string | null
          currency?: string
          current_period_end?: string | null
          id?: string
          metadata?: Json | null
          payment_method?: string | null
          started_at?: string
          status?: string
          tier?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_transactions: {
        Row: {
          amount: number
          created_at: string
          id: string
          restaurant_id: string | null
          transaction_date: string
          user_id: string | null
        }
        Insert: {
          amount: number
          created_at?: string
          id?: string
          restaurant_id?: string | null
          transaction_date?: string
          user_id?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          restaurant_id?: string | null
          transaction_date?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "user_transactions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_list_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_transactions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      user_visits: {
        Row: {
          created_at: string
          id: string
          restaurant_id: string | null
          user_id: string | null
          visit_date: string
        }
        Insert: {
          created_at?: string
          id?: string
          restaurant_id?: string | null
          user_id?: string | null
          visit_date?: string
        }
        Update: {
          created_at?: string
          id?: string
          restaurant_id?: string | null
          user_id?: string | null
          visit_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_visits_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_list_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_visits_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      user_xp_events: {
        Row: {
          created_at: string
          event_type: string
          id: string
          metadata: Json
          points: number
          source_key: string
          user_id: string
        }
        Insert: {
          created_at?: string
          event_type: string
          id?: string
          metadata?: Json
          points: number
          source_key: string
          user_id: string
        }
        Update: {
          created_at?: string
          event_type?: string
          id?: string
          metadata?: Json
          points?: number
          source_key?: string
          user_id?: string
        }
        Relationships: []
      }
      venue_combo_cache: {
        Row: {
          budget: number
          combos: Json
          generated_at: string
          people: number
          restaurant_id: string
        }
        Insert: {
          budget: number
          combos: Json
          generated_at?: string
          people: number
          restaurant_id: string
        }
        Update: {
          budget?: number
          combos?: Json
          generated_at?: string
          people?: number
          restaurant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_combo_cache_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_list_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_combo_cache_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_embeddings: {
        Row: {
          content_hash: string
          content_text: string
          created_at: string | null
          embedding: string
          id: string
          restaurant_id: string
          updated_at: string | null
        }
        Insert: {
          content_hash: string
          content_text: string
          created_at?: string | null
          embedding: string
          id?: string
          restaurant_id: string
          updated_at?: string | null
        }
        Update: {
          content_hash?: string
          content_text?: string
          created_at?: string | null
          embedding?: string
          id?: string
          restaurant_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "venue_embeddings_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "restaurant_list_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_embeddings_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_owners: {
        Row: {
          contact_name: string | null
          contact_phone: string | null
          created_at: string
          id: string
          moderated_at: string | null
          moderated_by: string | null
          note: string | null
          restaurant_id: string
          status: string
          user_id: string
        }
        Insert: {
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          id?: string
          moderated_at?: string | null
          moderated_by?: string | null
          note?: string | null
          restaurant_id: string
          status?: string
          user_id: string
        }
        Update: {
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          id?: string
          moderated_at?: string | null
          moderated_by?: string | null
          note?: string | null
          restaurant_id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_owners_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_list_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_owners_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_promos: {
        Row: {
          created_at: string
          created_by: string | null
          days_of_week: number[] | null
          details: string | null
          end_time: string | null
          ends_at: string
          id: string
          moderated_at: string | null
          moderated_by: string | null
          restaurant_id: string
          start_time: string | null
          starts_at: string
          status: string
          title: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          days_of_week?: number[] | null
          details?: string | null
          end_time?: string | null
          ends_at: string
          id?: string
          moderated_at?: string | null
          moderated_by?: string | null
          restaurant_id: string
          start_time?: string | null
          starts_at?: string
          status?: string
          title: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          days_of_week?: number[] | null
          details?: string | null
          end_time?: string | null
          ends_at?: string
          id?: string
          moderated_at?: string | null
          moderated_by?: string | null
          restaurant_id?: string
          start_time?: string | null
          starts_at?: string
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_promos_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_list_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_promos_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_subscriptions: {
        Row: {
          amount_usd: number
          billing_cycle: string
          cancelled_at: string | null
          created_at: string | null
          current_period_end: string | null
          features: Json | null
          id: string
          payment_method: string | null
          restaurant_id: string
          started_at: string
          status: string
          tier: string
          updated_at: string | null
          user_id: string
        }
        Insert: {
          amount_usd?: number
          billing_cycle?: string
          cancelled_at?: string | null
          created_at?: string | null
          current_period_end?: string | null
          features?: Json | null
          id?: string
          payment_method?: string | null
          restaurant_id: string
          started_at?: string
          status?: string
          tier: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          amount_usd?: number
          billing_cycle?: string
          cancelled_at?: string | null
          created_at?: string | null
          current_period_end?: string | null
          features?: Json | null
          id?: string
          payment_method?: string | null
          restaurant_id?: string
          started_at?: string
          status?: string
          tier?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_subscriptions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_list_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_subscriptions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      map_locations_view: {
        Row: {
          category: string | null
          id: string | null
          latitude: number | null
          longitude: number | null
          price_level: string | null
          restaurant_name: string | null
          review_rating: number | null
          slug: string | null
          title: string | null
        }
        Relationships: []
      }
      restaurant_list_view: {
        Row: {
          about: Json | null
          activities: string[] | null
          category: string | null
          cost_per_person: number | null
          country: string | null
          created_at: string | null
          cuisines: string[] | null
          description: string | null
          id: string | null
          image: string | null
          latitude: number | null
          location: string | null
          longitude: number | null
          menu_item_count: number | null
          name: string | null
          price_level: string | null
          price_range: string | null
          rating: number | null
          review_count: number | null
          slug: string | null
          trending: boolean | null
          updated_at: string | null
          vibes: string[] | null
        }
        Relationships: []
      }
    }
    Functions: {
      admin_dashboard_metrics: { Args: never; Returns: Json }
      admin_list_users: {
        Args: never
        Returns: {
          billing_cycle: string
          current_period_end: string
          email: string
          payment_count: number
          plan_count: number
          status: string
          tier: string
          user_id: string
        }[]
      }
      admin_remove_admin: { Args: { p_user_id: string }; Returns: boolean }
      admin_review_payment: {
        Args: { p_decision: string; p_note?: string; p_submission_id: string }
        Returns: {
          admin_note: string | null
          amount_usd: number
          billing_cycle: string
          created_at: string
          ecocash_reference: string | null
          id: string
          payment_method: string
          proof_url: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          tier: string
          updated_at: string
          user_email: string | null
          user_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "payment_submissions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_set_admin_role: {
        Args: { p_role: string; p_user_id: string }
        Returns: boolean
      }
      admin_set_user_subscription: {
        Args: {
          p_billing_cycle?: string
          p_period_days?: number
          p_tier: string
          p_user_id: string
        }
        Returns: {
          amount_usd: number
          billing_cycle: string
          cancelled_at: string | null
          created_at: string | null
          currency: string
          current_period_end: string | null
          id: string
          metadata: Json | null
          payment_method: string | null
          started_at: string
          status: string
          tier: string
          updated_at: string | null
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "user_subscriptions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_user_id_by_email: { Args: { p_email: string }; Returns: string }
      approve_submission_with_payment: {
        Args: { p_payment_id: string; p_submission_id: string }
        Returns: Json
      }
      cast_poll_vote: {
        Args: {
          p_option_index: number
          p_poll_id: string
          p_voter_name: string
          p_voter_token: string
        }
        Returns: {
          created_at: string
          id: string
          option_index: number
          poll_id: string
          voter_name: string | null
          voter_token: string
        }
        SetofOptions: {
          from: "*"
          to: "plan_poll_votes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      check_ai_plan_quota: { Args: { p_user_id: string }; Returns: Json }
      check_and_increment_ai_rate_limit: {
        Args: {
          max_requests?: number
          subject_key_input: string
          window_seconds?: number
        }
        Returns: {
          allowed: boolean
          request_count: number
          reset_at: string
        }[]
      }
      create_pending_payment: {
        Args: { p_billing_cycle: string; p_payer_name: string; p_tier: string }
        Returns: {
          billing_cycle: string
          created_at: string
          currency: string
          expected_amount: number
          expires_at: string
          id: string
          matched_payment_id: string | null
          payer_name: string
          status: string
          tier: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "pending_payments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      enforce_feed_budget: { Args: never; Returns: undefined }
      get_live_promos: {
        Args: never
        Returns: {
          details: string
          ends_at: string
          restaurant_id: string
          title: string
        }[]
      }
      get_map_feed: {
        Args: { p_after?: string; p_limit?: number }
        Returns: {
          category: string | null
          id: string | null
          latitude: number | null
          longitude: number | null
          price_level: string | null
          restaurant_name: string | null
          review_rating: number | null
          slug: string | null
          title: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "map_locations_view"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_monthly_leaderboard: {
        Args: { limit_count?: number }
        Returns: {
          avatar_url: string
          badges: number
          full_name: string
          rank: number
          user_id: string
          username: string
          visits: number
          xp: number
        }[]
      }
      get_shared_plan: {
        Args: { share_token_input: string }
        Returns: {
          budget: number
          completed_at: string | null
          created_at: string
          cuisine: string | null
          id: string
          input_params: Json
          location: string | null
          people: number
          plan_data: Json
          share_token: string
          stops: number
          title: string
          total_estimated_spend: number
          transport: string | null
          updated_at: string
          user_id: string
          vibe: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "saved_plans"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_shared_poll: {
        Args: { share_token_input: string }
        Returns: {
          created_at: string
          creator_id: string
          id: string
          options: Json
          question: string
          share_token: string
          title: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "plan_polls"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_user_subscription: { Args: { p_user_id: string }; Returns: Json }
      get_venue_feed: {
        Args: { p_after?: string; p_limit?: number }
        Returns: {
          about: Json | null
          activities: string[] | null
          category: string | null
          cost_per_person: number | null
          country: string | null
          created_at: string | null
          cuisines: string[] | null
          description: string | null
          id: string | null
          image: string | null
          latitude: number | null
          location: string | null
          longitude: number | null
          menu_item_count: number | null
          name: string | null
          price_level: string | null
          price_range: string | null
          rating: number | null
          review_count: number | null
          slug: string | null
          trending: boolean | null
          updated_at: string | null
          vibes: string[] | null
        }[]
        SetofOptions: {
          from: "*"
          to: "restaurant_list_view"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      grant_subscription: {
        Args: {
          p_billing_cycle: string
          p_period_days: number
          p_source?: Json
          p_tier: string
          p_user_id: string
        }
        Returns: {
          amount_usd: number
          billing_cycle: string
          cancelled_at: string | null
          created_at: string | null
          currency: string
          current_period_end: string | null
          id: string
          metadata: Json | null
          payment_method: string | null
          started_at: string
          status: string
          tier: string
          updated_at: string | null
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "user_subscriptions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      increment_ai_plan_usage: {
        Args: { p_source?: string; p_user_id: string }
        Returns: undefined
      }
      invoke_embed_venues: { Args: never; Returns: undefined }
      invoke_warm_combos: { Args: never; Returns: undefined }
      is_app_admin: { Args: { check_user_id?: string }; Returns: boolean }
      is_full_admin: { Args: { check_user_id?: string }; Returns: boolean }
      list_app_admins: {
        Args: never
        Returns: {
          created_at: string
          email: string
          invited_at: string
          invited_by_email: string
          role: string
          user_id: string
        }[]
      }
      match_received_payment: {
        Args: { p_payment_id: string }
        Returns: undefined
      }
      match_venues: {
        Args: {
          filter_location?: string
          match_count?: number
          match_threshold?: number
          max_price?: number
          query_embedding: string
        }
        Returns: {
          activities: string[]
          category: string
          cost_per_person: number
          cuisines: string[]
          image: string
          location: string
          menu_item_count: number
          price_level: string
          rating: number
          restaurant_id: string
          restaurant_name: string
          similarity: number
          slug: string
          vibes: string[]
        }[]
      }
      normalize_sender_name: { Args: { p_raw: string }; Returns: string }
      owns_venue: { Args: { rid: string }; Returns: boolean }
      random_share_token: { Args: never; Returns: string }
      rematch_unconsumed_payments: { Args: never; Returns: undefined }
      resolve_payment_exception: {
        Args: { p_decision: string; p_exception_id: string }
        Returns: Json
      }
      send_daily_payment_summary: { Args: never; Returns: undefined }
      sender_names_match: { Args: { a: string; b: string }; Returns: boolean }
      submit_popularity_report: {
        Args: {
          busyness_pct_input: number
          day_of_week_input: number
          hour_input: number
          location_id_input: string
        }
        Returns: {
          busyness_pct: number | null
          day_of_week: number
          hour: number
          id: string
          location_id: string
        }
        SetofOptions: {
          from: "*"
          to: "popular_times"
          isOneToOne: true
          isSetofReturn: false
        }
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const
