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
      action_plan_inputs: {
        Row: {
          anamnese_name: string | null
          anamnese_path: string | null
          ciclo_meses: number
          created_at: string
          dia_feedback: string | null
          foto_costas_path: string | null
          foto_frente_path: string | null
          foto_lado_path: string | null
          student_id: string
          telefone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          anamnese_name?: string | null
          anamnese_path?: string | null
          ciclo_meses?: number
          created_at?: string
          dia_feedback?: string | null
          foto_costas_path?: string | null
          foto_frente_path?: string | null
          foto_lado_path?: string | null
          student_id: string
          telefone?: string | null
          updated_at?: string
        }
        Update: {
          anamnese_name?: string | null
          anamnese_path?: string | null
          ciclo_meses?: number
          created_at?: string
          dia_feedback?: string | null
          foto_costas_path?: string | null
          foto_frente_path?: string | null
          foto_lado_path?: string | null
          student_id?: string
          telefone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "action_plan_inputs_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      action_plans: {
        Row: {
          active: boolean
          created_at: string
          id: string
          pdf_name: string | null
          pdf_path: string | null
          student_id: string
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          pdf_name?: string | null
          pdf_path?: string | null
          student_id: string
          title?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          pdf_name?: string | null
          pdf_path?: string | null
          student_id?: string
          title?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      checkins: {
        Row: {
          adesao: string | null
          created_at: string
          data_recebida: string
          data_respondida: string | null
          explicacao: string | null
          fome_sono_energia: string | null
          fotos_ok: boolean
          id: string
          medidas: string | null
          o_que_mudou: string | null
          peso_medio: number | null
          status: Database["public"]["Enums"]["checkin_status"]
          student_id: string
          trainer_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          adesao?: string | null
          created_at?: string
          data_recebida?: string
          data_respondida?: string | null
          explicacao?: string | null
          fome_sono_energia?: string | null
          fotos_ok?: boolean
          id?: string
          medidas?: string | null
          o_que_mudou?: string | null
          peso_medio?: number | null
          status?: Database["public"]["Enums"]["checkin_status"]
          student_id: string
          trainer_id?: string | null
          updated_at?: string
        }
        Update: {
          adesao?: string | null
          created_at?: string
          data_recebida?: string
          data_respondida?: string | null
          explicacao?: string | null
          fome_sono_energia?: string | null
          fotos_ok?: boolean
          id?: string
          medidas?: string | null
          o_que_mudou?: string | null
          peso_medio?: number | null
          status?: Database["public"]["Enums"]["checkin_status"]
          student_id?: string
          trainer_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "checkins_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checkins_trainer_id_fkey"
            columns: ["trainer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cron_runs: {
        Row: {
          detail: Json | null
          id: number
          job_name: string
          ran_at: string
          status_code: number
        }
        ComputedFields: never
        Insert: {
          detail?: Json | null
          id?: number
          job_name: string
          ran_at?: string
          status_code: number
        }
        Update: {
          detail?: Json | null
          id?: number
          job_name?: string
          ran_at?: string
          status_code?: number
        }
        Relationships: []
      }
      daily_logs: {
        Row: {
          created_at: string
          daily_score: number
          id: string
          log_date: string
          rest_day: boolean
          student_id: string
          trained: boolean
          updated_at: string
          water_ml: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          daily_score?: number
          id?: string
          log_date?: string
          rest_day?: boolean
          student_id: string
          trained?: boolean
          updated_at?: string
          water_ml?: number
        }
        Update: {
          created_at?: string
          daily_score?: number
          id?: string
          log_date?: string
          rest_day?: boolean
          student_id?: string
          trained?: boolean
          updated_at?: string
          water_ml?: number
        }
        Relationships: [
          {
            foreignKeyName: "daily_logs_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      diet_prescriptions: {
        Row: {
          created_at: string
          data: NonNullable<Json>
          observacoes: string | null
          source_name: string | null
          student_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data?: NonNullable<Json>
          observacoes?: string | null
          source_name?: string | null
          student_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          data?: NonNullable<Json>
          observacoes?: string | null
          source_name?: string | null
          student_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      exercise_gallery: {
        Row: {
          created_at: string
          description: string | null
          id: string
          muscle_group: string
          title: string
          youtube_url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          muscle_group?: string
          title: string
          youtube_url: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          muscle_group?: string
          title?: string
          youtube_url?: string
        }
        Relationships: []
      }
      logbook_entries: {
        Row: {
          block_key: string
          block_label: string | null
          created_at: string
          entry_date: string
          exercise: string
          id: string
          load: string
          order_index: number
          reps: string
          set_index: number | null
          student_id: string
          updated_at: string
          week_number: number | null
        }
        ComputedFields: never
        Insert: {
          block_key?: never
          block_label?: string | null
          created_at?: string
          entry_date?: string
          exercise?: string
          id?: string
          load?: string
          order_index?: number
          reps?: string
          set_index?: number | null
          student_id: string
          updated_at?: string
          week_number?: number | null
        }
        Update: {
          block_key?: never
          block_label?: string | null
          created_at?: string
          entry_date?: string
          exercise?: string
          id?: string
          load?: string
          order_index?: number
          reps?: string
          set_index?: number | null
          student_id?: string
          updated_at?: string
          week_number?: number | null
        }
        Relationships: []
      }
      meal_checks: {
        Row: {
          daily_log_id: string
          done: boolean
          id: string
          meal_name: string
          order_index: number
          rating: number
        }
        ComputedFields: never
        Insert: {
          daily_log_id: string
          done?: boolean
          id?: string
          meal_name: string
          order_index?: number
          rating?: number
        }
        Update: {
          daily_log_id?: string
          done?: boolean
          id?: string
          meal_name?: string
          order_index?: number
          rating?: number
        }
        Relationships: [
          {
            foreignKeyName: "meal_checks_daily_log_id_fkey"
            columns: ["daily_log_id"]
            isOneToOne: false
            referencedRelation: "daily_logs"
            referencedColumns: ["id"]
          },
        ]
      }
      meal_items: {
        Row: {
          calories: number | null
          carbs: number | null
          fat: number | null
          food_name: string
          id: string
          meal_id: string
          notes: string | null
          order_index: number
          protein: number | null
          quantity: string | null
        }
        ComputedFields: never
        Insert: {
          calories?: number | null
          carbs?: number | null
          fat?: number | null
          food_name?: string
          id?: string
          meal_id: string
          notes?: string | null
          order_index?: number
          protein?: number | null
          quantity?: string | null
        }
        Update: {
          calories?: number | null
          carbs?: number | null
          fat?: number | null
          food_name?: string
          id?: string
          meal_id?: string
          notes?: string | null
          order_index?: number
          protein?: number | null
          quantity?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "meal_items_meal_id_fkey"
            columns: ["meal_id"]
            isOneToOne: false
            referencedRelation: "meals"
            referencedColumns: ["id"]
          },
        ]
      }
      meals: {
        Row: {
          id: string
          meal_name: string
          meal_time: string | null
          order_index: number
          plan_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          meal_name?: string
          meal_time?: string | null
          order_index?: number
          plan_id: string
        }
        Update: {
          id?: string
          meal_name?: string
          meal_time?: string | null
          order_index?: number
          plan_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meals_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "nutrition_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_log: {
        Row: {
          created_at: string
          id: string
          sent_date: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          sent_date: string
          type: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          sent_date?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      nutrition_plans: {
        Row: {
          active: boolean
          general_notes: string | null
          id: string
          pdf_name: string | null
          pdf_path: string | null
          student_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          general_notes?: string | null
          id?: string
          pdf_name?: string | null
          pdf_path?: string | null
          student_id: string
          title?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          general_notes?: string | null
          id?: string
          pdf_name?: string | null
          pdf_path?: string | null
          student_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "nutrition_plans_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_correction_log: {
        Row: {
          acao: string
          aluno_id: string
          aplicado_em: string
          aplicado_por: string | null
          id: string
          nome: string | null
          plano_antes: string | null
          plano_depois: string | null
          run_id: string
          status: string
          treinador: string | null
          valor_antes: string | null
          valor_correto: string | null
          valor_depois: string | null
        }
        ComputedFields: never
        Insert: {
          acao: string
          aluno_id: string
          aplicado_em?: string
          aplicado_por?: string | null
          id?: string
          nome?: string | null
          plano_antes?: string | null
          plano_depois?: string | null
          run_id: string
          status: string
          treinador?: string | null
          valor_antes?: string | null
          valor_correto?: string | null
          valor_depois?: string | null
        }
        Update: {
          acao?: string
          aluno_id?: string
          aplicado_em?: string
          aplicado_por?: string | null
          id?: string
          nome?: string | null
          plano_antes?: string | null
          plano_depois?: string | null
          run_id?: string
          status?: string
          treinador?: string | null
          valor_antes?: string | null
          valor_correto?: string | null
          valor_depois?: string | null
        }
        Relationships: []
      }
      plan_import_batches: {
        Row: {
          arquivo: string
          criado_em: string
          criado_por: string | null
          id: string
          totais: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          arquivo: string
          criado_em?: string
          criado_por?: string | null
          id?: string
          totais?: NonNullable<Json>
        }
        Update: {
          arquivo?: string
          criado_em?: string
          criado_por?: string | null
          id?: string
          totais?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "plan_import_batches_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_import_rows: {
        Row: {
          aluno_sugerido_id: string | null
          batch_id: string
          chave_nome: string
          chave_telefone: string | null
          confianca: string
          created_at: string
          data_compra: string | null
          id: string
          linha: number
          motivo: string
          nome_planilha: string
          plano: string | null
          status: string
          telefone_planilha: string | null
          updated_at: string
          vencimento: string
        }
        ComputedFields: never
        Insert: {
          aluno_sugerido_id?: string | null
          batch_id: string
          chave_nome: string
          chave_telefone?: string | null
          confianca: string
          created_at?: string
          data_compra?: string | null
          id?: string
          linha: number
          motivo: string
          nome_planilha: string
          plano?: string | null
          status?: string
          telefone_planilha?: string | null
          updated_at?: string
          vencimento: string
        }
        Update: {
          aluno_sugerido_id?: string | null
          batch_id?: string
          chave_nome?: string
          chave_telefone?: string | null
          confianca?: string
          created_at?: string
          data_compra?: string | null
          id?: string
          linha?: number
          motivo?: string
          nome_planilha?: string
          plano?: string | null
          status?: string
          telefone_planilha?: string | null
          updated_at?: string
          vencimento?: string
        }
        Relationships: [
          {
            foreignKeyName: "plan_import_rows_aluno_sugerido_id_fkey"
            columns: ["aluno_sugerido_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plan_import_rows_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "plan_import_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          active: boolean
          avatar_url: string | null
          birth_date: string | null
          created_at: string
          email: string
          full_name: string
          height_cm: number | null
          id: string
          initial_weight_kg: number | null
          last_banner_seen_at: string | null
          phone: string | null
          trainer_id: string | null
          training_block_idx: number | null
          training_week_idx: number | null
          water_ml_per_kg: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          avatar_url?: string | null
          birth_date?: string | null
          created_at?: string
          email: string
          full_name?: string
          height_cm?: number | null
          id: string
          initial_weight_kg?: number | null
          last_banner_seen_at?: string | null
          phone?: string | null
          trainer_id?: string | null
          training_block_idx?: number | null
          training_week_idx?: number | null
          water_ml_per_kg?: number
        }
        Update: {
          active?: boolean
          avatar_url?: string | null
          birth_date?: string | null
          created_at?: string
          email?: string
          full_name?: string
          height_cm?: number | null
          id?: string
          initial_weight_kg?: number | null
          last_banner_seen_at?: string | null
          phone?: string | null
          trainer_id?: string | null
          training_block_idx?: number | null
          training_week_idx?: number | null
          water_ml_per_kg?: number
        }
        Relationships: [
          {
            foreignKeyName: "profiles_trainer_id_fkey"
            columns: ["trainer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      registro_neutral_days: {
        Row: {
          created_by: string
          enabled: boolean
          log_date: string
          student_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_by: string
          enabled?: boolean
          log_date: string
          student_id: string
          updated_at?: string
        }
        Update: {
          created_by?: string
          enabled?: boolean
          log_date?: string
          student_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "registro_neutral_days_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reminders: {
        Row: {
          concluido: boolean
          created_at: string
          data_alvo: string
          id: string
          student_id: string
          texto: string
          trainer_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          concluido?: boolean
          created_at?: string
          data_alvo: string
          id?: string
          student_id: string
          texto: string
          trainer_id?: string | null
          updated_at?: string
        }
        Update: {
          concluido?: boolean
          created_at?: string
          data_alvo?: string
          id?: string
          student_id?: string
          texto?: string
          trainer_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminders_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminders_trainer_id_fkey"
            columns: ["trainer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      streaks: {
        Row: {
          current_streak: number
          last_completed_date: string | null
          last_milestone: number
          longest_streak: number
          shield_progress: number
          shields: number
          student_id: string
          total_completed_days: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          current_streak?: number
          last_completed_date?: string | null
          last_milestone?: number
          longest_streak?: number
          shield_progress?: number
          shields?: number
          student_id: string
          total_completed_days?: number
          updated_at?: string
        }
        Update: {
          current_streak?: number
          last_completed_date?: string | null
          last_milestone?: number
          longest_streak?: number
          shield_progress?: number
          shields?: number
          student_id?: string
          total_completed_days?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "streaks_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      structured_training_plans: {
        Row: {
          created_at: string
          plan: NonNullable<Json>
          source_name: string | null
          start_date: string | null
          student_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          plan?: NonNullable<Json>
          source_name?: string | null
          start_date?: string | null
          student_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          plan?: NonNullable<Json>
          source_name?: string | null
          start_date?: string | null
          student_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "structured_training_plans_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      student_crm: {
        Row: {
          checkin_dia: number | null
          created_at: string
          data_inicio: string | null
          data_vencimento: string | null
          objetivo: string | null
          plano_tipo: Database["public"]["Enums"]["crm_plano_tipo"] | null
          proximo_checkin: string | null
          restricoes: string | null
          status: Database["public"]["Enums"]["crm_status"]
          student_id: string
          updated_at: string
          whatsapp_grupo_url: string | null
        }
        ComputedFields: never
        Insert: {
          checkin_dia?: number | null
          created_at?: string
          data_inicio?: string | null
          data_vencimento?: string | null
          objetivo?: string | null
          plano_tipo?: Database["public"]["Enums"]["crm_plano_tipo"] | null
          proximo_checkin?: string | null
          restricoes?: string | null
          status?: Database["public"]["Enums"]["crm_status"]
          student_id: string
          updated_at?: string
          whatsapp_grupo_url?: string | null
        }
        Update: {
          checkin_dia?: number | null
          created_at?: string
          data_inicio?: string | null
          data_vencimento?: string | null
          objetivo?: string | null
          plano_tipo?: Database["public"]["Enums"]["crm_plano_tipo"] | null
          proximo_checkin?: string | null
          restricoes?: string | null
          status?: Database["public"]["Enums"]["crm_status"]
          student_id?: string
          updated_at?: string
          whatsapp_grupo_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "student_crm_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      student_inactivity: {
        Row: {
          created_at: string
          inativo_desde: string
          marcado_por: string | null
          motivo: string | null
          student_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          inativo_desde: string
          marcado_por?: string | null
          motivo?: string | null
          student_id: string
        }
        Update: {
          created_at?: string
          inativo_desde?: string
          marcado_por?: string | null
          motivo?: string | null
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_inactivity_marcado_por_fkey"
            columns: ["marcado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_inactivity_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      student_notes: {
        Row: {
          anexo_url: string | null
          categoria: Database["public"]["Enums"]["note_categoria"]
          created_at: string
          data: string
          id: string
          student_id: string
          texto: string
          trainer_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          anexo_url?: string | null
          categoria?: Database["public"]["Enums"]["note_categoria"]
          created_at?: string
          data?: string
          id?: string
          student_id: string
          texto: string
          trainer_id?: string | null
          updated_at?: string
        }
        Update: {
          anexo_url?: string | null
          categoria?: Database["public"]["Enums"]["note_categoria"]
          created_at?: string
          data?: string
          id?: string
          student_id?: string
          texto?: string
          trainer_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_notes_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_notes_trainer_id_fkey"
            columns: ["trainer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      student_plans: {
        Row: {
          data_compra: string | null
          import_row_id: string | null
          origem: string
          plano: string | null
          student_id: string
          updated_at: string
          updated_by: string | null
          vencimento: string
        }
        ComputedFields: never
        Insert: {
          data_compra?: string | null
          import_row_id?: string | null
          origem: string
          plano?: string | null
          student_id: string
          updated_at?: string
          updated_by?: string | null
          vencimento: string
        }
        Update: {
          data_compra?: string | null
          import_row_id?: string | null
          origem?: string
          plano?: string | null
          student_id?: string
          updated_at?: string
          updated_by?: string | null
          vencimento?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_plans_import_row_id_fkey"
            columns: ["import_row_id"]
            isOneToOne: false
            referencedRelation: "plan_import_rows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_plans_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_plans_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      training_exercises: {
        Row: {
          day_label: string
          exercise_name: string
          gallery_video_id: string | null
          id: string
          load: string | null
          notes: string | null
          order_index: number
          plan_id: string
          reps: string | null
          rest: string | null
          sets: string | null
        }
        ComputedFields: never
        Insert: {
          day_label?: string
          exercise_name?: string
          gallery_video_id?: string | null
          id?: string
          load?: string | null
          notes?: string | null
          order_index?: number
          plan_id: string
          reps?: string | null
          rest?: string | null
          sets?: string | null
        }
        Update: {
          day_label?: string
          exercise_name?: string
          gallery_video_id?: string | null
          id?: string
          load?: string | null
          notes?: string | null
          order_index?: number
          plan_id?: string
          reps?: string | null
          rest?: string | null
          sets?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "training_exercises_gallery_video_id_fkey"
            columns: ["gallery_video_id"]
            isOneToOne: false
            referencedRelation: "exercise_gallery"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "training_exercises_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "training_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      training_plans: {
        Row: {
          active: boolean
          id: string
          pdf_name: string | null
          pdf_path: string | null
          student_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          id?: string
          pdf_name?: string | null
          pdf_path?: string | null
          student_id: string
          title?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          id?: string
          pdf_name?: string | null
          pdf_path?: string | null
          student_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "training_plans_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      weight_entries: {
        Row: {
          created_at: string
          entry_date: string
          id: string
          student_id: string
          weight_kg: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entry_date?: string
          id?: string
          student_id: string
          weight_kg: number
        }
        Update: {
          created_at?: string
          entry_date?: string
          id?: string
          student_id?: string
          weight_kg?: number
        }
        Relationships: [
          {
            foreignKeyName: "weight_entries_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      my_plan: {
        Row: {
          plano: string | null
          vencimento: string | null
        }
        ComputedFields: never
        Insert: {
          plano?: string | null
          vencimento?: string | null
        }
        Update: {
          plano?: string | null
          vencimento?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      add_registro_water: {
        Args: { p_delta: number; p_log_id: string }
        Returns: undefined
      }
      get_inactivity_counts: {
        Args: Record<PropertyKey, never>
        Returns: {
          inactive_students: number
          total_students: number
          trainer_id: string
        }[]
      }
      get_last_real_activity: {
        Args: { _student_ids: string[] }
        Returns: {
          last_date: string
          student_id: string
        }[]
      }
      get_latest_note_dates: {
        Args: Record<PropertyKey, never>
        Returns: {
          last_date: string
          student_id: string
        }[]
      }
      get_latest_weights_kg: {
        Args: { _student_ids: string[] }
        Returns: {
          student_id: string
          weight_kg: number
        }[]
      }
      get_leaderboard: {
        Args: { _caller: string; _period: string }
        Returns: {
          current_streak: number
          full_name: string
          is_self: boolean
          points: number
          points_above: number
          rank_position: number
          student_id: string
          total_participants: number
          trainer_id: string
          trainer_name: string
        }[]
      }
      get_managed_student_plans: {
        Args: Record<PropertyKey, never>
        Returns: {
          plano: string
          student_id: string
          vencimento: string
        }[]
      }
      get_trainer_leaderboard: {
        Args: { _caller: string; _period: string }
        Returns: {
          active_students: number
          avg_points: number
          avg_streak: number
          trainer_id: string
          trainer_name: string
        }[]
      }
      registro_day_snapshot: {
        Args: { _date: string; _student: string }
        Returns: Json
      }
    }
    Enums: {
      app_role: "aluno" | "treinador" | "admin"
      checkin_status: "recebido" | "respondido"
      crm_plano_tipo: "mensal" | "trimestral" | "semestral"
      crm_status:
        | "ativo"
        | "aguardando_checkin"
        | "aguardando_resposta"
        | "plano_a_montar"
        | "renovacao_proxima"
      note_categoria:
        | "dieta"
        | "treino"
        | "saude"
        | "sono"
        | "feedback"
        | "ajuste"
        | "geral"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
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
      app_role: ["aluno", "treinador", "admin"],
      checkin_status: ["recebido", "respondido"],
      crm_plano_tipo: ["mensal", "trimestral", "semestral"],
      crm_status: [
        "ativo",
        "aguardando_checkin",
        "aguardando_resposta",
        "plano_a_montar",
        "renovacao_proxima",
      ],
      note_categoria: [
        "dieta",
        "treino",
        "saude",
        "sono",
        "feedback",
        "ajuste",
        "geral",
      ],
    },
  },
} as const
