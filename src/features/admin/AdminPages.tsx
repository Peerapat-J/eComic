import { Link, Navigate, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { hasPermission, type Permission } from '../../lib/auth/authorization';
import { roleName, useAuth } from '../../lib/auth/useAuth';

export function RequirePermission({
  permission,
  children,
}: {
  permission: Permission;
  children: ReactNode;
}) {
  const { profile, status } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return <main className="access-page app-shell">กำลังตรวจสอบสิทธิ์…</main>;
  }

  if (!hasPermission(profile?.role, permission)) {
    return <Navigate replace state={{ from: location }} to="/access-denied" />;
  }

  return <>{children}</>;
}

export function LoginPage() {
  const { signInWithGoogle, status, user } = useAuth();
  const location = useLocation();
  const configured = status !== 'unconfigured';
  const destination =
    (location.state as { from?: { pathname?: string } } | null)?.from
      ?.pathname ?? '/admin';

  if (user) {
    return <Navigate replace to={destination} />;
  }

  return (
    <main className="access-page app-shell">
      <p className="admin-eyebrow app-eyebrow">eComic Admin</p>
      <h1>เข้าสู่ระบบผู้ดูแล</h1>
      <p>ใช้บัญชี Google ที่ผู้ดูแลระบบกำหนดสิทธิ์ไว้เท่านั้น</p>
      <button
        className="primary-button app-button app-button--primary"
        disabled={!configured}
        onClick={() => void signInWithGoogle(destination)}
        type="button"
      >
        เข้าสู่ระบบด้วย Google
      </button>
      {!configured && <p>ยังไม่ได้ตั้งค่า Supabase Auth สำหรับระบบนี้</p>}
    </main>
  );
}

export function AccessDeniedPage() {
  const { signOut, user } = useAuth();
  const location = useLocation();

  return (
    <main className="access-page app-shell">
      <p className="admin-eyebrow app-eyebrow">403</p>
      <h1>คุณไม่มีสิทธิ์เข้าถึงหน้านี้</h1>
      <p>
        {user
          ? 'บัญชีนี้ยังไม่ได้รับสิทธิ์สำหรับคำสั่งผู้ดูแล'
          : 'กรุณาเข้าสู่ระบบด้วยบัญชีผู้ดูแลก่อนใช้งาน'}
      </p>
      <div className="access-actions">
        <Link className="secondary-button app-button" to="/">
          กลับหน้าแรก
        </Link>
        {user ? (
          <button
            className="primary-button app-button app-button--primary"
            onClick={() => void signOut()}
            type="button"
          >
            ออกจากระบบ
          </button>
        ) : (
          <Link
            className="primary-button app-button app-button--primary"
            state={location.state}
            to="/login"
          >
            ไปหน้าเข้าสู่ระบบ
          </Link>
        )}
      </div>
    </main>
  );
}

export function AdminPage() {
  const { profile, signOut, user } = useAuth();
  const role = profile?.role;
  const menu = [
    hasPermission(role, 'manage_content') && [
      'จัดการเนื้อหาการ์ตูน',
      'สร้าง แก้ไข และเผยแพร่ตอนการ์ตูน',
      '/admin/content',
    ],
    hasPermission(role, 'view_reports') && [
      'รายงานโครงการ',
      'ดูข้อมูลการอ่านและผลการมีส่วนร่วม',
      '/admin/dashboard',
    ],
    hasPermission(role, 'manage_admins') && [
      'ผู้ดูแลระบบ',
      'กำหนดบทบาทและตรวจสอบสิทธิ์',
      '/admin/users',
    ],
    hasPermission(role, 'view_audit_log') && [
      'Audit log',
      'ติดตามการแก้ไขข้อมูลสำคัญ',
      '/admin/audit-log',
    ],
  ].filter(Boolean) as [string, string, string?][];

  return (
    <main className="admin-page app-shell">
      <header className="admin-header app-page-header">
        <div>
          <p className="admin-eyebrow app-eyebrow">eComic Admin</p>
          <h1>ศูนย์ควบคุม</h1>
        </div>
        <div className="admin-account">
          <span>{user?.email}</span>
          <strong>{roleName(role)}</strong>
          <button
            className="app-button"
            onClick={() => void signOut()}
            type="button"
          >
            ออกจากระบบ
          </button>
        </div>
      </header>
      <section aria-label="เมนูที่ได้รับอนุญาต" className="admin-menu">
        {menu.map(([title, description, path]) => (
          <article className="app-panel" key={title}>
            <h2>{title}</h2>
            <p>{description}</p>
            {path && <Link to={path}>เปิดหน้าจัดการ →</Link>}
          </article>
        ))}
      </section>
    </main>
  );
}
