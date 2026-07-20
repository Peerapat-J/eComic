import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { AuditLogRow } from '../../lib/content/types';
import { createAdminRepository, type AdminRepository } from './AdminRepository';

const actionLabels: Record<AuditLogRow['action'], string> = {
  insert: 'สร้าง',
  update: 'แก้ไข',
  delete: 'ลบ',
  view_sensitive: 'เปิดดูข้อมูลอ่อนไหว',
  export: 'ส่งออกรายงาน',
};

export function AuditLogPage({ repository }: { repository?: AdminRepository }) {
  const defaultRepository = useRef<AdminRepository | null>(null);
  const adminRepository =
    repository ?? (defaultRepository.current ??= createAdminRepository());
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let current = true;
    void adminRepository
      .listAuditLogs()
      .then((data) => current && setLogs(data))
      .catch(
        (error) =>
          current &&
          setMessage(
            error instanceof Error ? error.message : 'โหลด Audit log ไม่สำเร็จ',
          ),
      )
      .finally(() => current && setLoading(false));
    return () => {
      current = false;
    };
  }, [adminRepository]);

  return (
    <main className="admin-list-page app-shell">
      <header className="admin-list-page__header app-page-header">
        <div>
          <p className="admin-eyebrow app-eyebrow">Super Admin</p>
          <h1>Audit log</h1>
          <p>ตรวจสอบว่าใครเปลี่ยนข้อมูลสำคัญ เมื่อไร และเปลี่ยนอะไร</p>
        </div>
        <Link className="secondary-button app-button" to="/admin">
          กลับศูนย์ควบคุม
        </Link>
      </header>
      {message && (
        <p className="admin-list-page__message app-status" role="alert">
          {message}
        </p>
      )}
      {loading ? (
        <p>กำลังโหลดประวัติ…</p>
      ) : logs.length === 0 ? (
        <p className="admin-list-page__message app-status">
          ยังไม่มีประวัติการแก้ไข
        </p>
      ) : (
        <div className="admin-table-wrap app-table-wrap">
          <table className="admin-table app-table audit-table">
            <thead>
              <tr>
                <th>เวลา</th>
                <th>การกระทำ</th>
                <th>ข้อมูล</th>
                <th>ผู้ดำเนินการ</th>
                <th>รายละเอียด</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id}>
                  <td data-label="เวลา">
                    {new Date(log.created_at).toLocaleString('th-TH')}
                  </td>
                  <td data-label="การกระทำ">{actionLabels[log.action]}</td>
                  <td data-label="ข้อมูล">
                    <strong>{log.entity_type}</strong>
                    <span>{log.entity_id}</span>
                  </td>
                  <td data-label="ผู้ดำเนินการ">{log.actor_id ?? 'ระบบ'}</td>
                  <td data-label="รายละเอียด">
                    <details>
                      <summary>ดูข้อมูลก่อน/หลัง</summary>
                      <div className="audit-details">
                        <section>
                          <strong>ก่อนแก้ไข</strong>
                          <pre>
                            {JSON.stringify(log.before_data, null, 2) ?? '—'}
                          </pre>
                        </section>
                        <section>
                          <strong>หลังแก้ไข</strong>
                          <pre>
                            {JSON.stringify(log.after_data, null, 2) ?? '—'}
                          </pre>
                        </section>
                      </div>
                    </details>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
