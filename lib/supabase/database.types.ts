/**
 * Minimal hand-maintained types for the VoidLab Supabase schema. Keep in sync
 * with supabase/migrations. (Swap for `supabase gen types` output if the
 * schema grows.)
 */
import type { GameId, JsonObject, SessionMode, SessionOutcome } from '@/lib/stats/types'

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          username: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          username: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          username?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_settings: {
        Row: {
          user_id: string
          settings: JsonObject
          updated_at: string
        }
        Insert: {
          user_id?: string
          settings?: JsonObject
          updated_at?: string
        }
        Update: {
          settings?: JsonObject
          updated_at?: string
        }
        Relationships: []
      }
      game_sessions: {
        Row: {
          id: string
          user_id: string
          client_id: string
          game_id: GameId
          outcome: SessionOutcome
          mode: SessionMode
          score: number | null
          duration_ms: number | null
          ended_at: string
          details: JsonObject
          created_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          client_id: string
          game_id: GameId
          outcome: SessionOutcome
          mode: SessionMode
          score?: number | null
          duration_ms?: number | null
          ended_at: string
          details?: JsonObject
          created_at?: string
        }
        Update: {
          score?: number | null
          duration_ms?: number | null
          details?: JsonObject
        }
        Relationships: []
      }
      game_progress: {
        Row: {
          user_id: string
          game_id: GameId
          baseline: Json
          updated_at: string
        }
        Insert: {
          user_id?: string
          game_id: GameId
          baseline?: Json
          updated_at?: string
        }
        Update: {
          baseline?: Json
          updated_at?: string
        }
        Relationships: []
      }
      legacy_imports: {
        Row: {
          user_id: string
          device_id: string
          baseline_id: string
          baseline: Json
          imported_at: string
          updated_at: string
        }
        Insert: {
          user_id?: string
          device_id: string
          baseline_id: string
          baseline: Json
          imported_at?: string
          updated_at?: string
        }
        Update: {
          baseline?: Json
          updated_at?: string
        }
        Relationships: []
      }
      achievements: {
        Row: {
          user_id: string
          achievement_id: string
          unlocked_at: string
          progress: JsonObject
        }
        Insert: {
          user_id?: string
          achievement_id: string
          unlocked_at?: string
          progress?: JsonObject
        }
        Update: {
          unlocked_at?: string
          progress?: JsonObject
        }
        Relationships: []
      }
    }
    Views: Record<string, never>
    Functions: {
      delete_account: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      get_leaderboard: {
        Args: { p_game_id: string; p_limit?: number }
        Returns: Json
      }
      import_guest_progress: {
        Args: {
          p_device_id: string
          p_baseline_id: string
          p_games: Json
        }
        Returns: Json
      }
      is_username_available: {
        Args: { candidate: string }
        Returns: boolean
      }
    }
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}
