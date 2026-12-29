import { utcNow, getDb } from '../src/config/database.js';
import { createUser, findUserByEmail, hashPassword, normalizeEmail } from '../src/models/userModel.js';
import { getPermissionsForRole, recordAdminAudit } from '../src/services/telemetryService.js';

export function ensureAdminAccount({ name = 'Platform Super Admin', email, password, role = 'super_admin' }) {
  const cleanEmail = normalizeEmail(email);
  if (!cleanEmail || !password) return null;
  const db = getDb();
  const existing = findUserByEmail(cleanEmail);
  const now = utcNow();

  if (existing) {
    db.prepare(
      "UPDATE users SET password_hash = ?, role = ?, status = 'active', email_verified = 1 WHERE id = ?",
    ).run(hashPassword(password), role, existing.id);
    db.prepare(
      `INSERT INTO admins(user_id, role, granted_by, is_active, created_at, updated_at)
       VALUES(?, ?, 'bootstrap', 1, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET role = excluded.role, is_active = 1, updated_at = excluded.updated_at`,
    ).run(existing.id, role, now, now);
    return {
      id: existing.id,
      name: existing.name,
      email: existing.email,
      role,
      permissions: getPermissionsForRole(role),
    };
  }

  const created = createUser({ name, email: cleanEmail, password, role, emailVerified: true });
  recordAdminAudit({
    adminUserId: created.id,
    adminEmail: created.email,
    adminRole: role,
    action: 'admin_seeded',
    targetType: 'admin',
    targetId: created.id,
    reason: 'CLI/env setup',
  });
  return {
    id: created.id,
    name: created.name,
    email: created.email,
    role,
    permissions: getPermissionsForRole(role),
  };
}

export function ensureEnvSuperAdmin() {
  const email = process.env.ALIGNCV_SUPER_ADMIN_EMAIL;
  const password = process.env.ALIGNCV_SUPER_ADMIN_PASSWORD;
  if (!email || !password) return null;
  if (findUserByEmail(email)) return null;
  return ensureAdminAccount({ name: 'Super Admin', email, password, role: 'super_admin' });
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('createAdmin.js')) {
  const [emailArg, passArg, roleArg = 'super_admin', nameArg = 'Super Admin'] = process.argv.slice(2);
  if (!emailArg || !passArg) {
    console.error('Usage: node scripts/createAdmin.js <email> <password> [super_admin|admin|support_admin|analytics_admin] [name]');
    process.exit(1);
  }
  const out = ensureAdminAccount({ name: nameArg, email: emailArg, password: passArg, role: roleArg });
  console.log('Admin account ready:', JSON.stringify(out, null, 2));
}
