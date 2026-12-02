import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { activities, notifications, profiles, users } from './schema.ts';

export async function getOrCreateUser(
  uid: string,
  email: string,
  name = '',
  authProvider = 'google',
  avatarUrl = '',
  emailVerified = false
) {
  try {
    const cleanEmail = email.toLowerCase().trim();
    const existingByEmail = cleanEmail
      ? await db.select().from(users).where(eq(users.email, cleanEmail)).limit(1)
      : [];

    if (existingByEmail.length > 0 && existingByEmail[0].uid !== uid) {
      // Never merge identities based only on an email string. Account linking
      // must be an explicit, separately verified flow.
      if (!emailVerified) {
        throw new Error('Verified email is required before account linking.');
      }
      throw new Error('An account already exists for this email. Sign in with its original provider to link accounts.');
    }

    const result = await db
      .insert(users)
      .values({
        uid,
        email: cleanEmail,
        name: name || cleanEmail.split('@')[0] || 'Student',
        authProvider,
        emailVerified,
        avatarUrl,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: cleanEmail,
          emailVerified,
          ...(name ? { name } : {}),
          ...(avatarUrl ? { avatarUrl } : {}),
        },
      })
      .returning();

    await ensureProfileExists(result[0].id, result[0].name);
    return result[0];
  } catch (error) {
    console.error('Database query failed in getOrCreateUser:', error);
    throw new Error('Failed to synchronize user account.', { cause: error });
  }
}

export async function ensureProfileExists(userId: number, name = '') {
  try {
    const existing = await db
      .select()
      .from(profiles)
      .where(eq(profiles.userId, userId))
      .limit(1);

    if (existing.length > 0) return existing[0];

    const baseSlug = (name || 'candidate')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'candidate';
    const slug = `${baseSlug}-${userId}`;

    const created = await db
      .insert(profiles)
      .values({
        userId,
        portfolioSlug: slug,
      })
      .onConflictDoNothing()
      .returning();

    if (created.length > 0) {
      await db.insert(notifications).values({
        userId,
        title: 'Welcome to CareerOS',
        message: 'Complete your career onboarding so your AI strategist can map your path.',
        type: 'info',
        module: 'onboarding',
      });
      await db.insert(activities).values({
        userId,
        action: 'Workspace initialized',
        detail: 'Created personal CareerOS command center',
        module: 'dashboard',
      });
      return created[0];
    }

    const fallback = await db
      .select()
      .from(profiles)
      .where(eq(profiles.userId, userId))
      .limit(1);
    return fallback[0];
  } catch (error) {
    console.error('Database query failed in ensureProfileExists:', error);
    throw new Error('Failed to load user profile.', { cause: error });
  }
}
