/**
 * Controlled One-Time Admin / Moderator Provisioning Script
 *
 * Usage:
 *   npx tsx scripts/provision-admin.ts --email admin@example.com --role admin
 *   npx tsx scripts/provision-admin.ts --uid <FIREBASE_UID> --role moderator
 *   npx tsx scripts/provision-admin.ts --uid <FIREBASE_UID> --revoke
 *
 * Requires FIREBASE_SERVICE_ACCOUNT_BASE64 (or emulator env vars) in environment.
 */
import 'dotenv/config';
import { firebaseAdmin } from '../src/services/firebase-admin';
import { setAuthoritativeUserRole } from '../src/server/authMiddleware';
import type { CommunityRole } from '../src/types/forum';

function parseArgs(argv: string[]) {
  const args: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) {
      args[key] = next;
      i += 1;
    } else {
      args[key] = true;
    }
  }
  return args;
}

async function main() {
  if (!firebaseAdmin?.adminAuth || !firebaseAdmin?.adminDb) {
    console.error(
      'Error: Firebase Admin SDK is not initialized. Set FIREBASE_SERVICE_ACCOUNT_BASE64 (or emulator env vars).'
    );
    process.exit(1);
  }

  const args = parseArgs(process.argv.slice(2));
  const uidArg = typeof args.uid === 'string' ? args.uid.trim() : undefined;
  const emailArg = typeof args.email === 'string' ? args.email.trim() : undefined;
  const revoke = Boolean(args.revoke);
  const roleArg = (typeof args.role === 'string' ? args.role.trim() : 'admin') as CommunityRole;
  const changedBy = typeof args.actor === 'string' ? args.actor.trim() : 'cli:provision-admin';

  if (!uidArg && !emailArg) {
    console.error(
      'Usage: npx tsx scripts/provision-admin.ts (--uid <uid> | --email <email>) [--role admin|moderator|member] [--revoke]'
    );
    process.exit(1);
  }

  if (!['admin', 'moderator', 'member'].includes(roleArg)) {
    console.error(`Invalid --role "${roleArg}". Must be admin, moderator, or member.`);
    process.exit(1);
  }

  const userRecord = uidArg
    ? await firebaseAdmin.adminAuth.getUser(uidArg)
    : await firebaseAdmin.adminAuth.getUserByEmail(emailArg!);

  if (!revoke && !userRecord.emailVerified && !args.force) {
    console.error(
      `Refusing to grant "${roleArg}" to unverified user ${userRecord.uid} (${userRecord.email}). Pass --force to override.`
    );
    process.exit(1);
  }

  const result = await setAuthoritativeUserRole({
    targetUid: userRecord.uid,
    newRole: roleArg,
    changedBy,
    revoke,
    email: userRecord.email || null,
    reason: revoke ? 'cli_revocation' : 'cli_provisioning',
  });

  console.log(JSON.stringify({ ok: true, ...result }));
}

main().catch((err) => {
  console.error('Provisioning failed:', err);
  process.exit(1);
});
