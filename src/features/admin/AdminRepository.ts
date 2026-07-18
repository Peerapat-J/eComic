import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../../lib/content/database.types';
import type {
  AuditLogRow,
  ProfileRole,
  ProfileRow,
} from '../../lib/content/types';
import { getAuthenticatedSupabaseClient } from '../../lib/supabase/authenticatedClient';

export interface AdminRepository {
  listAuditLogs(): Promise<AuditLogRow[]>;
  listProfiles(): Promise<ProfileRow[]>;
  updateProfileRole(
    profileId: string,
    role: ProfileRole | null,
  ): Promise<ProfileRow>;
}

export class AdminRepositoryError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'AdminRepositoryError';
  }
}

function authenticatedClient() {
  const client = getAuthenticatedSupabaseClient();
  if (!client) throw new AdminRepositoryError('ยังไม่ได้ตั้งค่า Supabase');
  return client;
}

export function createAdminRepository(
  client: SupabaseClient<Database> = authenticatedClient(),
): AdminRepository {
  return new SupabaseAdminRepository(client);
}

class SupabaseAdminRepository implements AdminRepository {
  constructor(private readonly client: SupabaseClient<Database>) {}

  async listProfiles() {
    const { data, error } = await this.client
      .from('profiles')
      .select()
      .order('created_at');
    if (error)
      throw new AdminRepositoryError('ไม่สามารถโหลดรายชื่อผู้ใช้ได้', {
        cause: error,
      });
    return data;
  }

  async listAuditLogs() {
    const { data, error } = await this.client
      .from('audit_logs')
      .select()
      .order('created_at', { ascending: false })
      .limit(100);
    if (error)
      throw new AdminRepositoryError('ไม่สามารถโหลด Audit log ได้', {
        cause: error,
      });
    return data;
  }

  async updateProfileRole(profileId: string, role: ProfileRole | null) {
    const { data, error } = await this.client
      .from('profiles')
      .update({ role })
      .eq('id', profileId)
      .select()
      .single();
    if (error)
      throw new AdminRepositoryError('ไม่สามารถเปลี่ยนสิทธิ์ผู้ใช้ได้', {
        cause: error,
      });
    return data;
  }
}
