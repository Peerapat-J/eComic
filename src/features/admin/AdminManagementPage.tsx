import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { roleName, useAuth } from '../../lib/auth/useAuth';
import type { ProfileRole, ProfileRow } from '../../lib/content/types';
import { createAdminRepository, type AdminRepository } from './AdminRepository';

const roles: Array<{ value: ProfileRole; label: string }> = [
  { value: 'super_admin', label: 'Super Admin' },
  { value: 'content_admin', label: 'Content Admin' },
  { value: 'report_viewer', label: 'Report Viewer' },
];

export function AdminManagementPage({
  repository,
}: {
  repository?: AdminRepository;
}) {
  const defaultRepository = useRef<AdminRepository | null>(null);
  const adminRepository =
    repository ?? (defaultRepository.current ??= createAdminRepository());
  const { user } = useAuth();
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let current = true;
    void adminRepository
      .listProfiles()
      .then((data) => current && setProfiles(data))
      .catch(
        (error) =>
          current &&
          setMessage(
            error instanceof Error ? error.message : 'โหลดรายชื่อไม่สำเร็จ',
          ),
      )
      .finally(() => current && setLoading(false));
    return () => {
      current = false;
    };
  }, [adminRepository]);

  const changeRole = async (profile: ProfileRow, value: string) => {
    if (profile.id === user?.id) return;
    const role = value === '' ? null : (value as ProfileRole);
    setBusyId(profile.id);
    setMessage('กำลังบันทึกสิทธิ์…');
    try {
      const updated = await adminRepository.updateProfileRole(profile.id, role);
      setProfiles((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      );
      setMessage(`บันทึกสิทธิ์ของ ${updated.display_name ?? updated.id} แล้ว`);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'เปลี่ยนสิทธิ์ไม่สำเร็จ',
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <main className="admin-list-page app-shell">
      <header className="admin-list-page__header app-page-header">
        <div>
          <p className="admin-eyebrow app-eyebrow">Super Admin</p>
          <h1>จัดการผู้ดูแลระบบ</h1>
          <p>กำหนดสิทธิ์ให้บัญชีที่เคยเข้าสู่ระบบด้วย Google แล้ว</p>
        </div>
        <Link className="secondary-button app-button" to="/admin">
          กลับศูนย์ควบคุม
        </Link>
      </header>
      {message && (
        <p aria-live="polite" className="admin-list-page__message app-status">
          {message}
        </p>
      )}
      {loading ? (
        <p>กำลังโหลดรายชื่อ…</p>
      ) : (
        <div className="admin-table-wrap app-table-wrap">
          <table className="admin-table app-table">
            <thead>
              <tr>
                <th>ผู้ใช้</th>
                <th>สิทธิ์ปัจจุบัน</th>
                <th>กำหนดสิทธิ์</th>
              </tr>
            </thead>
            <tbody>
              {profiles.map((profile) => {
                const isSelf = profile.id === user?.id;
                return (
                  <tr key={profile.id}>
                    <td data-label="ผู้ใช้">
                      <strong>{profile.display_name ?? 'ยังไม่มีชื่อ'}</strong>
                      <span>{profile.id}</span>
                    </td>
                    <td data-label="สิทธิ์ปัจจุบัน">
                      {roleName(profile.role)}
                    </td>
                    <td data-label="กำหนดสิทธิ์">
                      <select
                        aria-label={`สิทธิ์ของ ${profile.display_name ?? profile.id}`}
                        className="app-control"
                        disabled={isSelf || busyId === profile.id}
                        title={
                          isSelf
                            ? 'ป้องกันการถอดสิทธิ์บัญชีที่กำลังใช้งาน'
                            : undefined
                        }
                        value={profile.role ?? ''}
                        onChange={(event) =>
                          void changeRole(profile, event.target.value)
                        }
                      >
                        <option value="">ไม่มีสิทธิ์ผู้ดูแล</option>
                        {profile.role === 'certificate_reviewer' && (
                          <option disabled value="certificate_reviewer">
                            Certificate Reviewer (ยังไม่เปิดใช้งาน)
                          </option>
                        )}
                        {roles.map((role) => (
                          <option key={role.value} value={role.value}>
                            {role.label}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
