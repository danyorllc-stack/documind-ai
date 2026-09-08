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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      admin_action_tokens: {
        Row: {
          country: string | null
          device_fingerprint: string | null
          expires_at: string
          id: string
          ip: string | null
          issued_at: string
          last_active_at: string
          purpose_scope: string
          revoked_at: string | null
          revoked_reason: string | null
          risk_score: number
          session_cookie_id: string | null
          token_hash: string
          ua_hash: string | null
          user_id: string
        }
        Insert: {
          country?: string | null
          device_fingerprint?: string | null
          expires_at?: string
          id?: string
          ip?: string | null
          issued_at?: string
          last_active_at?: string
          purpose_scope?: string
          revoked_at?: string | null
          revoked_reason?: string | null
          risk_score?: number
          session_cookie_id?: string | null
          token_hash: string
          ua_hash?: string | null
          user_id: string
        }
        Update: {
          country?: string | null
          device_fingerprint?: string | null
          expires_at?: string
          id?: string
          ip?: string | null
          issued_at?: string
          last_active_at?: string
          purpose_scope?: string
          revoked_at?: string | null
          revoked_reason?: string | null
          risk_score?: number
          session_cookie_id?: string | null
          token_hash?: string
          ua_hash?: string | null
          user_id?: string
        }
        Relationships: []
      }
      admin_approval_requests: {
        Row: {
          action: string
          approved_at: string | null
          approver_user_id: string | null
          created_at: string
          executed_at: string | null
          expires_at: string
          id: string
          payload: Json
          reason: string | null
          rejected_reason: string | null
          requester_user_id: string
          status: Database["public"]["Enums"]["admin_approval_status"]
          target_id: string | null
          target_type: string | null
        }
        Insert: {
          action: string
          approved_at?: string | null
          approver_user_id?: string | null
          created_at?: string
          executed_at?: string | null
          expires_at?: string
          id?: string
          payload?: Json
          reason?: string | null
          rejected_reason?: string | null
          requester_user_id: string
          status?: Database["public"]["Enums"]["admin_approval_status"]
          target_id?: string | null
          target_type?: string | null
        }
        Update: {
          action?: string
          approved_at?: string | null
          approver_user_id?: string | null
          created_at?: string
          executed_at?: string | null
          expires_at?: string
          id?: string
          payload?: Json
          reason?: string | null
          rejected_reason?: string | null
          requester_user_id?: string
          status?: Database["public"]["Enums"]["admin_approval_status"]
          target_id?: string | null
          target_type?: string | null
        }
        Relationships: []
      }
      admin_audit_log: {
        Row: {
          action: string
          actor_email: string | null
          actor_mode: Database["public"]["Enums"]["admin_mode"] | null
          actor_tier: Database["public"]["Enums"]["admin_tier"] | null
          actor_user_id: string | null
          after_snapshot: Json | null
          before_snapshot: Json | null
          country: string | null
          created_at: string
          id: string
          ip: string | null
          metadata: Json
          ray_id: string | null
          reason: string | null
          status: Database["public"]["Enums"]["admin_audit_status"]
          target_id: string | null
          target_type: string | null
          user_agent: string | null
        }
        Insert: {
          action: string
          actor_email?: string | null
          actor_mode?: Database["public"]["Enums"]["admin_mode"] | null
          actor_tier?: Database["public"]["Enums"]["admin_tier"] | null
          actor_user_id?: string | null
          after_snapshot?: Json | null
          before_snapshot?: Json | null
          country?: string | null
          created_at?: string
          id?: string
          ip?: string | null
          metadata?: Json
          ray_id?: string | null
          reason?: string | null
          status: Database["public"]["Enums"]["admin_audit_status"]
          target_id?: string | null
          target_type?: string | null
          user_agent?: string | null
        }
        Update: {
          action?: string
          actor_email?: string | null
          actor_mode?: Database["public"]["Enums"]["admin_mode"] | null
          actor_tier?: Database["public"]["Enums"]["admin_tier"] | null
          actor_user_id?: string | null
          after_snapshot?: Json | null
          before_snapshot?: Json | null
          country?: string | null
          created_at?: string
          id?: string
          ip?: string | null
          metadata?: Json
          ray_id?: string | null
          reason?: string | null
          status?: Database["public"]["Enums"]["admin_audit_status"]
          target_id?: string | null
          target_type?: string | null
          user_agent?: string | null
        }
        Relationships: []
      }
      admin_device_history: {
        Row: {
          fingerprint: string
          first_country: string | null
          first_ip: string | null
          first_seen_at: string
          id: string
          last_country: string | null
          last_ip: string | null
          last_seen_at: string
          trusted: boolean
          ua_hash: string | null
          user_id: string
        }
        Insert: {
          fingerprint: string
          first_country?: string | null
          first_ip?: string | null
          first_seen_at?: string
          id?: string
          last_country?: string | null
          last_ip?: string | null
          last_seen_at?: string
          trusted?: boolean
          ua_hash?: string | null
          user_id: string
        }
        Update: {
          fingerprint?: string
          first_country?: string | null
          first_ip?: string | null
          first_seen_at?: string
          id?: string
          last_country?: string | null
          last_ip?: string | null
          last_seen_at?: string
          trusted?: boolean
          ua_hash?: string | null
          user_id?: string
        }
        Relationships: []
      }
      admin_elevation_tokens: {
        Row: {
          consumed_at: string | null
          expires_at: string
          id: string
          ip: string | null
          issued_at: string
          purpose: string
          token_hash: string
          user_id: string
          verified_email_otp: boolean
          verified_mfa: boolean
          verified_password: boolean
        }
        Insert: {
          consumed_at?: string | null
          expires_at?: string
          id?: string
          ip?: string | null
          issued_at?: string
          purpose: string
          token_hash: string
          user_id: string
          verified_email_otp?: boolean
          verified_mfa?: boolean
          verified_password?: boolean
        }
        Update: {
          consumed_at?: string | null
          expires_at?: string
          id?: string
          ip?: string | null
          issued_at?: string
          purpose?: string
          token_hash?: string
          user_id?: string
          verified_email_otp?: boolean
          verified_mfa?: boolean
          verified_password?: boolean
        }
        Relationships: []
      }
      admin_otp_codes: {
        Row: {
          attempts: number
          code_hash: string
          consumed_at: string | null
          created_at: string
          expires_at: string
          id: string
          purpose: string
          sent_to_email: string
          user_id: string
        }
        Insert: {
          attempts?: number
          code_hash: string
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          purpose: string
          sent_to_email: string
          user_id: string
        }
        Update: {
          attempts?: number
          code_hash?: string
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          purpose?: string
          sent_to_email?: string
          user_id?: string
        }
        Relationships: []
      }
      admin_risk_events: {
        Row: {
          country: string | null
          created_at: string
          decision: string
          fingerprint: string | null
          id: string
          ip: string | null
          request_path: string | null
          risk_score: number
          signals: Json
          ua: string | null
          user_id: string | null
        }
        Insert: {
          country?: string | null
          created_at?: string
          decision: string
          fingerprint?: string | null
          id?: string
          ip?: string | null
          request_path?: string | null
          risk_score: number
          signals?: Json
          ua?: string | null
          user_id?: string | null
        }
        Update: {
          country?: string | null
          created_at?: string
          decision?: string
          fingerprint?: string | null
          id?: string
          ip?: string | null
          request_path?: string | null
          risk_score?: number
          signals?: Json
          ua?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      admin_roles: {
        Row: {
          expires_at: string | null
          granted_at: string
          granted_by: string | null
          id: string
          mode: Database["public"]["Enums"]["admin_mode"]
          notes: string | null
          revoked_at: string | null
          revoked_by: string | null
          tier: Database["public"]["Enums"]["admin_tier"]
          user_id: string
        }
        Insert: {
          expires_at?: string | null
          granted_at?: string
          granted_by?: string | null
          id?: string
          mode?: Database["public"]["Enums"]["admin_mode"]
          notes?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          tier: Database["public"]["Enums"]["admin_tier"]
          user_id: string
        }
        Update: {
          expires_at?: string | null
          granted_at?: string
          granted_by?: string | null
          id?: string
          mode?: Database["public"]["Enums"]["admin_mode"]
          notes?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          tier?: Database["public"]["Enums"]["admin_tier"]
          user_id?: string
        }
        Relationships: []
      }
      admin_security_profile: {
        Row: {
          created_at: string
          last_master_change_at: string | null
          master_password_algo: string
          master_password_hash: string | null
          master_password_params: Json
          master_password_salt: string | null
          questions_enabled: boolean
          security_questions: Json
          setup_completed_at: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          last_master_change_at?: string | null
          master_password_algo?: string
          master_password_hash?: string | null
          master_password_params?: Json
          master_password_salt?: string | null
          questions_enabled?: boolean
          security_questions?: Json
          setup_completed_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          last_master_change_at?: string | null
          master_password_algo?: string
          master_password_hash?: string | null
          master_password_params?: Json
          master_password_salt?: string | null
          questions_enabled?: boolean
          security_questions?: Json
          setup_completed_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      admin_verification_sessions: {
        Row: {
          consumed_at: string | null
          country: string | null
          created_at: string
          device_fingerprint: string | null
          expires_at: string
          fail_count: number
          id: string
          ip: string | null
          purpose: string
          risk_score: number
          risk_tier: string
          steps_completed: Json
          steps_required: Json
          ua_hash: string | null
          user_id: string
        }
        Insert: {
          consumed_at?: string | null
          country?: string | null
          created_at?: string
          device_fingerprint?: string | null
          expires_at?: string
          fail_count?: number
          id?: string
          ip?: string | null
          purpose: string
          risk_score?: number
          risk_tier?: string
          steps_completed?: Json
          steps_required?: Json
          ua_hash?: string | null
          user_id: string
        }
        Update: {
          consumed_at?: string | null
          country?: string | null
          created_at?: string
          device_fingerprint?: string | null
          expires_at?: string
          fail_count?: number
          id?: string
          ip?: string | null
          purpose?: string
          risk_score?: number
          risk_tier?: string
          steps_completed?: Json
          steps_required?: Json
          ua_hash?: string | null
          user_id?: string
        }
        Relationships: []
      }
      agents: {
        Row: {
          created_at: string
          description: string
          enabled: boolean
          id: string
          is_default: boolean
          name: string
          priority: number
          system_prompt: string
          tone: string
          trigger_keywords: string[]
          updated_at: string
          workspace_id: string
        }
        Insert: {
          created_at?: string
          description?: string
          enabled?: boolean
          id?: string
          is_default?: boolean
          name: string
          priority?: number
          system_prompt: string
          tone?: string
          trigger_keywords?: string[]
          updated_at?: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          description?: string
          enabled?: boolean
          id?: string
          is_default?: boolean
          name?: string
          priority?: number
          system_prompt?: string
          tone?: string
          trigger_keywords?: string[]
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agents_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      answer_cache: {
        Row: {
          answer: string
          citations: Json
          created_at: string
          hit_count: number
          id: string
          last_hit_at: string
          question: string
          question_embedding: string | null
          workspace_id: string
        }
        Insert: {
          answer: string
          citations?: Json
          created_at?: string
          hit_count?: number
          id?: string
          last_hit_at?: string
          question: string
          question_embedding?: string | null
          workspace_id: string
        }
        Update: {
          answer?: string
          citations?: Json
          created_at?: string
          hit_count?: number
          id?: string
          last_hit_at?: string
          question?: string
          question_embedding?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "answer_cache_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_email: string | null
          actor_user_id: string | null
          created_at: string
          id: string
          ip_address: string | null
          metadata: Json
          target_id: string | null
          target_type: string | null
          user_agent: string | null
          workspace_id: string
        }
        Insert: {
          action: string
          actor_email?: string | null
          actor_user_id?: string | null
          created_at?: string
          id?: string
          ip_address?: string | null
          metadata?: Json
          target_id?: string | null
          target_type?: string | null
          user_agent?: string | null
          workspace_id: string
        }
        Update: {
          action?: string
          actor_email?: string | null
          actor_user_id?: string | null
          created_at?: string
          id?: string
          ip_address?: string | null
          metadata?: Json
          target_id?: string | null
          target_type?: string | null
          user_agent?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      break_glass_accounts: {
        Row: {
          activated_at: string | null
          activated_reason: string | null
          auto_deactivate_at: string | null
          created_at: string
          id: string
          recovery_code_hash: string
          user_id: string
        }
        Insert: {
          activated_at?: string | null
          activated_reason?: string | null
          auto_deactivate_at?: string | null
          created_at?: string
          id?: string
          recovery_code_hash: string
          user_id: string
        }
        Update: {
          activated_at?: string | null
          activated_reason?: string | null
          auto_deactivate_at?: string | null
          created_at?: string
          id?: string
          recovery_code_hash?: string
          user_id?: string
        }
        Relationships: []
      }
      chat_idempotency: {
        Row: {
          client_request_id: string
          created_at: string
          response: Json | null
          workspace_id: string
        }
        Insert: {
          client_request_id: string
          created_at?: string
          response?: Json | null
          workspace_id: string
        }
        Update: {
          client_request_id?: string
          created_at?: string
          response?: Json | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_idempotency_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      data_deletion_requests: {
        Row: {
          created_at: string
          deleted_row_count: number | null
          id: string
          ip_address: string | null
          processed_at: string | null
          processed_by: string | null
          processed_notes: string | null
          reason: string | null
          status: string
          updated_at: string
          user_agent: string | null
          visitor_email: string
          widget_key: string
          workspace_id: string
        }
        Insert: {
          created_at?: string
          deleted_row_count?: number | null
          id?: string
          ip_address?: string | null
          processed_at?: string | null
          processed_by?: string | null
          processed_notes?: string | null
          reason?: string | null
          status?: string
          updated_at?: string
          user_agent?: string | null
          visitor_email: string
          widget_key: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          deleted_row_count?: number | null
          id?: string
          ip_address?: string | null
          processed_at?: string | null
          processed_by?: string | null
          processed_notes?: string | null
          reason?: string | null
          status?: string
          updated_at?: string
          user_agent?: string | null
          visitor_email?: string
          widget_key?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "data_deletion_requests_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      device_fingerprints: {
        Row: {
          created_at: string
          fingerprint_hash: string
          first_seen_ip: unknown
          first_seen_ua: string | null
          id: string
          last_seen_at: string
          trusted: boolean
          user_id: string
        }
        Insert: {
          created_at?: string
          fingerprint_hash: string
          first_seen_ip?: unknown
          first_seen_ua?: string | null
          id?: string
          last_seen_at?: string
          trusted?: boolean
          user_id: string
        }
        Update: {
          created_at?: string
          fingerprint_hash?: string
          first_seen_ip?: unknown
          first_seen_ua?: string | null
          id?: string
          last_seen_at?: string
          trusted?: boolean
          user_id?: string
        }
        Relationships: []
      }
      document_chunks: {
        Row: {
          content: string
          created_at: string
          document_id: string
          embedding: string | null
          id: string
          metadata: Json
          workspace_id: string
        }
        Insert: {
          content: string
          created_at?: string
          document_id: string
          embedding?: string | null
          id?: string
          metadata?: Json
          workspace_id: string
        }
        Update: {
          content?: string
          created_at?: string
          document_id?: string
          embedding?: string | null
          id?: string
          metadata?: Json
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_chunks_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_chunks_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          chunk_count: number | null
          created_at: string
          error: string | null
          file_name: string
          id: string
          page_count: number | null
          status: string
          workspace_id: string
        }
        Insert: {
          chunk_count?: number | null
          created_at?: string
          error?: string | null
          file_name: string
          id?: string
          page_count?: number | null
          status?: string
          workspace_id: string
        }
        Update: {
          chunk_count?: number | null
          created_at?: string
          error?: string | null
          file_name?: string
          id?: string
          page_count?: number | null
          status?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "documents_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      emergency_lock_state: {
        Row: {
          auto_unlock_at: string | null
          id: string
          is_locked: boolean
          locked_at: string | null
          locked_by: string | null
          reason: string | null
          severity: Database["public"]["Enums"]["security_severity"] | null
          updated_at: string
        }
        Insert: {
          auto_unlock_at?: string | null
          id?: string
          is_locked?: boolean
          locked_at?: string | null
          locked_by?: string | null
          reason?: string | null
          severity?: Database["public"]["Enums"]["security_severity"] | null
          updated_at?: string
        }
        Update: {
          auto_unlock_at?: string | null
          id?: string
          is_locked?: boolean
          locked_at?: string | null
          locked_by?: string | null
          reason?: string | null
          severity?: Database["public"]["Enums"]["security_severity"] | null
          updated_at?: string
        }
        Relationships: []
      }
      escalation_alerts: {
        Row: {
          client_ip: string | null
          created_at: string
          email_delivered_at: string | null
          email_error: string | null
          id: string
          reason: string
          resolved_at: string | null
          sentiment: number | null
          session_id: string | null
          slack_delivered_at: string | null
          slack_error: string | null
          transcript_excerpt: string | null
          visitor_email: string | null
          visitor_name: string | null
          workspace_id: string
        }
        Insert: {
          client_ip?: string | null
          created_at?: string
          email_delivered_at?: string | null
          email_error?: string | null
          id?: string
          reason: string
          resolved_at?: string | null
          sentiment?: number | null
          session_id?: string | null
          slack_delivered_at?: string | null
          slack_error?: string | null
          transcript_excerpt?: string | null
          visitor_email?: string | null
          visitor_name?: string | null
          workspace_id: string
        }
        Update: {
          client_ip?: string | null
          created_at?: string
          email_delivered_at?: string | null
          email_error?: string | null
          id?: string
          reason?: string
          resolved_at?: string | null
          sentiment?: number | null
          session_id?: string | null
          slack_delivered_at?: string | null
          slack_error?: string | null
          transcript_excerpt?: string | null
          visitor_email?: string | null
          visitor_name?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "escalation_alerts_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      experiment_assignments: {
        Row: {
          assigned_at: string
          experiment_id: string
          id: string
          session_id: string
          variant: string
          visitor_fingerprint: string
          workspace_id: string
        }
        Insert: {
          assigned_at?: string
          experiment_id: string
          id?: string
          session_id: string
          variant: string
          visitor_fingerprint: string
          workspace_id: string
        }
        Update: {
          assigned_at?: string
          experiment_id?: string
          id?: string
          session_id?: string
          variant?: string
          visitor_fingerprint?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "experiment_assignments_experiment_id_fkey"
            columns: ["experiment_id"]
            isOneToOne: false
            referencedRelation: "experiments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "experiment_assignments_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      experiment_events: {
        Row: {
          created_at: string
          event_type: string
          experiment_id: string
          id: string
          session_id: string
          value: number | null
          variant: string
          workspace_id: string
        }
        Insert: {
          created_at?: string
          event_type: string
          experiment_id: string
          id?: string
          session_id: string
          value?: number | null
          variant: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          event_type?: string
          experiment_id?: string
          id?: string
          session_id?: string
          value?: number | null
          variant?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "experiment_events_experiment_id_fkey"
            columns: ["experiment_id"]
            isOneToOne: false
            referencedRelation: "experiments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "experiment_events_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      experiments: {
        Row: {
          created_at: string
          description: string | null
          ended_at: string | null
          id: string
          name: string
          primary_metric: string
          started_at: string | null
          status: string
          traffic_split: number
          updated_at: string
          variant_a: Json
          variant_b: Json
          winner: string | null
          workspace_id: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          ended_at?: string | null
          id?: string
          name: string
          primary_metric?: string
          started_at?: string | null
          status?: string
          traffic_split?: number
          updated_at?: string
          variant_a?: Json
          variant_b?: Json
          winner?: string | null
          workspace_id: string
        }
        Update: {
          created_at?: string
          description?: string | null
          ended_at?: string | null
          id?: string
          name?: string
          primary_metric?: string
          started_at?: string | null
          status?: string
          traffic_split?: number
          updated_at?: string
          variant_a?: Json
          variant_b?: Json
          winner?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "experiments_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      failed_login_tracker: {
        Row: {
          attempts: number
          blocked_until: string | null
          email: string | null
          first_at: string
          id: string
          ip: string | null
          last_at: string
          metadata: Json
        }
        Insert: {
          attempts?: number
          blocked_until?: string | null
          email?: string | null
          first_at?: string
          id?: string
          ip?: string | null
          last_at?: string
          metadata?: Json
        }
        Update: {
          attempts?: number
          blocked_until?: string | null
          email?: string | null
          first_at?: string
          id?: string
          ip?: string | null
          last_at?: string
          metadata?: Json
        }
        Relationships: []
      }
      gdpr_requests: {
        Row: {
          created_at: string
          error: string | null
          id: string
          processed_at: string | null
          request_type: string
          requested_by: string
          result_summary: Json | null
          status: string
          subject_identifier: string
          workspace_id: string
        }
        Insert: {
          created_at?: string
          error?: string | null
          id?: string
          processed_at?: string | null
          request_type: string
          requested_by: string
          result_summary?: Json | null
          status?: string
          subject_identifier: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          error?: string | null
          id?: string
          processed_at?: string | null
          request_type?: string
          requested_by?: string
          result_summary?: Json | null
          status?: string
          subject_identifier?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gdpr_requests_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      ip_access_rules: {
        Row: {
          created_at: string
          created_by: string | null
          expires_at: string | null
          id: string
          ip_cidr: unknown
          reason: string
          rule_type: Database["public"]["Enums"]["ip_rule_type"]
          scope: Database["public"]["Enums"]["ip_rule_scope"]
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          ip_cidr: unknown
          reason: string
          rule_type: Database["public"]["Enums"]["ip_rule_type"]
          scope?: Database["public"]["Enums"]["ip_rule_scope"]
        }
        Update: {
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          ip_cidr?: unknown
          reason?: string
          rule_type?: Database["public"]["Enums"]["ip_rule_type"]
          scope?: Database["public"]["Enums"]["ip_rule_scope"]
        }
        Relationships: []
      }
      legal_documents: {
        Row: {
          created_at: string
          id: string
          published_at: string
          required: boolean
          route: string
          slug: string
          title: string
          version: number
        }
        Insert: {
          created_at?: string
          id?: string
          published_at?: string
          required?: boolean
          route: string
          slug: string
          title: string
          version?: number
        }
        Update: {
          created_at?: string
          id?: string
          published_at?: string
          required?: boolean
          route?: string
          slug?: string
          title?: string
          version?: number
        }
        Relationships: []
      }
      mfa_recovery_codes: {
        Row: {
          code_hash: string
          created_at: string
          id: string
          used_at: string | null
          user_id: string
        }
        Insert: {
          code_hash: string
          created_at?: string
          id?: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          code_hash?: string
          created_at?: string
          id?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      plan_limits: {
        Row: {
          ai_messages_monthly: number
          crawl_urls_monthly: number
          created_at: string
          documents_lifetime: number
          plan: string
          team_members: number
          updated_at: string
          widget_domains: number
        }
        Insert: {
          ai_messages_monthly: number
          crawl_urls_monthly: number
          created_at?: string
          documents_lifetime: number
          plan: string
          team_members: number
          updated_at?: string
          widget_domains: number
        }
        Update: {
          ai_messages_monthly?: number
          crawl_urls_monthly?: number
          created_at?: string
          documents_lifetime?: number
          plan?: string
          team_members?: number
          updated_at?: string
          widget_domains?: number
        }
        Relationships: []
      }
      pro_access_requests: {
        Row: {
          admin_notes: string | null
          company: string | null
          contact_email: string
          created_at: string
          id: string
          monthly_documents: string | null
          status: string
          team_size: string | null
          updated_at: string
          use_case: string
          user_id: string
          workspace_id: string
        }
        Insert: {
          admin_notes?: string | null
          company?: string | null
          contact_email: string
          created_at?: string
          id?: string
          monthly_documents?: string | null
          status?: string
          team_size?: string | null
          updated_at?: string
          use_case: string
          user_id: string
          workspace_id: string
        }
        Update: {
          admin_notes?: string | null
          company?: string | null
          contact_email?: string
          created_at?: string
          id?: string
          monthly_documents?: string | null
          status?: string
          team_size?: string | null
          updated_at?: string
          use_case?: string
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_access_requests_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      proactive_nudges: {
        Row: {
          created_at: string
          cta_label: string | null
          cta_url: string | null
          enabled: boolean
          id: string
          message: string
          priority: number
          title: string
          trigger_type: string
          trigger_value: number
          updated_at: string
          url_pattern: string | null
          workspace_id: string
        }
        Insert: {
          created_at?: string
          cta_label?: string | null
          cta_url?: string | null
          enabled?: boolean
          id?: string
          message: string
          priority?: number
          title: string
          trigger_type: string
          trigger_value?: number
          updated_at?: string
          url_pattern?: string | null
          workspace_id: string
        }
        Update: {
          created_at?: string
          cta_label?: string | null
          cta_url?: string | null
          enabled?: boolean
          id?: string
          message?: string
          priority?: number
          title?: string
          trigger_type?: string
          trigger_value?: number
          updated_at?: string
          url_pattern?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "proactive_nudges_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limit_buckets: {
        Row: {
          bucket_key: string
          count: number
          window_start: string
        }
        Insert: {
          bucket_key: string
          count?: number
          window_start: string
        }
        Update: {
          bucket_key?: string
          count?: number
          window_start?: string
        }
        Relationships: []
      }
      rate_limits: {
        Row: {
          count: number
          key: string
          window_start: string
        }
        Insert: {
          count?: number
          key: string
          window_start?: string
        }
        Update: {
          count?: number
          key?: string
          window_start?: string
        }
        Relationships: []
      }
      security_alert_rules: {
        Row: {
          action: Database["public"]["Enums"]["alert_rule_action"]
          created_at: string
          enabled: boolean
          event_type: Database["public"]["Enums"]["security_event_type"]
          id: string
          rule_name: string
          severity: Database["public"]["Enums"]["security_severity"]
          threshold_count: number
          updated_at: string
          window_seconds: number
        }
        Insert: {
          action?: Database["public"]["Enums"]["alert_rule_action"]
          created_at?: string
          enabled?: boolean
          event_type: Database["public"]["Enums"]["security_event_type"]
          id?: string
          rule_name: string
          severity?: Database["public"]["Enums"]["security_severity"]
          threshold_count: number
          updated_at?: string
          window_seconds: number
        }
        Update: {
          action?: Database["public"]["Enums"]["alert_rule_action"]
          created_at?: string
          enabled?: boolean
          event_type?: Database["public"]["Enums"]["security_event_type"]
          id?: string
          rule_name?: string
          severity?: Database["public"]["Enums"]["security_severity"]
          threshold_count?: number
          updated_at?: string
          window_seconds?: number
        }
        Relationships: []
      }
      security_events: {
        Row: {
          country_code: string | null
          created_at: string
          event_type: Database["public"]["Enums"]["security_event_type"]
          id: string
          ip_address: unknown
          metadata: Json
          resolution_note: string | null
          resolved_at: string | null
          resolved_by: string | null
          severity: Database["public"]["Enums"]["security_severity"]
          user_agent: string | null
          user_id: string | null
        }
        Insert: {
          country_code?: string | null
          created_at?: string
          event_type: Database["public"]["Enums"]["security_event_type"]
          id?: string
          ip_address?: unknown
          metadata?: Json
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          severity?: Database["public"]["Enums"]["security_severity"]
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          country_code?: string | null
          created_at?: string
          event_type?: Database["public"]["Enums"]["security_event_type"]
          id?: string
          ip_address?: unknown
          metadata?: Json
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          severity?: Database["public"]["Enums"]["security_severity"]
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      signup_attempts: {
        Row: {
          created_at: string
          email_hash: string
          email_normalized: string
          id: string
          ip_address: string | null
          metadata: Json
          outcome: string
          user_agent: string | null
        }
        Insert: {
          created_at?: string
          email_hash: string
          email_normalized: string
          id?: string
          ip_address?: string | null
          metadata?: Json
          outcome: string
          user_agent?: string | null
        }
        Update: {
          created_at?: string
          email_hash?: string
          email_normalized?: string
          id?: string
          ip_address?: string | null
          metadata?: Json
          outcome?: string
          user_agent?: string | null
        }
        Relationships: []
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      system_settings: {
        Row: {
          ai_kill_switch: boolean
          key: string
          panic_activated_at: string | null
          panic_activated_by: string | null
          panic_active: boolean
          updated_at: string
          updated_by: string | null
          value: Json
        }
        Insert: {
          ai_kill_switch?: boolean
          key: string
          panic_activated_at?: string | null
          panic_activated_by?: string | null
          panic_active?: boolean
          updated_at?: string
          updated_by?: string | null
          value: Json
        }
        Update: {
          ai_kill_switch?: boolean
          key?: string
          panic_activated_at?: string | null
          panic_activated_by?: string | null
          panic_active?: boolean
          updated_at?: string
          updated_by?: string | null
          value?: Json
        }
        Relationships: []
      }
      turnstile_tokens_seen: {
        Row: {
          seen_at: string
          token_hash: string
        }
        Insert: {
          seen_at?: string
          token_hash: string
        }
        Update: {
          seen_at?: string
          token_hash?: string
        }
        Relationships: []
      }
      unanswered_clusters: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          approved_document_id: string | null
          created_at: string
          draft_answer: string | null
          draft_sources: Json | null
          id: string
          question_count: number
          representative_question: string
          sample_questions: Json
          status: string
          updated_at: string
          workspace_id: string
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          approved_document_id?: string | null
          created_at?: string
          draft_answer?: string | null
          draft_sources?: Json | null
          id?: string
          question_count?: number
          representative_question: string
          sample_questions?: Json
          status?: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          approved_document_id?: string | null
          created_at?: string
          draft_answer?: string | null
          draft_sources?: Json | null
          id?: string
          question_count?: number
          representative_question?: string
          sample_questions?: Json
          status?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "unanswered_clusters_approved_document_id_fkey"
            columns: ["approved_document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "unanswered_clusters_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      usage_deny_log: {
        Row: {
          created_at: string
          id: string
          ip: string | null
          metadata: Json
          reason: string
          session_id: string | null
          user_id: string | null
          workspace_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          ip?: string | null
          metadata?: Json
          reason: string
          session_id?: string | null
          user_id?: string | null
          workspace_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          ip?: string | null
          metadata?: Json
          reason?: string
          session_id?: string | null
          user_id?: string | null
          workspace_id?: string | null
        }
        Relationships: []
      }
      user_account_history: {
        Row: {
          action: string
          actor_tier: Database["public"]["Enums"]["admin_tier"] | null
          actor_user_id: string | null
          after_snapshot: Json | null
          before_snapshot: Json | null
          created_at: string
          id: string
          ip: string | null
          metadata: Json
          reason: string | null
          user_id: string
        }
        Insert: {
          action: string
          actor_tier?: Database["public"]["Enums"]["admin_tier"] | null
          actor_user_id?: string | null
          after_snapshot?: Json | null
          before_snapshot?: Json | null
          created_at?: string
          id?: string
          ip?: string | null
          metadata?: Json
          reason?: string | null
          user_id: string
        }
        Update: {
          action?: string
          actor_tier?: Database["public"]["Enums"]["admin_tier"] | null
          actor_user_id?: string | null
          after_snapshot?: Json | null
          before_snapshot?: Json | null
          created_at?: string
          id?: string
          ip?: string | null
          metadata?: Json
          reason?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_account_state: {
        Row: {
          created_at: string
          locked_until: string | null
          metadata: Json
          reason: string | null
          restore_deadline: string | null
          set_at: string
          set_by: string | null
          status: string
          suspended_until: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          locked_until?: string | null
          metadata?: Json
          reason?: string | null
          restore_deadline?: string | null
          set_at?: string
          set_by?: string | null
          status?: string
          suspended_until?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          locked_until?: string | null
          metadata?: Json
          reason?: string | null
          restore_deadline?: string | null
          set_at?: string
          set_by?: string | null
          status?: string
          suspended_until?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_document_acceptances: {
        Row: {
          accepted_at: string
          document_id: string
          document_slug: string
          document_version: number
          id: string
          ip_address: string | null
          user_agent: string | null
          user_id: string
        }
        Insert: {
          accepted_at?: string
          document_id: string
          document_slug: string
          document_version: number
          id?: string
          ip_address?: string | null
          user_agent?: string | null
          user_id: string
        }
        Update: {
          accepted_at?: string
          document_id?: string
          document_slug?: string
          document_version?: number
          id?: string
          ip_address?: string | null
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_document_acceptances_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "legal_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      user_login_events: {
        Row: {
          country: string | null
          created_at: string
          device_fingerprint: string | null
          email: string | null
          event: string
          id: string
          ip: string | null
          metadata: Json
          ray_id: string | null
          user_agent: string | null
          user_id: string | null
        }
        Insert: {
          country?: string | null
          created_at?: string
          device_fingerprint?: string | null
          email?: string | null
          event: string
          id?: string
          ip?: string | null
          metadata?: Json
          ray_id?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          country?: string | null
          created_at?: string
          device_fingerprint?: string | null
          email?: string | null
          event?: string
          id?: string
          ip?: string | null
          metadata?: Json
          ray_id?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      visitor_chats: {
        Row: {
          ai_response: string
          citations: Json
          confidence: number | null
          created_at: string
          escalated: boolean
          id: string
          sentiment: number | null
          session_id: string | null
          visitor_message: string
          was_unanswered: boolean
          workspace_id: string
        }
        Insert: {
          ai_response: string
          citations?: Json
          confidence?: number | null
          created_at?: string
          escalated?: boolean
          id?: string
          sentiment?: number | null
          session_id?: string | null
          visitor_message: string
          was_unanswered?: boolean
          workspace_id: string
        }
        Update: {
          ai_response?: string
          citations?: Json
          confidence?: number | null
          created_at?: string
          escalated?: boolean
          id?: string
          sentiment?: number | null
          session_id?: string | null
          visitor_message?: string
          was_unanswered?: boolean
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "visitor_chats_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      waitlist_signups: {
        Row: {
          created_at: string
          email: string
          email_normalized: string
          id: string
          ip_address: string | null
          metadata: Json
          source: string
          user_agent: string | null
        }
        Insert: {
          created_at?: string
          email: string
          email_normalized: string
          id?: string
          ip_address?: string | null
          metadata?: Json
          source?: string
          user_agent?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          email_normalized?: string
          id?: string
          ip_address?: string | null
          metadata?: Json
          source?: string
          user_agent?: string | null
        }
        Relationships: []
      }
      widget_action_events: {
        Row: {
          action_id: string | null
          created_at: string
          id: string
          kind: string
          payload: Json
          session_id: string | null
          webhook_delivered_at: string | null
          webhook_error: string | null
          workspace_id: string
        }
        Insert: {
          action_id?: string | null
          created_at?: string
          id?: string
          kind: string
          payload?: Json
          session_id?: string | null
          webhook_delivered_at?: string | null
          webhook_error?: string | null
          workspace_id: string
        }
        Update: {
          action_id?: string | null
          created_at?: string
          id?: string
          kind?: string
          payload?: Json
          session_id?: string | null
          webhook_delivered_at?: string | null
          webhook_error?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "widget_action_events_action_id_fkey"
            columns: ["action_id"]
            isOneToOne: false
            referencedRelation: "widget_actions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "widget_action_events_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      widget_actions: {
        Row: {
          always_show: boolean
          created_at: string
          description: string | null
          enabled: boolean
          fields: Json
          id: string
          kind: string
          label: string
          priority: number
          trigger_phrases: string[]
          updated_at: string
          url: string | null
          webhook_secret: string | null
          webhook_url: string | null
          workspace_id: string
        }
        Insert: {
          always_show?: boolean
          created_at?: string
          description?: string | null
          enabled?: boolean
          fields?: Json
          id?: string
          kind: string
          label: string
          priority?: number
          trigger_phrases?: string[]
          updated_at?: string
          url?: string | null
          webhook_secret?: string | null
          webhook_url?: string | null
          workspace_id: string
        }
        Update: {
          always_show?: boolean
          created_at?: string
          description?: string | null
          enabled?: boolean
          fields?: Json
          id?: string
          kind?: string
          label?: string
          priority?: number
          trigger_phrases?: string[]
          updated_at?: string
          url?: string | null
          webhook_secret?: string | null
          webhook_url?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "widget_actions_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      widget_leads: {
        Row: {
          company: string | null
          company_size: string | null
          created_at: string
          email: string | null
          id: string
          intent: string | null
          name: string | null
          notes: string | null
          score: number
          session_id: string
          updated_at: string
          webhook_delivered_at: string | null
          webhook_last_error: string | null
          widget_key: string
          workspace_id: string
        }
        Insert: {
          company?: string | null
          company_size?: string | null
          created_at?: string
          email?: string | null
          id?: string
          intent?: string | null
          name?: string | null
          notes?: string | null
          score?: number
          session_id: string
          updated_at?: string
          webhook_delivered_at?: string | null
          webhook_last_error?: string | null
          widget_key: string
          workspace_id: string
        }
        Update: {
          company?: string | null
          company_size?: string | null
          created_at?: string
          email?: string | null
          id?: string
          intent?: string | null
          name?: string | null
          notes?: string | null
          score?: number
          session_id?: string
          updated_at?: string
          webhook_delivered_at?: string | null
          webhook_last_error?: string | null
          widget_key?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "widget_leads_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      widget_settings: {
        Row: {
          ai_system_prompt: string
          allowed_origins: string[]
          allowed_webhook_domains: string[]
          answer_cache_enabled: boolean
          bot_name: string
          cache_threshold: number
          escalation_email: string | null
          escalation_enabled: boolean
          greeting_message: string
          hide_branding: boolean
          lead_capture_enabled: boolean
          lead_webhook_secret: string | null
          lead_webhook_url: string | null
          maintenance_mode: boolean
          primary_color: string
          qualification_prompt: string
          sentiment_threshold: number
          slack_webhook_url: string | null
          unanswered_threshold: number
          updated_at: string
          voice_enabled: boolean
          voice_id: string
          widget_signing_secret: string | null
          workspace_id: string
        }
        Insert: {
          ai_system_prompt?: string
          allowed_origins?: string[]
          allowed_webhook_domains?: string[]
          answer_cache_enabled?: boolean
          bot_name?: string
          cache_threshold?: number
          escalation_email?: string | null
          escalation_enabled?: boolean
          greeting_message?: string
          hide_branding?: boolean
          lead_capture_enabled?: boolean
          lead_webhook_secret?: string | null
          lead_webhook_url?: string | null
          maintenance_mode?: boolean
          primary_color?: string
          qualification_prompt?: string
          sentiment_threshold?: number
          slack_webhook_url?: string | null
          unanswered_threshold?: number
          updated_at?: string
          voice_enabled?: boolean
          voice_id?: string
          widget_signing_secret?: string | null
          workspace_id: string
        }
        Update: {
          ai_system_prompt?: string
          allowed_origins?: string[]
          allowed_webhook_domains?: string[]
          answer_cache_enabled?: boolean
          bot_name?: string
          cache_threshold?: number
          escalation_email?: string | null
          escalation_enabled?: boolean
          greeting_message?: string
          hide_branding?: boolean
          lead_capture_enabled?: boolean
          lead_webhook_secret?: string | null
          lead_webhook_url?: string | null
          maintenance_mode?: boolean
          primary_color?: string
          qualification_prompt?: string
          sentiment_threshold?: number
          slack_webhook_url?: string | null
          unanswered_threshold?: number
          updated_at?: string
          voice_enabled?: boolean
          voice_id?: string
          widget_signing_secret?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "widget_settings_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: true
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_invites: {
        Row: {
          accepted_at: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string
          role: Database["public"]["Enums"]["workspace_role"]
          token: string
          workspace_id: string
        }
        Insert: {
          accepted_at?: string | null
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          invited_by: string
          role?: Database["public"]["Enums"]["workspace_role"]
          token?: string
          workspace_id: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string
          role?: Database["public"]["Enums"]["workspace_role"]
          token?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_invites_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_members: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["workspace_role"]
          user_id: string
          workspace_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["workspace_role"]
          user_id: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["workspace_role"]
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_members_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_usage: {
        Row: {
          ai_messages_used: number
          crawl_urls_used: number
          period_start: string
          updated_at: string
          workspace_id: string
        }
        Insert: {
          ai_messages_used?: number
          crawl_urls_used?: number
          period_start: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          ai_messages_used?: number
          crawl_urls_used?: number
          period_start?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_usage_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_usage_counters: {
        Row: {
          cached_responses: number
          cost_cents: number
          day: string
          id: string
          input_tokens: number
          leads_captured: number
          message_count: number
          output_tokens: number
          workspace_id: string
        }
        Insert: {
          cached_responses?: number
          cost_cents?: number
          day?: string
          id?: string
          input_tokens?: number
          leads_captured?: number
          message_count?: number
          output_tokens?: number
          workspace_id: string
        }
        Update: {
          cached_responses?: number
          cost_cents?: number
          day?: string
          id?: string
          input_tokens?: number
          leads_captured?: number
          message_count?: number
          output_tokens?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_usage_counters_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_usage_limits: {
        Row: {
          auto_suspend_on_abuse: boolean
          daily_cost_cap_cents: number
          daily_message_cap: number
          monthly_cost_cap_cents: number
          suspended: boolean
          suspended_at: string | null
          suspended_reason: string | null
          updated_at: string
          workspace_id: string
        }
        Insert: {
          auto_suspend_on_abuse?: boolean
          daily_cost_cap_cents?: number
          daily_message_cap?: number
          monthly_cost_cap_cents?: number
          suspended?: boolean
          suspended_at?: string | null
          suspended_reason?: string | null
          updated_at?: string
          workspace_id: string
        }
        Update: {
          auto_suspend_on_abuse?: boolean
          daily_cost_cap_cents?: number
          daily_message_cap?: number
          monthly_cost_cap_cents?: number
          suspended?: boolean
          suspended_at?: string | null
          suspended_reason?: string | null
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_usage_limits_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: true
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspaces: {
        Row: {
          company_name: string
          created_at: string
          id: string
          key_rotated_at: string | null
          owner_id: string
          plan: string
          widget_key: string
        }
        Insert: {
          company_name: string
          created_at?: string
          id?: string
          key_rotated_at?: string | null
          owner_id: string
          plan?: string
          widget_key?: string
        }
        Update: {
          company_name?: string
          created_at?: string
          id?: string
          key_rotated_at?: string | null
          owner_id?: string
          plan?: string
          widget_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspaces_plan_fkey"
            columns: ["plan"]
            isOneToOne: false
            referencedRelation: "plan_limits"
            referencedColumns: ["plan"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_all_pending_documents: {
        Args: { _ip: string; _user_agent: string }
        Returns: number
      }
      answer_cache_stats: {
        Args: { _workspace_id: string }
        Returns: {
          top_answers: Json
          total_entries: number
          total_hits: number
        }[]
      }
      assign_experiment_variant: {
        Args: { _fingerprint: string; _session_id: string; _widget_key: string }
        Returns: {
          experiment_id: string
          variant: string
          variant_config: Json
        }[]
      }
      bump_cache_hit: { Args: { _id: string }; Returns: undefined }
      bump_workspace_usage: {
        Args: {
          _cached: number
          _cost_cents: number
          _input_tokens: number
          _leads: number
          _messages: number
          _output_tokens: number
          _workspace_id: string
        }
        Returns: undefined
      }
      cache_answer: {
        Args: {
          _answer: string
          _citations: Json
          _embedding: string
          _question: string
          _workspace_id: string
        }
        Returns: string
      }
      check_documents_cap: {
        Args: { _ip?: string; _user_id?: string; _workspace_id: string }
        Returns: {
          allowed: boolean
          count: number
          limit: number
        }[]
      }
      check_rate_limit: {
        Args: { _key: string; _max: number; _window_seconds: number }
        Returns: boolean
      }
      check_signup_rate_limit: {
        Args: { _email_hash: string; _ip: string }
        Returns: boolean
      }
      check_widget_rate_limit: {
        Args: {
          _hour_limit?: number
          _ip: string
          _minute_limit?: number
          _widget_key: string
        }
        Returns: boolean
      }
      check_workspace_usage_allowed: {
        Args: { _workspace_id: string }
        Returns: {
          allowed: boolean
          reason: string
        }[]
      }
      claim_chat_idempotency: {
        Args: { _client_request_id: string; _workspace_id: string }
        Returns: {
          cached_response: Json
          is_new: boolean
        }[]
      }
      claim_turnstile_token: { Args: { _token_hash: string }; Returns: boolean }
      consume_ai_credit: {
        Args: {
          _ip?: string
          _session_id?: string
          _user_id?: string
          _workspace_id: string
        }
        Returns: {
          allowed: boolean
          limit: number
          resets_at: string
          used: number
        }[]
      }
      consume_crawl_credit: {
        Args: {
          _amount: number
          _ip?: string
          _user_id?: string
          _workspace_id: string
        }
        Returns: {
          allowed: boolean
          limit: number
          resets_at: string
          used: number
        }[]
      }
      create_escalation:
        | {
            Args: {
              _reason: string
              _sentiment: number
              _session_id: string
              _transcript_excerpt: string
              _visitor_email?: string
              _visitor_name?: string
              _widget_key: string
            }
            Returns: {
              id: string
              workspace_id: string
            }[]
          }
        | {
            Args: {
              _client_ip?: string
              _reason: string
              _sentiment: number
              _session_id: string
              _transcript_excerpt: string
              _visitor_email?: string
              _visitor_name?: string
              _widget_key: string
            }
            Returns: {
              id: string
              workspace_id: string
            }[]
          }
      create_workspace_with_owner: {
        Args: { _company_name: string }
        Returns: {
          company_name: string
          created_at: string
          id: string
          owner_id: string
          widget_key: string
        }[]
      }
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      email_queue_dispatch: { Args: never; Returns: undefined }
      enforce_data_retention: { Args: never; Returns: undefined }
      enqueue_email: {
        Args: { payload: Json; queue_name: string }
        Returns: number
      }
      experiment_stats: {
        Args: { _experiment_id: string }
        Returns: {
          avg_satisfaction: number
          conversions: number
          engagements: number
          impressions: number
          leads: number
          variant: string
        }[]
      }
      gdpr_delete_subject: {
        Args: { _email: string; _workspace_id: string }
        Returns: number
      }
      gdpr_export_subject: {
        Args: { _email: string; _workspace_id: string }
        Returns: Json
      }
      get_authorized_super_admin_email: { Args: never; Returns: string }
      get_authorized_super_admin_id: { Args: never; Returns: string }
      get_my_admin_info: {
        Args: never
        Returns: {
          is_super: boolean
          mode: Database["public"]["Enums"]["admin_mode"]
          tier: Database["public"]["Enums"]["admin_tier"]
        }[]
      }
      get_my_pending_invites: {
        Args: never
        Returns: {
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string
          role: string
          workspace_id: string
        }[]
      }
      get_user_full_profile: { Args: { _user_id: string }; Returns: Json }
      get_widget_context: {
        Args: { _widget_key: string }
        Returns: {
          ai_system_prompt: string
          allowed_origins: string[]
          allowed_webhook_domains: string[]
          answer_cache_enabled: boolean
          bot_name: string
          cache_threshold: number
          escalation_email: string
          escalation_enabled: boolean
          greeting_message: string
          lead_capture_enabled: boolean
          lead_webhook_secret: string
          lead_webhook_url: string
          primary_color: string
          qualification_prompt: string
          sentiment_threshold: number
          slack_webhook_url: string
          unanswered_threshold: number
          voice_enabled: boolean
          voice_id: string
          workspace_id: string
        }[]
      }
      get_widget_public_context: {
        Args: { _widget_key: string }
        Returns: {
          allowed_origins: string[]
          bot_name: string
          escalation_enabled: boolean
          greeting_message: string
          hide_branding: boolean
          lead_capture_enabled: boolean
          primary_color: string
          voice_enabled: boolean
          voice_id: string
          workspace_id: string
        }[]
      }
      get_workspace_usage: {
        Args: { _workspace_id: string }
        Returns: {
          ai_limit: number
          ai_used: number
          crawl_limit: number
          crawl_used: number
          documents_count: number
          documents_limit: number
          domains_count: number
          domains_limit: number
          members_count: number
          members_limit: number
          period_start: string
          plan: string
          resets_at: string
        }[]
      }
      has_admin_tier: {
        Args: {
          _min_tier: Database["public"]["Enums"]["admin_tier"]
          _user_id: string
        }
        Returns: boolean
      }
      is_account_active: { Args: { _user_id: string }; Returns: boolean }
      is_emergency_locked: { Args: never; Returns: boolean }
      is_ip_blocked: { Args: { _ip: unknown }; Returns: boolean }
      is_maintenance_mode: { Args: never; Returns: boolean }
      is_super_admin_user: {
        Args: { _email: string; _user_id: string }
        Returns: boolean
      }
      lift_emergency_lock: {
        Args: { _actor: string; _note: string }
        Returns: undefined
      }
      list_agents_for_router: {
        Args: { _widget_key: string }
        Returns: {
          description: string
          id: string
          is_default: boolean
          name: string
          priority: number
          system_prompt: string
          tone: string
          trigger_keywords: string[]
        }[]
      }
      list_pending_documents: {
        Args: never
        Returns: {
          id: string
          route: string
          slug: string
          title: string
          version: number
        }[]
      }
      list_required_documents: {
        Args: never
        Returns: {
          id: string
          published_at: string
          route: string
          slug: string
          title: string
          version: number
        }[]
      }
      list_super_admin_emails: {
        Args: never
        Returns: {
          email: string
        }[]
      }
      list_unanswered_clusters: {
        Args: { _workspace_id: string }
        Returns: {
          approved_at: string | null
          approved_by: string | null
          approved_document_id: string | null
          created_at: string
          draft_answer: string | null
          draft_sources: Json | null
          id: string
          question_count: number
          representative_question: string
          sample_questions: Json
          status: string
          updated_at: string
          workspace_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "unanswered_clusters"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      list_widget_actions_public: {
        Args: { _widget_key: string }
        Returns: {
          always_show: boolean
          description: string
          fields: Json
          id: string
          kind: string
          label: string
          priority: number
          trigger_phrases: string[]
          url: string
        }[]
      }
      list_widget_nudges_public: {
        Args: { _widget_key: string }
        Returns: {
          cta_label: string
          cta_url: string
          id: string
          message: string
          priority: number
          title: string
          trigger_type: string
          trigger_value: number
          url_pattern: string
        }[]
      }
      log_action_event: {
        Args: {
          _action_id: string
          _kind: string
          _payload: Json
          _session_id: string
          _widget_key: string
        }
        Returns: {
          id: string
          workspace_id: string
        }[]
      }
      log_admin_action: {
        Args: {
          _action: string
          _actor_email: string
          _actor_mode: Database["public"]["Enums"]["admin_mode"]
          _actor_tier: Database["public"]["Enums"]["admin_tier"]
          _actor_user_id: string
          _after: Json
          _before: Json
          _country: string
          _ip: string
          _metadata: Json
          _ray_id: string
          _reason: string
          _status: Database["public"]["Enums"]["admin_audit_status"]
          _target_id: string
          _target_type: string
          _user_agent: string
        }
        Returns: string
      }
      log_visitor_chat: {
        Args: {
          _ai_response: string
          _citations: Json
          _confidence?: number
          _escalated?: boolean
          _sentiment?: number
          _session_id?: string
          _visitor_message: string
          _was_unanswered?: boolean
          _widget_key: string
        }
        Returns: undefined
      }
      mark_action_event_delivery: {
        Args: { _error?: string; _id: string; _success: boolean }
        Returns: undefined
      }
      mark_escalation_email: {
        Args: { _error?: string; _id: string; _success: boolean }
        Returns: undefined
      }
      mark_escalation_slack: {
        Args: { _error?: string; _id: string; _success: boolean }
        Returns: undefined
      }
      mark_lead_webhook: {
        Args: { _error?: string; _lead_id: string; _success: boolean }
        Returns: undefined
      }
      match_cached_answer: {
        Args: {
          _workspace_id: string
          query_embedding: string
          similarity_threshold?: number
        }
        Returns: {
          answer: string
          citations: Json
          id: string
          similarity: number
        }[]
      }
      match_chunks_by_widget_key: {
        Args: {
          _widget_key: string
          match_count?: number
          query_embedding: string
        }
        Returns: {
          content: string
          document_id: string
          file_name: string
          id: string
          metadata: Json
          similarity: number
        }[]
      }
      match_document_chunks: {
        Args: {
          _workspace_id: string
          match_count?: number
          query_embedding: string
        }
        Returns: {
          content: string
          document_id: string
          file_name: string
          id: string
          metadata: Json
          similarity: number
        }[]
      }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      record_experiment_event: {
        Args: {
          _event_type: string
          _experiment_id: string
          _session_id: string
          _value?: number
          _widget_key: string
        }
        Returns: undefined
      }
      record_login_event: {
        Args: {
          _country: string
          _device_fingerprint: string
          _email: string
          _event: string
          _ip: string
          _metadata: Json
          _ray_id: string
          _user_agent: string
          _user_id: string
        }
        Returns: string
      }
      record_security_event: {
        Args: {
          _event_type: Database["public"]["Enums"]["security_event_type"]
          _ip: unknown
          _metadata?: Json
          _severity: Database["public"]["Enums"]["security_severity"]
          _user_agent: string
          _user_id: string
        }
        Returns: string
      }
      redact_pii: { Args: { _text: string }; Returns: string }
      rotate_widget_key: { Args: { _workspace_id: string }; Returns: string }
      rotate_widget_signing_secret: {
        Args: { _workspace_id: string }
        Returns: string
      }
      set_account_state: {
        Args: {
          _actor_tier: Database["public"]["Enums"]["admin_tier"]
          _actor_user_id: string
          _ip: string
          _locked_until: string
          _reason: string
          _restore_deadline: string
          _status: string
          _suspended_until: string
          _user_id: string
        }
        Returns: undefined
      }
      store_chat_idempotency_response: {
        Args: {
          _client_request_id: string
          _response: Json
          _workspace_id: string
        }
        Returns: undefined
      }
      trigger_emergency_lock: {
        Args: {
          _actor: string
          _auto_unlock_minutes: number
          _reason: string
          _severity: Database["public"]["Enums"]["security_severity"]
        }
        Returns: undefined
      }
      upsert_widget_lead: {
        Args: {
          _company: string
          _company_size: string
          _email: string
          _intent: string
          _name: string
          _score: number
          _session_id: string
          _widget_key: string
        }
        Returns: {
          company: string | null
          company_size: string | null
          created_at: string
          email: string | null
          id: string
          intent: string | null
          name: string | null
          notes: string | null
          score: number
          session_id: string
          updated_at: string
          webhook_delivered_at: string | null
          webhook_last_error: string | null
          widget_key: string
          workspace_id: string
        }
        SetofOptions: {
          from: "*"
          to: "widget_leads"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      user_has_accepted_all: { Args: never; Returns: boolean }
      validate_widget_allowed_origins: {
        Args: { _origins: string[] }
        Returns: boolean
      }
      verify_widget_token: {
        Args: { _token: string; _widget_key: string }
        Returns: {
          email: string
          name: string
          reason: string
          sub: string
          valid: boolean
        }[]
      }
      workspace_analytics_summary: {
        Args: { _days?: number; _workspace_id: string }
        Returns: {
          avg_sentiment: number
          cache_hit_rate: number
          cost_cents: number
          escalation_rate: number
          leads_captured: number
          total_conversations: number
          total_messages: number
          unanswered_rate: number
        }[]
      }
      write_audit_log: {
        Args: {
          _action: string
          _actor_email: string
          _actor_user_id: string
          _ip: string
          _metadata: Json
          _target_id: string
          _target_type: string
          _user_agent: string
          _workspace_id: string
        }
        Returns: string
      }
    }
    Enums: {
      admin_approval_status:
        | "pending"
        | "approved"
        | "rejected"
        | "expired"
        | "executed"
      admin_audit_status: "success" | "denied" | "failed" | "pending_approval"
      admin_mode: "active" | "read_only"
      admin_tier:
        | "support_admin"
        | "security_admin"
        | "system_admin"
        | "super_admin"
      alert_rule_action: "log" | "alert" | "lock"
      ip_rule_scope: "global" | "admin_only"
      ip_rule_type: "allow" | "block"
      security_event_type:
        | "brute_force_detected"
        | "impossible_travel"
        | "new_device"
        | "blocked_ip_attempt"
        | "mass_failed_logins"
        | "admin_action_flagged"
        | "emergency_lock_triggered"
        | "emergency_lock_lifted"
      security_severity: "info" | "warning" | "critical"
      workspace_role: "owner" | "admin" | "member"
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
  public: {
    Enums: {
      admin_approval_status: [
        "pending",
        "approved",
        "rejected",
        "expired",
        "executed",
      ],
      admin_audit_status: ["success", "denied", "failed", "pending_approval"],
      admin_mode: ["active", "read_only"],
      admin_tier: [
        "support_admin",
        "security_admin",
        "system_admin",
        "super_admin",
      ],
      alert_rule_action: ["log", "alert", "lock"],
      ip_rule_scope: ["global", "admin_only"],
      ip_rule_type: ["allow", "block"],
      security_event_type: [
        "brute_force_detected",
        "impossible_travel",
        "new_device",
        "blocked_ip_attempt",
        "mass_failed_logins",
        "admin_action_flagged",
        "emergency_lock_triggered",
        "emergency_lock_lifted",
      ],
      security_severity: ["info", "warning", "critical"],
      workspace_role: ["owner", "admin", "member"],
    },
  },
} as const
