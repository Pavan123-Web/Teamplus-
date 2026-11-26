import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { users } from './schema.ts';

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string,
  photoUrl?: string
) {
  try {
    // Check if a user record already exists with this email under another UID
    const existingByEmail = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (existingByEmail.length > 0 && existingByEmail[0].uid !== uid) {
      const updated = await db
        .update(users)
        .set({
          uid,
          ...(displayName ? { displayName } : {}),
          ...(photoUrl !== undefined ? { photoUrl } : {}),
        })
        .where(eq(users.email, email))
        .returning();
      return updated[0];
    }

    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName || null,
        photoUrl: photoUrl || null,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          ...(displayName ? { displayName } : {}),
          ...(photoUrl !== undefined ? { photoUrl } : {}),
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database getOrCreateUser query failed:', error);
    return {
      uid,
      email,
      displayName: displayName || null,
      photoUrl: photoUrl || null,
    };
  }
}
