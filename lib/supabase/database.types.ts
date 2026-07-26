export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      threads: {
        Row: {
          id: string
          title: string
          content: string
          user_id: string
          created_at: string
          updated_at: string
          category: string | null
          is_pinned: boolean
          is_locked: boolean
          view_count: number
          post_count: number
          last_post_at: string | null
        }
        Insert: {
          id?: string
          title: string
          content: string
          user_id: string
          created_at?: string
          updated_at?: string
          category?: string | null
          is_pinned?: boolean
          is_locked?: boolean
          view_count?: number
          post_count?: number
          last_post_at?: string | null
        }
        Update: {
          id?: string
          title?: string
          content?: string
          user_id?: string
          created_at?: string
          updated_at?: string
          category?: string | null
          is_pinned?: boolean
          is_locked?: boolean
          view_count?: number
          post_count?: number
          last_post_at?: string | null
        }
      }
      posts: {
        Row: {
          id: string
          thread_id: string
          content: string
          user_id: string
          created_at: string
          updated_at: string
          is_solution: boolean
        }
        Insert: {
          id?: string
          thread_id: string
          content: string
          user_id: string
          created_at?: string
          updated_at?: string
          is_solution?: boolean
        }
        Update: {
          id?: string
          thread_id?: string
          content?: string
          user_id?: string
          created_at?: string
          updated_at?: string
          is_solution?: boolean
        }
      }
      profiles: {
        Row: {
          id: string
          email: string
          display_name: string | null
          avatar_url: string | null
          bio: string | null
          created_at: string
          post_count: number
          thread_count: number
          role: string
        }
        Insert: {
          id: string
          email: string
          display_name?: string | null
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          post_count?: number
          thread_count?: number
          role?: string
        }
        Update: {
          id?: string
          email?: string
          display_name?: string | null
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          post_count?: number
          thread_count?: number
          role?: string
        }
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      claim_conversation_identity: {
        Args: {
          p_thread_id: string
        }
        Returns: Json
      }
      create_conversation: {
        Args: {
          p_title: string
          p_content: string
          p_category: string
          p_image_url: string | null
          p_entry_mode: string
        }
        Returns: string
      }
      create_reply: {
        Args: {
          p_thread_id: string
          p_parent_id: string | null
          p_content: string
          p_image_url: string | null
          p_entry_mode?: string | null
        }
        Returns: string
      }
      get_my_activity: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_my_claimable_identities: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_public_community: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_public_conversation: {
        Args: {
          p_thread_id: string
        }
        Returns: Json
      }
      toggle_contribution_upvote: {
        Args: {
          p_target_type: string
          p_target_id: string
        }
        Returns: Json
      }
    }
  }
}
