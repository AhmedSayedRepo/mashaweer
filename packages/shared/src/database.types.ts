export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      account_invites: {
        Row: {
          terms_accepted_at: string | null;
          terms_cut_pct: number | null;
          terms_late_min: number | null;
          approved: boolean;
          category: string;
          created_at: string;
          id: string;
          name: string;
          phone: string;
          plate_number: string;
          role: Database['public']['Enums']['user_role'];
          zone_id: string;
        };
        ComputedFields: never;
        Insert: {
          terms_accepted_at?: string | null;
          terms_cut_pct?: number | null;
          terms_late_min?: number | null;
          approved?: boolean;
          category?: string;
          created_at?: string;
          id?: string;
          name: string;
          phone: string;
          plate_number?: string;
          role: Database['public']['Enums']['user_role'];
          zone_id: string;
        };
        Update: {
          terms_accepted_at?: string | null;
          terms_cut_pct?: number | null;
          terms_late_min?: number | null;
          approved?: boolean;
          category?: string;
          created_at?: string;
          id?: string;
          name?: string;
          phone?: string;
          plate_number?: string;
          role?: Database['public']['Enums']['user_role'];
          zone_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'account_invites_zone_id_fkey';
            columns: ['zone_id'];
            isOneToOne: false;
            referencedRelation: 'zones';
            referencedColumns: ['id'];
          },
        ];
      };
      account_mails: {
        Row: {
          claimed_at: string | null;
          created_at: string;
          id: string;
          kind: string;
          phone: string;
        };
        ComputedFields: never;
        Insert: {
          claimed_at?: string | null;
          created_at?: string;
          id?: string;
          kind: string;
          phone: string;
        };
        Update: {
          claimed_at?: string | null;
          created_at?: string;
          id?: string;
          kind?: string;
          phone?: string;
        };
        Relationships: [];
      };
      admin_accounts: {
        Row: {
          added_at: string;
          added_by: string | null;
          is_super: boolean;
          removed_at: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          added_at?: string;
          added_by?: string | null;
          is_super?: boolean;
          removed_at?: string | null;
          user_id: string;
        };
        Update: {
          added_at?: string;
          added_by?: string | null;
          is_super?: boolean;
          removed_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'admin_accounts_added_by_fkey';
            columns: ['added_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'admin_accounts_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      admin_actions: {
        Row: {
          action: string;
          actor_id: string | null;
          at: string;
          details: NonNullable<Json>;
          id: number;
          target_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          at?: string;
          details?: NonNullable<Json>;
          id?: never;
          target_id?: string | null;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          at?: string;
          details?: NonNullable<Json>;
          id?: never;
          target_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'admin_actions_actor_id_fkey';
            columns: ['actor_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      admin_relay: {
        Row: {
          created_at: string;
          key_hash: string;
          only_row: boolean;
          seen_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          key_hash: string;
          only_row?: boolean;
          seen_at?: string | null;
        };
        Update: {
          created_at?: string;
          key_hash?: string;
          only_row?: boolean;
          seen_at?: string | null;
        };
        Relationships: [];
      };
      app_logs: {
        Row: {
          app: string;
          app_version: string | null;
          created_at: string;
          data: NonNullable<Json>;
          device: string | null;
          event: string;
          fingerprint: string;
          id: number;
          install_id: string | null;
          level: string;
          message: string;
          occurred_at: string;
          screen: string | null;
          session_id: string | null;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          app: string;
          app_version?: string | null;
          created_at?: string;
          data?: NonNullable<Json>;
          device?: string | null;
          event: string;
          fingerprint?: never;
          id?: never;
          install_id?: string | null;
          level: string;
          message?: string;
          occurred_at: string;
          screen?: string | null;
          session_id?: string | null;
          user_id?: string | null;
        };
        Update: {
          app?: string;
          app_version?: string | null;
          created_at?: string;
          data?: NonNullable<Json>;
          device?: string | null;
          event?: string;
          fingerprint?: never;
          id?: never;
          install_id?: string | null;
          level?: string;
          message?: string;
          occurred_at?: string;
          screen?: string | null;
          session_id?: string | null;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'app_logs_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      app_releases: {
        Row: {
          app: string;
          build: number;
          created_at: string;
          expires_at: string | null;
          id: string;
          size_bytes: number | null;
          url: string;
          version: string;
        };
        ComputedFields: never;
        Insert: {
          app: string;
          build: number;
          created_at?: string;
          expires_at?: string | null;
          id?: string;
          size_bytes?: number | null;
          url: string;
          version: string;
        };
        Update: {
          app?: string;
          build?: number;
          created_at?: string;
          expires_at?: string | null;
          id?: string;
          size_bytes?: number | null;
          url?: string;
          version?: string;
        };
        Relationships: [];
      };
      app_settings: {
        Row: {
          key: string;
          updated_at: string;
          value: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          key: string;
          updated_at?: string;
          value: NonNullable<Json>;
        };
        Update: {
          key?: string;
          updated_at?: string;
          value?: NonNullable<Json>;
        };
        Relationships: [];
      };
      courier_day_passes: {
        Row: {
          amount_egp: number;
          courier_id: string;
          created_at: string;
          id: string;
          method: Database['public']['Enums']['payment_method'];
          pass_date: string;
          recorded_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount_egp: number;
          courier_id: string;
          created_at?: string;
          id?: string;
          method?: Database['public']['Enums']['payment_method'];
          pass_date: string;
          recorded_by?: string | null;
        };
        Update: {
          amount_egp?: number;
          courier_id?: string;
          created_at?: string;
          id?: string;
          method?: Database['public']['Enums']['payment_method'];
          pass_date?: string;
          recorded_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'courier_day_passes_courier_id_fkey';
            columns: ['courier_id'];
            isOneToOne: false;
            referencedRelation: 'couriers';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'courier_day_passes_recorded_by_fkey';
            columns: ['recorded_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      courier_locations: {
        Row: {
          courier_id: string;
          location: unknown;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          courier_id: string;
          location: unknown;
          updated_at?: string;
        };
        Update: {
          courier_id?: string;
          location?: unknown;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'courier_locations_courier_id_fkey';
            columns: ['courier_id'];
            isOneToOne: true;
            referencedRelation: 'couriers';
            referencedColumns: ['id'];
          },
        ];
      };
      courier_ratings: {
        Row: {
          comment: string;
          courier_id: string;
          created_at: string;
          order_id: string;
          shop_id: string;
          stars: number;
        };
        ComputedFields: never;
        Insert: {
          comment?: string;
          courier_id: string;
          created_at?: string;
          order_id: string;
          shop_id: string;
          stars: number;
        };
        Update: {
          comment?: string;
          courier_id?: string;
          created_at?: string;
          order_id?: string;
          shop_id?: string;
          stars?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'courier_ratings_courier_id_fkey';
            columns: ['courier_id'];
            isOneToOne: false;
            referencedRelation: 'couriers';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'courier_ratings_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: true;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'courier_ratings_shop_id_fkey';
            columns: ['shop_id'];
            isOneToOne: false;
            referencedRelation: 'shops';
            referencedColumns: ['id'];
          },
        ];
      };
      courier_shift_days: {
        Row: {
          courier_id: string;
          day: string;
        };
        ComputedFields: never;
        Insert: {
          courier_id: string;
          day: string;
        };
        Update: {
          courier_id?: string;
          day?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'courier_shift_days_courier_id_fkey';
            columns: ['courier_id'];
            isOneToOne: false;
            referencedRelation: 'couriers';
            referencedColumns: ['id'];
          },
        ];
      };
      couriers: {
        Row: {
          terms_accepted_at: string | null;
          terms_cut_pct: number | null;
          terms_late_min: number | null;
          created_at: string;
          free_until: string | null;
          id: string;
          is_available: boolean;
          license_path: string | null;
          national_id_path: string | null;
          plate_number: string;
          status: Database['public']['Enums']['courier_status'];
          zone_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          terms_accepted_at?: string | null;
          terms_cut_pct?: number | null;
          terms_late_min?: number | null;
          created_at?: string;
          free_until?: string | null;
          id: string;
          is_available?: boolean;
          license_path?: string | null;
          national_id_path?: string | null;
          plate_number?: string;
          status?: Database['public']['Enums']['courier_status'];
          zone_id?: string | null;
        };
        Update: {
          terms_accepted_at?: string | null;
          terms_cut_pct?: number | null;
          terms_late_min?: number | null;
          created_at?: string;
          free_until?: string | null;
          id?: string;
          is_available?: boolean;
          license_path?: string | null;
          national_id_path?: string | null;
          plate_number?: string;
          status?: Database['public']['Enums']['courier_status'];
          zone_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'couriers_id_fkey';
            columns: ['id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'couriers_zone_id_fkey';
            columns: ['zone_id'];
            isOneToOne: false;
            referencedRelation: 'zones';
            referencedColumns: ['id'];
          },
        ];
      };
      customer_ratings: {
        Row: {
          courier_id: string;
          created_at: string;
          order_id: string;
          stars: number;
        };
        ComputedFields: never;
        Insert: {
          courier_id: string;
          created_at?: string;
          order_id: string;
          stars: number;
        };
        Update: {
          courier_id?: string;
          created_at?: string;
          order_id?: string;
          stars?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'customer_ratings_courier_id_fkey';
            columns: ['courier_id'];
            isOneToOne: false;
            referencedRelation: 'couriers';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'customer_ratings_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: true;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
        ];
      };
      eta_samples: {
        Row: {
          actual_s: number;
          created_at: string;
          hour: number;
          leg: string;
          order_id: string;
          predicted_s: number;
          shop_id: string;
          source: string;
        };
        ComputedFields: never;
        Insert: {
          actual_s: number;
          created_at?: string;
          hour: number;
          leg: string;
          order_id: string;
          predicted_s: number;
          shop_id: string;
          source: string;
        };
        Update: {
          actual_s?: number;
          created_at?: string;
          hour?: number;
          leg?: string;
          order_id?: string;
          predicted_s?: number;
          shop_id?: string;
          source?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'eta_samples_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: false;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'eta_samples_shop_id_fkey';
            columns: ['shop_id'];
            isOneToOne: false;
            referencedRelation: 'shops';
            referencedColumns: ['id'];
          },
        ];
      };
      fee_transfers: {
        Row: {
          amount_egp: number;
          amount_found: number | null;
          confirmed_via: string | null;
          courier_id: string | null;
          day: string;
          decided_at: string | null;
          decided_by: string | null;
          id: string;
          sent_at: string;
          sent_by: string;
          shop_id: string | null;
          state: string;
          taken_at: string | null;
          with_relay: boolean;
        };
        ComputedFields: never;
        Insert: {
          amount_egp: number;
          amount_found?: number | null;
          confirmed_via?: string | null;
          courier_id?: string | null;
          day: string;
          decided_at?: string | null;
          decided_by?: string | null;
          id: string;
          sent_at?: string;
          sent_by: string;
          shop_id?: string | null;
          state?: string;
          taken_at?: string | null;
          with_relay?: boolean;
        };
        Update: {
          amount_egp?: number;
          amount_found?: number | null;
          confirmed_via?: string | null;
          courier_id?: string | null;
          day?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          id?: string;
          sent_at?: string;
          sent_by?: string;
          shop_id?: string | null;
          state?: string;
          taken_at?: string | null;
          with_relay?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: 'fee_transfers_courier_id_fkey';
            columns: ['courier_id'];
            isOneToOne: false;
            referencedRelation: 'couriers';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'fee_transfers_decided_by_fkey';
            columns: ['decided_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'fee_transfers_sent_by_fkey';
            columns: ['sent_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'fee_transfers_shop_id_fkey';
            columns: ['shop_id'];
            isOneToOne: false;
            referencedRelation: 'shops';
            referencedColumns: ['id'];
          },
        ];
      };
      location_pings: {
        Row: {
          courier_id: string;
          id: number;
          location: unknown;
          order_id: string;
          recorded_at: string;
        };
        ComputedFields: never;
        Insert: {
          courier_id: string;
          id?: never;
          location: unknown;
          order_id: string;
          recorded_at?: string;
        };
        Update: {
          courier_id?: string;
          id?: never;
          location?: unknown;
          order_id?: string;
          recorded_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'location_pings_courier_id_fkey';
            columns: ['courier_id'];
            isOneToOne: false;
            referencedRelation: 'couriers';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'location_pings_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: false;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
        ];
      };
      location_requests: {
        Row: {
          answered_at: string | null;
          created_at: string;
          id: string;
          lat: number | null;
          lng: number | null;
          order_id: string | null;
          phone: string;
          shop_id: string;
          token: string;
        };
        ComputedFields: never;
        Insert: {
          answered_at?: string | null;
          created_at?: string;
          id?: string;
          lat?: number | null;
          lng?: number | null;
          order_id?: string | null;
          phone: string;
          shop_id: string;
          token?: string;
        };
        Update: {
          answered_at?: string | null;
          created_at?: string;
          id?: string;
          lat?: number | null;
          lng?: number | null;
          order_id?: string | null;
          phone?: string;
          shop_id?: string;
          token?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'location_requests_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: false;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'location_requests_shop_id_fkey';
            columns: ['shop_id'];
            isOneToOne: false;
            referencedRelation: 'shops';
            referencedColumns: ['id'];
          },
        ];
      };
      login_codes: {
        Row: {
          code: string;
          created_at: string;
          phone: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          phone: string;
        };
        Update: {
          code?: string;
          created_at?: string;
          phone?: string;
        };
        Relationships: [];
      };
      login_emails: {
        Row: {
          email: string;
          phone: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          email: string;
          phone: string;
          updated_at?: string;
        };
        Update: {
          email?: string;
          phone?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      mail_settings: {
        Row: {
          only_row: boolean;
          password_secret: string;
          sender_email: string;
          sender_name: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          only_row?: boolean;
          password_secret: string;
          sender_email: string;
          sender_name: string;
          updated_at?: string;
        };
        Update: {
          only_row?: boolean;
          password_secret?: string;
          sender_email?: string;
          sender_name?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      order_cash: {
        Row: {
          amount_egp: number;
          courier_id: string;
          delivered_at: string;
          order_id: string;
          received_at: string | null;
          received_by: string | null;
          received_via: string | null;
          shop_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount_egp: number;
          courier_id: string;
          delivered_at?: string;
          order_id: string;
          received_at?: string | null;
          received_by?: string | null;
          received_via?: string | null;
          shop_id: string;
        };
        Update: {
          amount_egp?: number;
          courier_id?: string;
          delivered_at?: string;
          order_id?: string;
          received_at?: string | null;
          received_by?: string | null;
          received_via?: string | null;
          shop_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'order_cash_courier_id_fkey';
            columns: ['courier_id'];
            isOneToOne: false;
            referencedRelation: 'couriers';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'order_cash_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: true;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'order_cash_received_by_fkey';
            columns: ['received_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'order_cash_shop_id_fkey';
            columns: ['shop_id'];
            isOneToOne: false;
            referencedRelation: 'shops';
            referencedColumns: ['id'];
          },
        ];
      };
      order_codes: {
        Row: {
          code: string;
          order_id: string;
          wrong_tries: number;
        };
        ComputedFields: never;
        Insert: {
          code?: string;
          order_id: string;
          wrong_tries?: number;
        };
        Update: {
          code?: string;
          order_id?: string;
          wrong_tries?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'order_codes_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: true;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
        ];
      };
      order_contacts: {
        Row: {
          shop_name: string | null;
          shop_phone: string | null;
          customer_name: string;
          customer_phone: string;
          order_id: string;
        };
        ComputedFields: never;
        Insert: {
          shop_name?: string | null;
          shop_phone?: string | null;
          customer_name?: string;
          customer_phone: string;
          order_id: string;
        };
        Update: {
          shop_name?: string | null;
          shop_phone?: string | null;
          customer_name?: string;
          customer_phone?: string;
          order_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'order_contacts_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: true;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
        ];
      };
      order_events: {
        Row: {
          actor_id: string | null;
          created_at: string;
          id: number;
          order_id: string;
          status: Database['public']['Enums']['order_status'];
        };
        ComputedFields: never;
        Insert: {
          actor_id?: string | null;
          created_at?: string;
          id?: never;
          order_id: string;
          status: Database['public']['Enums']['order_status'];
        };
        Update: {
          actor_id?: string | null;
          created_at?: string;
          id?: never;
          order_id?: string;
          status?: Database['public']['Enums']['order_status'];
        };
        Relationships: [
          {
            foreignKeyName: 'order_events_actor_id_fkey';
            columns: ['actor_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'order_events_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: false;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
        ];
      };
      order_mails: {
        Row: {
          claimed_at: string | null;
          created_at: string;
          id: string;
          order_id: string;
        };
        ComputedFields: never;
        Insert: {
          claimed_at?: string | null;
          created_at?: string;
          id?: string;
          order_id: string;
        };
        Update: {
          claimed_at?: string | null;
          created_at?: string;
          id?: string;
          order_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'order_mails_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: true;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
        ];
      };
      order_routes: {
        Row: {
          answered_at: string | null;
          asked_at: string;
          claimed_at: string | null;
          first_at: string | null;
          first_s: number | null;
          first_source: string | null;
          order_id: string;
          source: string | null;
          status: Database['public']['Enums']['order_status'];
          to_customer_s: number | null;
          to_shop_s: number | null;
        };
        ComputedFields: never;
        Insert: {
          answered_at?: string | null;
          asked_at?: string;
          claimed_at?: string | null;
          first_at?: string | null;
          first_s?: number | null;
          first_source?: string | null;
          order_id: string;
          source?: string | null;
          status: Database['public']['Enums']['order_status'];
          to_customer_s?: number | null;
          to_shop_s?: number | null;
        };
        Update: {
          answered_at?: string | null;
          asked_at?: string;
          claimed_at?: string | null;
          first_at?: string | null;
          first_s?: number | null;
          first_source?: string | null;
          order_id?: string;
          source?: string | null;
          status?: Database['public']['Enums']['order_status'];
          to_customer_s?: number | null;
          to_shop_s?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'order_routes_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: true;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
        ];
      };
      order_transfers: {
        Row: {
          amount_found: number | null;
          covers: string[];
          order_id: string;
          sent_at: string;
          state: string;
          taken_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount_found?: number | null;
          covers?: string[];
          order_id: string;
          sent_at?: string;
          state?: string;
          taken_at?: string | null;
        };
        Update: {
          amount_found?: number | null;
          covers?: string[];
          order_id?: string;
          sent_at?: string;
          state?: string;
          taken_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'order_transfers_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: true;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
        ];
      };
      orders: {
        Row: {
          shop_address: string | null;
          value_unknown: boolean;
          accepted_at: string | null;
          cancelled_at: string | null;
          courier_id: string | null;
          delivered_at: string | null;
          delivery_fee_egp: number;
          dropoff_address: string;
          dropoff_location: unknown;
          dropoff_rough: boolean;
          group_id: string | null;
          id: string;
          note: string;
          offer_tried: string[];
          offered_to: string | null;
          offered_until: string | null;
          order_value_egp: number;
          paid_by: string | null;
          picked_up_at: string | null;
          receipt_at: string | null;
          request_ref: string | null;
          requested_at: string;
          shop_id: string;
          status: Database['public']['Enums']['order_status'];
          track_token: string;
          widened_at: string | null;
          zone_id: string;
        };
        ComputedFields: never;
        Insert: {
          shop_address?: string | null;
          value_unknown?: boolean;
          accepted_at?: string | null;
          cancelled_at?: string | null;
          courier_id?: string | null;
          delivered_at?: string | null;
          delivery_fee_egp: number;
          dropoff_address: string;
          dropoff_location: unknown;
          dropoff_rough?: boolean;
          group_id?: string | null;
          id?: string;
          note?: string;
          offer_tried?: string[];
          offered_to?: string | null;
          offered_until?: string | null;
          order_value_egp?: number;
          paid_by?: string | null;
          picked_up_at?: string | null;
          receipt_at?: string | null;
          request_ref?: string | null;
          requested_at?: string;
          shop_id: string;
          status?: Database['public']['Enums']['order_status'];
          track_token?: string;
          widened_at?: string | null;
          zone_id: string;
        };
        Update: {
          shop_address?: string | null;
          value_unknown?: boolean;
          accepted_at?: string | null;
          cancelled_at?: string | null;
          courier_id?: string | null;
          delivered_at?: string | null;
          delivery_fee_egp?: number;
          dropoff_address?: string;
          dropoff_location?: unknown;
          dropoff_rough?: boolean;
          group_id?: string | null;
          id?: string;
          note?: string;
          offer_tried?: string[];
          offered_to?: string | null;
          offered_until?: string | null;
          order_value_egp?: number;
          paid_by?: string | null;
          picked_up_at?: string | null;
          receipt_at?: string | null;
          request_ref?: string | null;
          requested_at?: string;
          shop_id?: string;
          status?: Database['public']['Enums']['order_status'];
          track_token?: string;
          widened_at?: string | null;
          zone_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'orders_courier_id_fkey';
            columns: ['courier_id'];
            isOneToOne: false;
            referencedRelation: 'couriers';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'orders_shop_id_fkey';
            columns: ['shop_id'];
            isOneToOne: false;
            referencedRelation: 'shops';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'orders_zone_id_fkey';
            columns: ['zone_id'];
            isOneToOne: false;
            referencedRelation: 'zones';
            referencedColumns: ['id'];
          },
        ];
      };
      outbound_messages: {
        Row: {
          channel: string;
          created_at: string;
          error: string | null;
          id: string;
          order_id: string;
          params: NonNullable<Json>;
          provider_id: string | null;
          sent_at: string | null;
          status: Database['public']['Enums']['message_status'];
          template: string;
          to_phone: string;
        };
        ComputedFields: never;
        Insert: {
          channel?: string;
          created_at?: string;
          error?: string | null;
          id?: string;
          order_id: string;
          params?: NonNullable<Json>;
          provider_id?: string | null;
          sent_at?: string | null;
          status?: Database['public']['Enums']['message_status'];
          template: string;
          to_phone: string;
        };
        Update: {
          channel?: string;
          created_at?: string;
          error?: string | null;
          id?: string;
          order_id?: string;
          params?: NonNullable<Json>;
          provider_id?: string | null;
          sent_at?: string | null;
          status?: Database['public']['Enums']['message_status'];
          template?: string;
          to_phone?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'outbound_messages_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: false;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          full_name: string;
          id: string;
          phone: string | null;
          role: Database['public']['Enums']['user_role'];
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          full_name?: string;
          id: string;
          phone?: string | null;
          role: Database['public']['Enums']['user_role'];
        };
        Update: {
          created_at?: string;
          full_name?: string;
          id?: string;
          phone?: string | null;
          role?: Database['public']['Enums']['user_role'];
        };
        Relationships: [];
      };
      push_tokens: {
        Row: {
          token: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          token: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          token?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'push_tokens_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      receipt_readers: {
        Row: {
          key_hash: string;
          seen_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          key_hash: string;
          seen_at?: string | null;
        };
        Update: {
          key_hash?: string;
          seen_at?: string | null;
        };
        Relationships: [];
      };
      receipt_reads: {
        Row: {
          created_at: string;
          first_words: string | null;
          id: string;
          photo: string | null;
          shop_id: string;
          state: string;
          taken_at: string | null;
          tries: number;
          words: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          first_words?: string | null;
          id?: string;
          photo?: string | null;
          shop_id: string;
          state?: string;
          taken_at?: string | null;
          tries?: number;
          words?: string | null;
        };
        Update: {
          created_at?: string;
          first_words?: string | null;
          id?: string;
          photo?: string | null;
          shop_id?: string;
          state?: string;
          taken_at?: string | null;
          tries?: number;
          words?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'receipt_reads_shop_id_fkey';
            columns: ['shop_id'];
            isOneToOne: false;
            referencedRelation: 'shops';
            referencedColumns: ['id'];
          },
        ];
      };
      relay_pairings: {
        Row: {
          expires_at: string;
          shop_id: string | null;
          token_hash: string;
        };
        ComputedFields: never;
        Insert: {
          expires_at?: string;
          shop_id?: string | null;
          token_hash: string;
        };
        Update: {
          expires_at?: string;
          shop_id?: string | null;
          token_hash?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'relay_pairings_shop_id_fkey';
            columns: ['shop_id'];
            isOneToOne: false;
            referencedRelation: 'shops';
            referencedColumns: ['id'];
          },
        ];
      };
      route_usage: {
        Row: {
          day: string;
          last_road_at: string;
          only_row: boolean;
          traffic_calls: number;
        };
        ComputedFields: never;
        Insert: {
          day?: string;
          last_road_at?: string;
          only_row?: boolean;
          traffic_calls?: number;
        };
        Update: {
          day?: string;
          last_road_at?: string;
          only_row?: boolean;
          traffic_calls?: number;
        };
        Relationships: [];
      };
      sent_automations: {
        Row: {
          key: string;
          sent_at: string;
        };
        ComputedFields: never;
        Insert: {
          key: string;
          sent_at?: string;
        };
        Update: {
          key?: string;
          sent_at?: string;
        };
        Relationships: [];
      };
      shift_marks: {
        Row: {
          courier_id: string;
          reminded_at: string | null;
          started_at: string;
        };
        ComputedFields: never;
        Insert: {
          courier_id: string;
          reminded_at?: string | null;
          started_at?: string;
        };
        Update: {
          courier_id?: string;
          reminded_at?: string | null;
          started_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'shift_marks_courier_id_fkey';
            columns: ['courier_id'];
            isOneToOne: true;
            referencedRelation: 'couriers';
            referencedColumns: ['id'];
          },
        ];
      };
      shop_customers: {
        Row: {
          address: string;
          created_at: string;
          email: string;
          id: string;
          last_order_at: string | null;
          lat: number | null;
          lng: number | null;
          name: string;
          orders_count: number;
          phone: string;
          shop_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          address?: string;
          created_at?: string;
          email?: string;
          id?: string;
          last_order_at?: string | null;
          lat?: number | null;
          lng?: number | null;
          name?: string;
          orders_count?: number;
          phone: string;
          shop_id: string;
          updated_at?: string;
        };
        Update: {
          address?: string;
          created_at?: string;
          email?: string;
          id?: string;
          last_order_at?: string | null;
          lat?: number | null;
          lng?: number | null;
          name?: string;
          orders_count?: number;
          phone?: string;
          shop_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'shop_customers_shop_id_fkey';
            columns: ['shop_id'];
            isOneToOne: false;
            referencedRelation: 'shops';
            referencedColumns: ['id'];
          },
        ];
      };
      shop_fees: {
        Row: {
          amount_egp: number;
          id: string | null;
          shop_id: string;
          updated_at: string;
          with_relay: boolean;
        };
        ComputedFields: never;
        Insert: {
          amount_egp: number;
          id?: never;
          shop_id: string;
          updated_at?: string;
          with_relay?: boolean;
        };
        Update: {
          amount_egp?: number;
          id?: never;
          shop_id?: string;
          updated_at?: string;
          with_relay?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: 'shop_fees_shop_id_fkey';
            columns: ['shop_id'];
            isOneToOne: true;
            referencedRelation: 'shops';
            referencedColumns: ['id'];
          },
        ];
      };
      shop_relays: {
        Row: {
          created_at: string;
          key_hash: string;
          seen_at: string | null;
          shop_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          key_hash: string;
          seen_at?: string | null;
          shop_id: string;
        };
        Update: {
          created_at?: string;
          key_hash?: string;
          seen_at?: string | null;
          shop_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'shop_relays_shop_id_fkey';
            columns: ['shop_id'];
            isOneToOne: true;
            referencedRelation: 'shops';
            referencedColumns: ['id'];
          },
        ];
      };
      shop_staff: {
        Row: {
          admin_id: string | null;
          created_at: string;
          id: string;
          name: string;
          phone: string;
          shop_id: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          admin_id?: string | null;
          created_at?: string;
          id?: string;
          name: string;
          phone: string;
          shop_id: string;
          user_id?: string | null;
        };
        Update: {
          admin_id?: string | null;
          created_at?: string;
          id?: string;
          name?: string;
          phone?: string;
          shop_id?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'shop_staff_admin_id_fkey';
            columns: ['admin_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'shop_staff_shop_id_fkey';
            columns: ['shop_id'];
            isOneToOne: false;
            referencedRelation: 'shops';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'shop_staff_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      shops: {
        Row: {
          is_restaurant: boolean;
          accepts: string[];
          address_text: string;
          category: string;
          created_at: string;
          id: string;
          location: unknown;
          name: string;
          owner_id: string;
          phone: string | null;
          sla_minutes: number | null;
          status: Database['public']['Enums']['shop_status'];
          zone_id: string;
        };
        ComputedFields: never;
        Insert: {
          is_restaurant?: boolean;
          accepts?: string[];
          address_text?: string;
          category?: string;
          created_at?: string;
          id?: string;
          location: unknown;
          name: string;
          owner_id: string;
          phone?: string | null;
          sla_minutes?: number | null;
          status?: Database['public']['Enums']['shop_status'];
          zone_id: string;
        };
        Update: {
          is_restaurant?: boolean;
          accepts?: string[];
          address_text?: string;
          category?: string;
          created_at?: string;
          id?: string;
          location?: unknown;
          name?: string;
          owner_id?: string;
          phone?: string | null;
          sla_minutes?: number | null;
          status?: Database['public']['Enums']['shop_status'];
          zone_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'shops_owner_id_fkey';
            columns: ['owner_id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'shops_zone_id_fkey';
            columns: ['zone_id'];
            isOneToOne: false;
            referencedRelation: 'zones';
            referencedColumns: ['id'];
          },
        ];
      };
      signup_attempts: {
        Row: {
          at: string;
          ip: string;
        };
        ComputedFields: never;
        Insert: {
          at?: string;
          ip: string;
        };
        Update: {
          at?: string;
          ip?: string;
        };
        Relationships: [];
      };
      signup_requests: {
        Row: {
          terms_accepted_at: string | null;
          terms_cut_pct: number | null;
          terms_late_min: number | null;
          license_path: string | null;
          national_id_path: string | null;
          plate_number: string;
          area: string;
          created_at: string;
          id: string;
          name: string;
          phone: string;
          role: Database['public']['Enums']['user_role'];
        };
        ComputedFields: never;
        Insert: {
          terms_accepted_at?: string | null;
          terms_cut_pct?: number | null;
          terms_late_min?: number | null;
          license_path?: string | null;
          national_id_path?: string | null;
          plate_number?: string;
          area?: string;
          created_at?: string;
          id?: string;
          name: string;
          phone: string;
          role: Database['public']['Enums']['user_role'];
        };
        Update: {
          terms_accepted_at?: string | null;
          terms_cut_pct?: number | null;
          terms_late_min?: number | null;
          license_path?: string | null;
          national_id_path?: string | null;
          plate_number?: string;
          area?: string;
          created_at?: string;
          id?: string;
          name?: string;
          phone?: string;
          role?: Database['public']['Enums']['user_role'];
        };
        Relationships: [];
      };
      subscriptions: {
        Row: {
          amount_egp: number;
          created_at: string;
          ends_on: string;
          id: string;
          method: Database['public']['Enums']['payment_method'];
          recorded_by: string | null;
          shop_id: string;
          starts_on: string;
          with_relay: boolean;
        };
        ComputedFields: never;
        Insert: {
          amount_egp: number;
          created_at?: string;
          ends_on: string;
          id?: string;
          method: Database['public']['Enums']['payment_method'];
          recorded_by?: string | null;
          shop_id: string;
          starts_on: string;
          with_relay?: boolean;
        };
        Update: {
          amount_egp?: number;
          created_at?: string;
          ends_on?: string;
          id?: string;
          method?: Database['public']['Enums']['payment_method'];
          recorded_by?: string | null;
          shop_id?: string;
          starts_on?: string;
          with_relay?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: 'subscriptions_recorded_by_fkey';
            columns: ['recorded_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'subscriptions_shop_id_fkey';
            columns: ['shop_id'];
            isOneToOne: false;
            referencedRelation: 'shops';
            referencedColumns: ['id'];
          },
        ];
      };
      support_tickets: {
        Row: {
          body: string;
          created_at: string;
          id: string;
          kind: string;
          order_id: string | null;
          replied_at: string | null;
          reply: string | null;
          status: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          created_at?: string;
          id?: string;
          kind: string;
          order_id?: string | null;
          replied_at?: string | null;
          reply?: string | null;
          status?: string;
          user_id: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          id?: string;
          kind?: string;
          order_id?: string | null;
          replied_at?: string | null;
          reply?: string | null;
          status?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'support_tickets_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: false;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'support_tickets_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      unpaid_starts: {
        Row: {
          courier_id: string;
          day: string;
          noted_at: string;
          reminded_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          courier_id: string;
          day: string;
          noted_at?: string;
          reminded_at?: string | null;
        };
        Update: {
          courier_id?: string;
          day?: string;
          noted_at?: string;
          reminded_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'unpaid_starts_courier_id_fkey';
            columns: ['courier_id'];
            isOneToOne: false;
            referencedRelation: 'couriers';
            referencedColumns: ['id'];
          },
        ];
      };
      whatsapp_logins: {
        Row: {
          confirmed_at: string | null;
          created_at: string;
          phone: string;
          ticket: string;
          word: string;
        };
        ComputedFields: never;
        Insert: {
          confirmed_at?: string | null;
          created_at?: string;
          phone: string;
          ticket?: string;
          word: string;
        };
        Update: {
          confirmed_at?: string | null;
          created_at?: string;
          phone?: string;
          ticket?: string;
          word?: string;
        };
        Relationships: [];
      };
      zones: {
        Row: {
          boundary: unknown;
          created_at: string;
          id: string;
          is_active: boolean;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          boundary?: unknown;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name: string;
        };
        Update: {
          boundary?: unknown;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      accept_order: {
        Args: { p_order: string };
        Returns: {
          accepted_at: string | null;
          cancelled_at: string | null;
          courier_id: string | null;
          delivered_at: string | null;
          delivery_fee_egp: number;
          dropoff_address: string;
          dropoff_location: unknown;
          dropoff_rough: boolean;
          id: string;
          note: string;
          offer_tried: string[];
          offered_to: string | null;
          offered_until: string | null;
          order_value_egp: number;
          paid_by: string | null;
          picked_up_at: string | null;
          receipt_at: string | null;
          requested_at: string;
          shop_id: string;
          status: Database['public']['Enums']['order_status'];
          track_token: string;
          widened_at: string | null;
          zone_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'orders';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      accept_shop_invite: { Args: { p_invite: string }; Returns: undefined };
      add_shop_staff: { Args: { p_name: string; p_phone: string }; Returns: string };
      admin_action_log: {
        Args: { p_limit?: number };
        Returns: {
          action: string;
          actor: string;
          at: string;
          details: Json;
          id: number;
          target_name: string;
        }[];
      };
      admin_add_account: {
        Args: {
          p_approved?: boolean;
          p_category?: string;
          p_name: string;
          p_phone: string;
          p_plate?: string;
          p_role: Database['public']['Enums']['user_role'];
          p_zone: string;
        };
        Returns: string;
      };
      admin_answer_ticket: {
        Args: { p_close: boolean; p_reply: string; p_ticket: string };
        Returns: undefined;
      };
      admin_assign_order: {
        Args: { p_courier: string; p_order: string };
        Returns: {
          accepted_at: string | null;
          cancelled_at: string | null;
          courier_id: string | null;
          delivered_at: string | null;
          delivery_fee_egp: number;
          dropoff_address: string;
          dropoff_location: unknown;
          dropoff_rough: boolean;
          id: string;
          note: string;
          offer_tried: string[];
          offered_to: string | null;
          offered_until: string | null;
          order_value_egp: number;
          paid_by: string | null;
          picked_up_at: string | null;
          receipt_at: string | null;
          requested_at: string;
          shop_id: string;
          status: Database['public']['Enums']['order_status'];
          track_token: string;
          widened_at: string | null;
          zone_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'orders';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_check_email: { Args: { p_email: string }; Returns: string };
      admin_clear_mail_settings: { Args: Record<PropertyKey, never>; Returns: undefined };
      admin_complete_order: {
        Args: { p_order: string };
        Returns: {
          accepted_at: string | null;
          cancelled_at: string | null;
          courier_id: string | null;
          delivered_at: string | null;
          delivery_fee_egp: number;
          dropoff_address: string;
          dropoff_location: unknown;
          dropoff_rough: boolean;
          id: string;
          note: string;
          offer_tried: string[];
          offered_to: string | null;
          offered_until: string | null;
          order_value_egp: number;
          paid_by: string | null;
          picked_up_at: string | null;
          receipt_at: string | null;
          requested_at: string;
          shop_id: string;
          status: Database['public']['Enums']['order_status'];
          track_token: string;
          widened_at: string | null;
          zone_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'orders';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_confirm_fee_transfer: { Args: { p_id: string }; Returns: undefined };
      admin_courier_cash: {
        Args: { p_courier?: string };
        Returns: {
          amount_egp: number;
          courier_id: string;
          courier_name: string;
          courier_phone: string;
          delivered_at: string;
          order_id: string;
          shop_id: string;
          shop_name: string;
        }[];
      };
      admin_courier_ratings: {
        Args: Record<PropertyKey, never>;
        Returns: {
          average: number;
          courier_id: string;
          ratings: number;
        }[];
      };
      admin_customer_ratings: {
        Args: Record<PropertyKey, never>;
        Returns: {
          average: number;
          courier_id: string;
          ratings: number;
        }[];
      };
      admin_delete_invite: { Args: { p_invite: string }; Returns: undefined };
      admin_delete_payment: { Args: { p_id: string; p_kind: string }; Returns: undefined };
      admin_delete_signup: { Args: { p_request: string }; Returns: undefined };
      admin_delete_zone: { Args: { p_zone: string }; Returns: undefined };
      admin_end_shift: { Args: { p_courier: string }; Returns: undefined };
      admin_erase_user: { Args: { p_user: string }; Returns: undefined };
      admin_fee_transfers: {
        Args: Record<PropertyKey, never>;
        Returns: {
          amount_egp: number;
          amount_found: number;
          confirmed_via: string;
          courier_id: string;
          day: string;
          id: string;
          name: string;
          phone: string;
          sent_at: string;
          sent_by: string;
          shop_id: string;
          state: string;
        }[];
      };
      admin_grant: { Args: { p_name: string; p_user: string }; Returns: undefined };
      admin_list: {
        Args: Record<PropertyKey, never>;
        Returns: {
          email: string;
          full_name: string;
          is_super: boolean;
          last_sign_in_at: string;
          two_step: boolean;
          user_id: string;
        }[];
      };
      admin_log_problems: {
        Args: { p_app?: string; p_since: string };
        Returns: {
          app: string;
          event: string;
          fingerprint: string;
          first_at: string;
          last_at: string;
          last_screen: string;
          last_version: string;
          level: string;
          message: string;
          people: number;
          times: number;
        }[];
      };
      admin_late_orders: {
        Args: never
        Returns: {
          amount_egp: number
          arrival_known: boolean
          courier_id: string
          courier_name: string
          delivered_at: string
          minutes: number
          order_id: string
          received_at: string
          shop_name: string
          warning: boolean
        }[]
      }
      admin_login_codes: {
        Args: Record<PropertyKey, never>;
        Returns: {
          code: string;
          created_at: string;
          name: string;
          phone: string;
          role: Database['public']['Enums']['user_role'];
        }[];
      };
      admin_login_email: { Args: { p_phone: string }; Returns: string };
      admin_mail_settings: {
        Args: Record<PropertyKey, never>;
        Returns: {
          sender_email: string;
          sender_name: string;
        }[];
      };
      admin_map_couriers: {
        Args: Record<PropertyKey, never>;
        Returns: {
          active_order: string;
          courier_id: string;
          full_name: string;
          has_day_pass: boolean;
          is_available: boolean;
          lat: number;
          lng: number;
          phone: string;
          plate_number: string;
          seen_at: string;
          zone_name: string;
        }[];
      };
      admin_map_orders: {
        Args: Record<PropertyKey, never>;
        Returns: {
          courier_id: string;
          dropoff_address: string;
          dropoff_lat: number;
          dropoff_lng: number;
          order_id: string;
          requested_at: string;
          shop_lat: number;
          shop_lng: number;
          shop_name: string;
          status: Database['public']['Enums']['order_status'];
        }[];
      };
      admin_push_tokens: { Args: Record<PropertyKey, never>; Returns: string[] };
      admin_reassign_order: {
        Args: { p_from: string; p_order: string; p_to: string };
        Returns: {
          accepted_at: string | null;
          cancelled_at: string | null;
          courier_id: string | null;
          delivered_at: string | null;
          delivery_fee_egp: number;
          dropoff_address: string;
          dropoff_location: unknown;
          dropoff_rough: boolean;
          id: string;
          note: string;
          offer_tried: string[];
          offered_to: string | null;
          offered_until: string | null;
          order_value_egp: number;
          paid_by: string | null;
          picked_up_at: string | null;
          receipt_at: string | null;
          requested_at: string;
          shop_id: string;
          status: Database['public']['Enums']['order_status'];
          track_token: string;
          widened_at: string | null;
          zone_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'orders';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_refuse_fee_transfer: { Args: { p_id: string }; Returns: undefined };
      admin_relay_link: {
        Args: Record<PropertyKey, never>;
        Returns: {
          created_at: string;
          seen_at: string;
        }[];
      };
      admin_remove: { Args: { p_user: string }; Returns: undefined };
      admin_report: { Args: { p_from: string; p_to: string }; Returns: Json };
      admin_save_auto_logout: {
        Args: {
          p_admin: boolean;
          p_courier: boolean;
          p_from: number;
          p_idle_min: number;
          p_shop: boolean;
          p_to: number;
        };
        Returns: undefined;
      };
      admin_save_automations: {
        Args: {
          p_auto_dispatch: boolean;
          p_day_summary: boolean;
          p_late_accept_min: number;
          p_late_delivery_min: number;
          p_late_pickup_min: number;
          p_offer_seconds: number;
        };
        Returns: undefined;
      };
      admin_save_courier: {
        Args: { p_courier: string; p_name: string; p_phone: string; p_plate: string; p_zone: string };
        Returns: undefined;
      };
      admin_save_delivery_sla: { Args: { p_minutes: number }; Returns: undefined };
      admin_save_mail_settings: {
        Args: { p_password?: string; p_sender_email: string; p_sender_name: string };
        Returns: undefined;
      };
      admin_save_settings: {
        Args: {
          p_delivery_code: boolean;
          p_radius_m: number;
          p_wide_radius_m: number;
          p_widen_after_s: number;
        };
        Returns: undefined;
      };
      admin_save_shop: {
        Args: {
          p_address: string;
          p_category: string;
          p_name: string;
          p_phone: string;
          p_shop: string;
          p_zone: string;
        };
        Returns: undefined;
      };
      admin_save_shop_transfer_settings: { Args: { p_link?: string; p_number: string }; Returns: undefined };
      admin_save_transfer_settings: {
        Args: { p_fee: number; p_link?: string; p_number: string };
        Returns: undefined;
      };
      admin_save_zone: {
        Args: { p_active: boolean; p_boundary: Json; p_name: string; p_zone: string };
        Returns: string;
      };
      admin_set_courier_status: {
        Args: { p_courier: string; p_status: Database['public']['Enums']['courier_status'] };
        Returns: {
          created_at: string;
          id: string;
          is_available: boolean;
          license_path: string | null;
          national_id_path: string | null;
          plate_number: string;
          status: Database['public']['Enums']['courier_status'];
          zone_id: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'couriers';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_set_launch_campaign: { Args: { p_on: boolean }; Returns: undefined };
      admin_set_login_email: {
        Args: { p_email: string; p_phone: string; p_welcome?: boolean };
        Returns: undefined;
      };
      admin_set_shop_fee: {
        Args: { p_amount: number; p_shop: string; p_with_relay?: boolean };
        Returns: undefined;
      };
      admin_set_shop_sla: { Args: { p_minutes: number; p_shop: string }; Returns: undefined };
      admin_set_shop_status: {
        Args: { p_shop: string; p_status: Database['public']['Enums']['shop_status'] };
        Returns: {
          accepts: string[];
          address_text: string;
          category: string;
          created_at: string;
          id: string;
          location: unknown;
          name: string;
          owner_id: string;
          phone: string | null;
          sla_minutes: number | null;
          status: Database['public']['Enums']['shop_status'];
          zone_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'shops';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_set_user_role: {
        Args: { p_role: Database['public']['Enums']['user_role']; p_user: string };
        Returns: {
          created_at: string;
          full_name: string;
          id: string;
          phone: string | null;
          role: Database['public']['Enums']['user_role'];
        };
        SetofOptions: {
          from: '*';
          to: 'profiles';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_shop_customer_count: { Args: { p_shop: string }; Returns: number };
      admin_shop_transfers: {
        Args: Record<PropertyKey, never>;
        Returns: {
          amount_egp: number;
          amount_found: number;
          courier_name: string;
          dropoff_address: string;
          order_id: string;
          received_at: string;
          received_via: string;
          sent_at: string;
          shop_id: string;
          shop_name: string;
          state: string;
        }[];
      };
      admin_weekly_numbers: { Args: { p_weeks?: number }; Returns: Json };
      admin_zones: {
        Args: Record<PropertyKey, never>;
        Returns: {
          boundary: Json;
          couriers: number;
          id: string;
          is_active: boolean;
          name: string;
          shops: number;
          shops_outside: number;
        }[];
      };
      advance_offers: { Args: Record<PropertyKey, never>; Returns: number };
      advance_order: {
        Args: { p_order: string; p_status: Database['public']['Enums']['order_status'] };
        Returns: {
          accepted_at: string | null;
          cancelled_at: string | null;
          courier_id: string | null;
          delivered_at: string | null;
          delivery_fee_egp: number;
          dropoff_address: string;
          dropoff_location: unknown;
          dropoff_rough: boolean;
          id: string;
          note: string;
          offer_tried: string[];
          offered_to: string | null;
          offered_until: string | null;
          order_value_egp: number;
          paid_by: string | null;
          picked_up_at: string | null;
          receipt_at: string | null;
          requested_at: string;
          shop_id: string;
          status: Database['public']['Enums']['order_status'];
          track_token: string;
          widened_at: string | null;
          zone_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'orders';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      alert_late_orders: { Args: Record<PropertyKey, never>; Returns: number };
      attach_order_receipt: { Args: { p_order: string }; Returns: undefined };
      attach_order_transfer: { Args: { p_order: string; p_together?: boolean }; Returns: undefined };
      awaits_transfer: { Args: { p_order: string }; Returns: boolean };
      cairo_today: { Args: Record<PropertyKey, never>; Returns: string };
      can_see_order: { Args: { p_order: string }; Returns: boolean };
      cancel_order: {
        Args: { p_order: string };
        Returns: {
          accepted_at: string | null;
          cancelled_at: string | null;
          courier_id: string | null;
          delivered_at: string | null;
          delivery_fee_egp: number;
          dropoff_address: string;
          dropoff_location: unknown;
          dropoff_rough: boolean;
          id: string;
          note: string;
          offer_tried: string[];
          offered_to: string | null;
          offered_until: string | null;
          order_value_egp: number;
          paid_by: string | null;
          picked_up_at: string | null;
          receipt_at: string | null;
          requested_at: string;
          shop_id: string;
          status: Database['public']['Enums']['order_status'];
          track_token: string;
          widened_at: string | null;
          zone_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'orders';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      carries_order_of_file: { Args: { p_name: string }; Returns: boolean };
      change_login_phone: { Args: { p_phone: string; p_user: string }; Returns: undefined };
      check_pay_to: { Args: { p_link: string; p_number: string }; Returns: undefined };
      claim_account_mail: {
        Args: { p_id: string };
        Returns: {
          code: string;
          email: string;
          kind: string;
          name: string;
          phone: string;
          role: Database['public']['Enums']['user_role'];
        }[];
      };
      claim_order_mail: {
        Args: { p_id: string };
        Returns: {
          code: string;
          courier_name: string;
          customer_name: string;
          email: string;
          shop_name: string;
          track_token: string;
        }[];
      };
      claim_order_route: {
        Args: { p_order: string };
        Returns: {
          customer_lat: number;
          customer_lng: number;
          from_lat: number;
          from_lng: number;
          road_ok: boolean;
          shop_lat: number;
          shop_lng: number;
          status: Database['public']['Enums']['order_status'];
          traffic_ok: boolean;
        }[];
      };
      confirm_fee_transfer: { Args: { p_by: string; p_id: string; p_via: string }; Returns: undefined };
      confirm_whatsapp_login: { Args: { p_phone: string; p_text: string }; Returns: boolean };
      courier_board: {
        Args: Record<PropertyKey, never>;
        Returns: {
          accepted_at: string;
          customer_name: string;
          customer_phone: string;
          delivery_fee_egp: number;
          distance_m: number;
          dropoff_address: string;
          dropoff_lat: number;
          dropoff_lng: number;
          has_receipt: boolean;
          id: string;
          mine: boolean;
          needs_code: boolean;
          note: string;
          offer_until: string;
          order_value_egp: number;
          picked_up_at: string;
          requested_at: string;
          shop_address: string;
          shop_lat: number;
          shop_lng: number;
          shop_name: string;
          shop_phone: string;
          status: Database['public']['Enums']['order_status'];
        }[];
      };
      courier_cash: {
        Args: Record<PropertyKey, never>;
        Returns: {
          amount_egp: number;
          delivered_at: string;
          dropoff_address: string;
          order_id: string;
          paid_by: string;
          shop_id: string;
          shop_name: string;
          shop_phone: string;
          transfer_state: string;
        }[];
      };
      courier_customer_rating: {
        Args: { p_courier: string };
        Returns: {
          average: number;
          ratings: number;
        }[];
      };
      courier_fee: {
        Args: Record<PropertyKey, never>;
        Returns: {
          amount_egp: number;
          amount_found: number;
          fee_egp: number;
          paid: boolean;
          pay_link: string;
          pay_number: string;
          sent_at: string;
          state: string;
          transfer_id: string;
        }[];
      };
      courier_groups: {
        Args: Record<PropertyKey, never>;
        Returns: {
          group_id: string;
          order_id: string;
        }[];
      };
      courier_has_day_pass: { Args: { p_courier: string }; Returns: boolean };
      courier_payments: {
        Args: Record<PropertyKey, never>;
        Returns: {
          accepts: string[];
          order_id: string;
          paid_by: string;
          transfer_state: string;
        }[];
      };
      courier_send_fee: { Args: { p_id: string }; Returns: undefined };
      courier_serves_my_shop: { Args: { p_courier: string }; Returns: boolean };
      create_order: {
        Args: {
          p_customer_name?: string;
          p_customer_phone: string;
          p_delivery_fee: number;
          p_dropoff_address: string;
          p_dropoff_lat: number;
          p_dropoff_lng: number;
          p_note?: string;
          p_order_value?: number;
        };
        Returns: {
          accepted_at: string | null;
          cancelled_at: string | null;
          courier_id: string | null;
          delivered_at: string | null;
          delivery_fee_egp: number;
          dropoff_address: string;
          dropoff_location: unknown;
          dropoff_rough: boolean;
          id: string;
          note: string;
          offer_tried: string[];
          offered_to: string | null;
          offered_until: string | null;
          order_value_egp: number;
          paid_by: string | null;
          picked_up_at: string | null;
          receipt_at: string | null;
          requested_at: string;
          shop_id: string;
          status: Database['public']['Enums']['order_status'];
          track_token: string;
          widened_at: string | null;
          zone_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'orders';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      delete_shop_customer: { Args: { p_customer: string }; Returns: undefined };
      deliver_order: { Args: { p_code: string; p_order: string }; Returns: string };
      dispatch_push_tokens: { Args: { p_order: string }; Returns: string[] };
      end_admin_sessions: { Args: { p_user: string }; Returns: undefined };
      eta_handover_s: { Args: { p_shop: string }; Returns: number };
      eta_pace: { Args: { p_source: string }; Returns: number };
      finish_receipt: { Args: { p_id: string; p_key: string; p_words: string }; Returns: undefined };
      first_time: { Args: { p_key: string }; Returns: boolean };
      has_fee_file: { Args: { p_id: string }; Returns: boolean };
      i_own_shop: { Args: { p_shop: string }; Returns: boolean };
      import_shop_customers: { Args: { p_rows: Json }; Returns: number };
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_admin_relay: { Args: { p_key: string }; Returns: boolean };
      is_receipt_reader: { Args: { p_key: string }; Returns: boolean };
      is_super_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      latest_apps: {
        Args: Record<PropertyKey, never>;
        Returns: {
          app: string;
          build: number;
          created_at: string;
          size_bytes: number;
          url: string;
          version: string;
        }[];
      };
      log_events: { Args: { p_context: Json; p_events: Json }; Returns: number };
      mail_sender: {
        Args: Record<PropertyKey, never>;
        Returns: {
          password: string;
          sender_email: string;
          sender_name: string;
        }[];
      };
      make_admin_relay_key: { Args: Record<PropertyKey, never>; Returns: string };
      make_admin_relay_pairing: { Args: Record<PropertyKey, never>; Returns: string };
      make_relay_key: { Args: Record<PropertyKey, never>; Returns: string };
      make_relay_pairing: { Args: Record<PropertyKey, never>; Returns: string };
      minutes_ar: { Args: { p_minutes: number }; Returns: string };
      my_account_invite: {
        Args: Record<PropertyKey, never>;
        Returns: {
          category: string;
          name: string;
          zone_id: string;
        }[];
      };
      my_courier_rating: {
        Args: Record<PropertyKey, never>;
        Returns: {
          average: number;
          ratings: number;
        }[];
      };
      my_courier_zone: { Args: Record<PropertyKey, never>; Returns: string };
      my_day_pass: { Args: Record<PropertyKey, never>; Returns: boolean };
      my_day_summary: {
        Args: Record<PropertyKey, never>;
        Returns: {
          delivered: number;
          fees_egp: number;
        }[];
      };
      my_owned_shop: { Args: Record<PropertyKey, never>; Returns: string };
      my_relay_plan: { Args: Record<PropertyKey, never>; Returns: boolean };
      my_shop: {
        Args: Record<PropertyKey, never>;
        Returns: {
          accepts: string[];
          address_text: string;
          category: string;
          created_at: string;
          id: string;
          location: unknown;
          name: string;
          owner_id: string;
          phone: string | null;
          sla_minutes: number | null;
          status: Database['public']['Enums']['shop_status'];
          zone_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'shops';
          isOneToOne: true;
          isSetofReturn: true;
        };
      };
      my_shop_id: { Args: Record<PropertyKey, never>; Returns: string };
      my_shop_invites: {
        Args: Record<PropertyKey, never>;
        Returns: {
          id: string;
          shop_name: string;
        }[];
      };
      my_shop_location: {
        Args: Record<PropertyKey, never>;
        Returns: {
          lat: number;
          lng: number;
        }[];
      };
      my_shop_subscription: {
        Args: Record<PropertyKey, never>;
        Returns: {
          ends_on: string;
          starts_on: string;
        }[];
      };
      nearby_available_couriers: {
        Args: { p_order: string; p_radius_m?: number };
        Returns: {
          courier_id: string;
          distance_m: number;
        }[];
      };
      nearest_free_courier: { Args: { p_shop: string; p_tried: string[]; p_zone: string }; Returns: string };
      new_relay_pairing: { Args: { p_shop: string }; Returns: string };
      note_receipt: { Args: { p_id: string; p_key: string; p_words: string }; Returns: undefined };
      note_unpaid_start: { Args: Record<PropertyKey, never>; Returns: undefined };
      open_ticket: { Args: { p_body: string; p_kind: string; p_order?: string }; Returns: string };
      order_eta: {
        Args: { p_order: string };
        Returns: {
          arrive_from: string;
          arrive_to: string;
          pickup_from: string;
          pickup_to: string;
          traffic: boolean;
        }[];
      };
      order_has_no_pin: { Args: { p_order: string }; Returns: boolean };
      order_has_pin: { Args: { p_order: string }; Returns: boolean };
      order_open_to: {
        Args: { p_courier: string; p_offered_to: string; p_offered_until: string };
        Returns: boolean;
      };
      order_reaches: {
        Args: { p_courier: unknown; p_requested_at: string; p_seen_at: string; p_shop: unknown };
        Returns: boolean;
      };
      order_receipt_file: { Args: { p_token: string }; Returns: string };
      own_fee_file: { Args: { p_name: string }; Returns: boolean };
      owns_shop: { Args: { p_shop: string }; Returns: boolean };
      phone_digits: { Args: { p_phone: string }; Returns: string };
      phone_is_taken: { Args: { p_except?: string; p_phone: string }; Returns: boolean };
      phone_registered_for: { Args: { p_app: string; p_phone: string }; Returns: boolean };
      public_location_request: {
        Args: { p_token: string };
        Returns: {
          answered: boolean;
          shop_lat: number;
          shop_lng: number;
          shop_name: string;
        }[];
      };
      public_order_eta: {
        Args: { p_token: string };
        Returns: {
          arrive_from: string;
          arrive_to: string;
          traffic: boolean;
        }[];
      };
      public_order_rating: {
        Args: { p_token: string };
        Returns: {
          average: number;
          my_stars: number;
          ratings: number;
        }[];
      };
      public_order_track: {
        Args: { p_token: string };
        Returns: {
          accepted_at: string;
          cancelled_at: string;
          courier_lat: number;
          courier_lng: number;
          courier_name: string;
          courier_seen_at: string;
          delivered_at: string;
          delivery_code: string;
          dropoff_lat: number;
          dropoff_lng: number;
          has_receipt: boolean;
          picked_up_at: string;
          requested_at: string;
          shop_lat: number;
          shop_lng: number;
          shop_name: string;
          shop_phone: string;
          status: Database['public']['Enums']['order_status'];
        }[];
      };
      public_rate_courier: { Args: { p_stars: number; p_token: string }; Returns: undefined };
      purge_app_logs: { Args: Record<PropertyKey, never>; Returns: undefined };
      purge_old_location_pings: { Args: Record<PropertyKey, never>; Returns: number };
      queue_account_mail: { Args: { p_kind: string; p_phone: string }; Returns: undefined };
      rate_courier: { Args: { p_comment?: string; p_order: string; p_stars: number }; Returns: undefined };
      read_receipt: { Args: { p_photo: string }; Returns: string };
      receipt_read: {
        Args: { p_id: string };
        Returns: {
          first_words: string;
          state: string;
          words: string;
        }[];
      };
      receipt_reader_ready: { Args: Record<PropertyKey, never>; Returns: boolean };
      record_day_pass: {
        Args: {
          p_amount: number;
          p_courier: string;
          p_date?: string;
          p_method?: Database['public']['Enums']['payment_method'];
        };
        Returns: {
          amount_egp: number;
          courier_id: string;
          created_at: string;
          id: string;
          method: Database['public']['Enums']['payment_method'];
          pass_date: string;
          recorded_by: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'courier_day_passes';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      record_subscription_payment: {
        Args: {
          p_amount: number;
          p_ends_on: string;
          p_method: Database['public']['Enums']['payment_method'];
          p_shop: string;
          p_starts_on: string;
          p_with_relay?: boolean;
        };
        Returns: {
          amount_egp: number;
          created_at: string;
          ends_on: string;
          id: string;
          method: Database['public']['Enums']['payment_method'];
          recorded_by: string | null;
          shop_id: string;
          starts_on: string;
          with_relay: boolean;
        };
        SetofOptions: {
          from: '*';
          to: 'subscriptions';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      register_courier: {
        Args: { p_plate: string; p_zone: string };
        Returns: {
          created_at: string;
          id: string;
          is_available: boolean;
          license_path: string | null;
          national_id_path: string | null;
          plate_number: string;
          status: Database['public']['Enums']['courier_status'];
          zone_id: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'couriers';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      register_push_token: { Args: { p_token: string }; Returns: undefined };
      register_shop: {
        Args: {
          p_address: string;
          p_category: string;
          p_lat: number;
          p_lng: number;
          p_name: string;
          p_phone?: string;
          p_zone: string;
        };
        Returns: {
          accepts: string[];
          address_text: string;
          category: string;
          created_at: string;
          id: string;
          location: unknown;
          name: string;
          owner_id: string;
          phone: string | null;
          sla_minutes: number | null;
          status: Database['public']['Enums']['shop_status'];
          zone_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'shops';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      relay_claim_pairing: { Args: { p_token: string }; Returns: string };
      relay_fee_result: {
        Args: { p_amount: number; p_id: string; p_sent_at: string; p_state: string };
        Returns: string;
      };
      relay_link: {
        Args: Record<PropertyKey, never>;
        Returns: {
          created_at: string;
          seen_at: string;
        }[];
      };
      relay_pairing_info: {
        Args: { p_token: string };
        Returns: {
          admin: boolean;
          shop_name: string;
        }[];
      };
      relay_shop: { Args: { p_key: string }; Returns: string };
      relay_transfer_file: { Args: { p_id: string; p_key: string }; Returns: string };
      relay_transfer_result: {
        Args: { p_amount?: number; p_id: string; p_key: string; p_sent_at: string; p_state: string };
        Returns: string;
      };
      relay_transfers: {
        Args: { p_key: string };
        Returns: {
          amount_egp: number;
          id: string;
          sent_at: string;
        }[];
      };
      remember_customer: {
        Args: {
          p_address: string;
          p_counts: boolean;
          p_lat: number;
          p_lng: number;
          p_name: string;
          p_phone: string;
          p_shop: string;
        };
        Returns: undefined;
      };
      remind_idle_shifts: { Args: Record<PropertyKey, never>; Returns: number };
      remind_subscriptions: { Args: { p_today: string }; Returns: number };
      remind_unpaid_starts: { Args: Record<PropertyKey, never>; Returns: number };
      remove_admin_relay_key: { Args: Record<PropertyKey, never>; Returns: undefined };
      remove_relay_key: { Args: Record<PropertyKey, never>; Returns: undefined };
      remove_shop_staff: { Args: { p_staff: string }; Returns: undefined };
      admin_save_delivery_rules: {
        Args: { p_late_cut?: number; p_late_min?: number; p_auto: boolean; p_fixed: number; p_full: number; p_min: number; p_range_m: number; p_restaurant: number; p_span_m: number };
        Returns: undefined;
      };
      admin_set_restaurant: {
        Args: { p_on: boolean; p_shop: string };
        Returns: undefined;
      };
      courier_fill_from_receipt: {
        Args: { p_address?: string; p_lat?: number; p_lng?: number; p_name?: string; p_phone?: string; p_read: string; p_rough?: boolean; p_value?: number };
        Returns: string[];
      };
      courier_late_cuts: {
        Args: Record<PropertyKey, never>;
        Returns: { amount_egp: number; delivered_at: string; order_id: string; shop_id: string; shop_name: string; shop_phone: string }[];
      };
      shop_late_cuts: {
        Args: Record<PropertyKey, never>;
        Returns: {
          amount_egp: number;
          courier_id: string;
          courier_name: string;
          courier_phone: string;
          delivered_at: string;
          dropoff_address: string;
          order_id: string;
          received_at: string;
        }[];
      };
      shop_receive_late_cuts: {
        Args: { p_orders: string[] };
        Returns: number;
      };
      courier_read_receipt: {
        Args: { p_order: string; p_photo: string };
        Returns: string;
      };
      customer_messages_on: {
        Args: never;
        Returns: boolean;
      };
      delivery_fee_quote: {
        Args: { p_lat?: number; p_lng?: number };
        Returns: { fee: number; how: string }[];
      };
      accept_courier_terms: {
        Args: { p_cut: number; p_minutes: number };
        Returns: undefined;
      };
      courier_terms: {
        Args: Record<PropertyKey, never>;
        Returns: { accepted: boolean; cut: number; minutes: number }[];
      };
      request_courier_signup: {
        Args: { p_terms_cut?: number; p_terms_min?: number; p_area?: string; p_license?: boolean; p_name: string; p_phone: string; p_plate: string; p_upload: string; p_website?: string };
        Returns: undefined;
      };
      request_courier: {
        Args: {
          p_customer_name?: string;
          p_customer_phone: string;
          p_delivery_fee: number;
          p_dropoff_address: string;
          p_dropoff_lat?: number;
          p_dropoff_lng?: number;
          p_dropoff_rough?: boolean;
          p_note?: string;
          p_order_value?: number;
          p_request_ref?: string;
        };
        Returns: {
          accepted_at: string | null;
          cancelled_at: string | null;
          courier_id: string | null;
          delivered_at: string | null;
          delivery_fee_egp: number;
          dropoff_address: string;
          dropoff_location: unknown;
          dropoff_rough: boolean;
          id: string;
          note: string;
          offer_tried: string[];
          offered_to: string | null;
          offered_until: string | null;
          order_value_egp: number;
          paid_by: string | null;
          picked_up_at: string | null;
          receipt_at: string | null;
          requested_at: string;
          shop_id: string;
          status: Database['public']['Enums']['order_status'];
          track_token: string;
          widened_at: string | null;
          zone_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'orders';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      request_customer_location: {
        Args: { p_phone: string };
        Returns: {
          id: string;
          shop_name: string;
          token: string;
        }[];
      };
      request_order_route: { Args: { p_order: string }; Returns: undefined };
      request_signup: {
        Args: { p_area?: string; p_name: string; p_phone: string; p_role: string; p_website?: string };
        Returns: undefined;
      };
      run_hourly_automations: { Args: { p_now?: string }; Returns: undefined };
      safe_timestamptz: { Args: { p: string }; Returns: string };
      save_my_locations: { Args: { p_points: Json }; Returns: number };
      save_order_route: {
        Args: {
          p_order: string;
          p_source: string;
          p_status: Database['public']['Enums']['order_status'];
          p_to_customer_s: number;
          p_to_shop_s: number;
        };
        Returns: undefined;
      };
      save_shop_customer: {
        Args: { p_address: string; p_customer: string; p_email?: string; p_name: string; p_phone: string };
        Returns: undefined;
      };
      send_day_summaries: { Args: { p_until: string }; Returns: number };
      send_login_code: { Args: { event: Json }; Returns: Json };
      send_push: {
        Args: { p_body: string; p_data: Json; p_title: string; p_tokens: string[] };
        Returns: undefined;
      };
      set_courier_availability: {
        Args: { p_available: boolean };
        Returns: {
          created_at: string;
          id: string;
          is_available: boolean;
          license_path: string | null;
          national_id_path: string | null;
          plate_number: string;
          status: Database['public']['Enums']['courier_status'];
          zone_id: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'couriers';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      set_my_courier_doc: {
        Args: { p_kind: string; p_path: string };
        Returns: {
          created_at: string;
          id: string;
          is_available: boolean;
          license_path: string | null;
          national_id_path: string | null;
          plate_number: string;
          status: Database['public']['Enums']['courier_status'];
          zone_id: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'couriers';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      set_order_payment: { Args: { p_method: string; p_order: string }; Returns: undefined };
      set_shop_accepts: { Args: { p_accepts: string[] }; Returns: string[] };
      set_shop_customer_email: { Args: { p_email: string; p_phone: string }; Returns: undefined };
      setting_int: { Args: { p_key: string }; Returns: number };
      setting_text: { Args: { p_key: string }; Returns: string };
      share_my_location: { Args: { p_lat: number; p_lng: number; p_token: string }; Returns: undefined };
      share_offer: { Args: { p_order: string }; Returns: string };
      shop_board: {
        Args: { p_limit?: number };
        Returns: {
          accepted_at: string;
          cancelled_at: string;
          courier_lat: number;
          courier_lng: number;
          courier_name: string;
          courier_phone: string;
          courier_plate: string;
          courier_seen_at: string;
          customer_name: string;
          customer_phone: string;
          delivered_at: string;
          delivery_code: string;
          delivery_fee_egp: number;
          dropoff_address: string;
          has_receipt: boolean;
          id: string;
          my_rating: number;
          note: string;
          order_value_egp: number;
          picked_up_at: string;
          requested_at: string;
          status: Database['public']['Enums']['order_status'];
        }[];
      };
      shop_cash: {
        Args: Record<PropertyKey, never>;
        Returns: {
          amount_egp: number;
          courier_id: string;
          courier_name: string;
          courier_phone: string;
          delivered_at: string;
          dropoff_address: string;
          order_id: string;
          paid_by: string;
          received_at: string;
          received_by_me: boolean;
          received_by_name: string;
          received_via: string;
          transfer_id: string;
          transfer_state: string;
        }[];
      };
      shop_courier_ratings: {
        Args: Record<PropertyKey, never>;
        Returns: {
          average: number;
          order_id: string;
          ratings: number;
        }[];
      };
      shop_fee: {
        Args: Record<PropertyKey, never>;
        Returns: {
          amount_egp: number;
          amount_found: number;
          ends_on: string;
          fee_egp: number;
          pay_link: string;
          pay_number: string;
          sent_at: string;
          state: string;
          transfer_id: string;
          with_relay: boolean;
        }[];
      };
      shop_has_active_subscription: { Args: { p_shop: string }; Returns: boolean };
      shop_has_relay_plan: { Args: { p_shop: string }; Returns: boolean };
      shop_month_summary: {
        Args: Record<PropertyKey, never>;
        Returns: {
          cancelled: number;
          collected_egp: number;
          delivered: number;
          fees_egp: number;
          month: string;
        }[];
      };
      shop_order_etas: {
        Args: Record<PropertyKey, never>;
        Returns: {
          arrive_from: string;
          arrive_to: string;
          order_id: string;
          pickup_from: string;
          pickup_to: string;
          traffic: boolean;
        }[];
      };
      shop_order_map: {
        Args: { p_order: string };
        Returns: {
          accepted_at: string;
          courier_lat: number;
          courier_lng: number;
          courier_name: string;
          courier_phone: string;
          courier_plate: string;
          courier_seen_at: string;
          delivered_at: string;
          dropoff_address: string;
          dropoff_lat: number;
          dropoff_lng: number;
          id: string;
          picked_up_at: string;
          requested_at: string;
          shop_lat: number;
          shop_lng: number;
          status: Database['public']['Enums']['order_status'];
        }[];
      };
      shop_order_share: {
        Args: { p_order: string };
        Returns: {
          courier_name: string;
          customer_name: string;
          customer_phone: string;
          shop_name: string;
          status: Database['public']['Enums']['order_status'];
          track_token: string;
        }[];
      };
      shop_push_tokens: { Args: { p_shop: string }; Returns: string[] };
      shop_receive_cash: { Args: { p_orders: string[] }; Returns: number };
      shop_refuse_transfer: { Args: { p_order: string }; Returns: undefined };
      shop_send_fee: { Args: { p_id: string }; Returns: undefined };
      shop_tracks_courier: { Args: { p_courier: string }; Returns: boolean };
      shop_transfers: {
        Args: Record<PropertyKey, never>;
        Returns: {
          amount_egp: number;
          amount_found: number;
          courier_name: string;
          delivered: boolean;
          dropoff_address: string;
          order_id: string;
          received_at: string;
          received_via: string;
          sent_at: string;
          state: string;
        }[];
      };
      shop_transfers_on: { Args: Record<PropertyKey, never>; Returns: boolean };
      shown_delivery_code: {
        Args: { p_order: string; p_status: Database['public']['Enums']['order_status'] };
        Returns: string;
      };
      start_whatsapp_login: {
        Args: { p_phone: string };
        Returns: {
          send_to: string;
          ticket: string;
          word: string;
        }[];
      };
      super_admin_join_shop: { Args: { p_phone: string; p_shop: string }; Returns: undefined };
      super_admin_leave_shop: { Args: { p_shop: string }; Returns: undefined };
      super_admin_shop_row: {
        Args: Record<PropertyKey, never>;
        Returns: {
          joined: boolean;
          phone: string;
          shop_id: string;
          shop_name: string;
        }[];
      };
      take_receipt: {
        Args: { p_key: string };
        Returns: {
          id: string;
          photo: string;
        }[];
      };
      transfer_order: { Args: { p_name: string }; Returns: string };
      unregister_push_token: { Args: { p_token: string }; Returns: undefined };
      unserved_orders: {
        Args: Record<PropertyKey, never>;
        Returns: {
          order_id: string;
        }[];
      };
      update_my_location: { Args: { p_lat: number; p_lng: number }; Returns: undefined };
      update_shop_customer: {
        Args: { p_address: string; p_customer: string; p_lat?: number; p_lng?: number; p_name: string };
        Returns: undefined;
      };
      user_push_tokens: { Args: { p_user: string }; Returns: string[] };
      whatsapp_login_code: { Args: { p_ticket: string }; Returns: string };
      widen_dispatch: { Args: Record<PropertyKey, never>; Returns: number };
      widened_push_tokens: { Args: { p_order: string }; Returns: string[] };
    };
    Enums: {
      courier_status: 'pending' | 'approved' | 'suspended';
      message_status: 'pending' | 'sent' | 'failed' | 'not_configured';
      order_status: 'requested' | 'accepted' | 'picked_up' | 'delivered' | 'cancelled';
      payment_method: 'cash' | 'vodafone_cash' | 'instapay' | 'paymob';
      shop_status: 'pending' | 'active' | 'suspended';
      user_role: 'shop' | 'courier' | 'admin';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    keyof (DefaultSchema['Tables'] & DefaultSchema['Views']) | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      courier_status: ['pending', 'approved', 'suspended'],
      message_status: ['pending', 'sent', 'failed', 'not_configured'],
      order_status: ['requested', 'accepted', 'picked_up', 'delivered', 'cancelled'],
      payment_method: ['cash', 'vodafone_cash', 'instapay', 'paymob'],
      shop_status: ['pending', 'active', 'suspended'],
      user_role: ['shop', 'courier', 'admin'],
    },
  },
} as const;
