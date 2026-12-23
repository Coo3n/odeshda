import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { AuthUser } from './auth.ts';
import type { BodyProfile, Gender } from './bodyProfile.ts';
import type { Preferences } from './preferences.ts';
import { parseBodyProportions } from '../../shared/bodyProportions.ts';
import type { Mood } from '../../shared/moods.ts';

/** What the server knows about a saved 3D head, without the file itself. */
export interface StoredAvatar {
  neckSkinHex: string;
  updatedAt: string;
}

/** A file kept in the database: its bytes and what kind of file it is, for example "image/png". */
export interface StoredFile {
  bytes: Uint8Array;
  contentType: string;
}

/** One uploaded garment of a user, without its photo. */
export interface StoredGarment {
  /** The id the website gave the garment. Two users can use the same id: a garment is found by user and id together. */
  id: string;
  /** What the website needs to show the garment again, as JSON text. wardrobeRoutes.ts explains it. */
  detailsJson: string;
}

/**
 * Everything the server keeps for the signed-in users. All of it is in the one SQLite file, the files included:
 * the 3D head and the clothing photos are stored as bytes in a column, not as files in a folder.
 *
 * Every function takes the user id and only touches the rows of that user.
 */
export interface UsersDb {
  /** The saved body details of one user, or null when the user has not saved any. */
  getProfile(userId: string): BodyProfile | null;
  /** Creates the user's row, or updates it when the user already has one. */
  saveProfile(user: AuthUser, profile: BodyProfile): void;

  /** The neck colour and the save time of one user's 3D head, or null when the user has no head. */
  getAvatar(userId: string): StoredAvatar | null;
  /** The 3D head file (.glb) of one user, or null. It has about 40 MB, so call this only to send the file. */
  getAvatarHeadGlb(userId: string): Uint8Array | null;
  /** Saves the 3D head file and the neck colour of one user. A head the user had before is replaced. */
  saveAvatar(userId: string, avatar: { headGlb: Uint8Array; neckSkinHex: string }): StoredAvatar;

  /** The saved preferences of one user, or null when the user has not saved any. */
  getPreferences(userId: string): Preferences | null;
  savePreferences(userId: string, preferences: Preferences): void;

  /** The uploaded garments of one user, newest first, without the photos. */
  listGarments(userId: string): StoredGarment[];
  /** True when the user has a garment with this id. */
  hasGarment(userId: string, garmentId: string): boolean;
  /** How many garments the user has. */
  countGarments(userId: string): number;
  /** Saves one garment with its photo. A garment of the same user with the same id is replaced. */
  saveGarment(userId: string, garment: StoredGarment, photo: StoredFile): void;
  /** The photo of one garment, or null when the user has no garment with this id. */
  getGarmentPhoto(userId: string, garmentId: string): StoredFile | null;
  /** Removes one garment and its photo. Does nothing when the user has no garment with this id. */
  deleteGarment(userId: string, garmentId: string): void;

  close(): void;
}

/**
 * Opens the SQLite database and creates the tables that are missing.
 * Every table has the Auth0 user id in its key, so two users can never share a row.
 *
 * @param file Path of the database file, or ":memory:" for a database that lives only until the process ends.
 */
export function openUsersDb(file: string): UsersDb {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const database = new DatabaseSync(file);

  // STRICT makes SQLite refuse a value of the wrong type. The times are in UTC.
  // BLOB is the column type for bytes: here the 3D head file and the clothing photos.
  database.exec(`
    CREATE TABLE IF NOT EXISTS users (
      auth0_user_id TEXT PRIMARY KEY,
      email TEXT,
      gender TEXT NOT NULL,
      height_cm INTEGER NOT NULL,
      weight_kg INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    ) STRICT;

    CREATE TABLE IF NOT EXISTS avatar_heads (
      auth0_user_id TEXT PRIMARY KEY,
      head_glb BLOB NOT NULL,
      neck_skin_hex TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    ) STRICT;

    CREATE TABLE IF NOT EXISTS preferences (
      auth0_user_id TEXT PRIMARY KEY,
      mood TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    ) STRICT;

    CREATE TABLE IF NOT EXISTS garments (
      auth0_user_id TEXT NOT NULL,
      garment_id TEXT NOT NULL,
      details_json TEXT NOT NULL,
      photo BLOB NOT NULL,
      photo_type TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (auth0_user_id, garment_id)
    ) STRICT;
  `);

  // Keep existing accounts and their head and clothing files when updating an older database.
  if (!database.prepare('PRAGMA table_info(users)').all().some(column => column.name === 'proportions_json')) {
    database.exec('ALTER TABLE users ADD COLUMN proportions_json TEXT');
  }

  // The "?" marks are filled in by SQLite itself. Never build SQL text from user input.
  const selectProfile = database.prepare('SELECT gender, height_cm, weight_kg, proportions_json FROM users WHERE auth0_user_id = ?');
  const saveProfile = database.prepare(`
    INSERT INTO users (auth0_user_id, email, gender, height_cm, weight_kg, proportions_json) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (auth0_user_id) DO UPDATE SET
      email = excluded.email,
      gender = excluded.gender,
      height_cm = excluded.height_cm,
      weight_kg = excluded.weight_kg,
      proportions_json = excluded.proportions_json,
      updated_at = datetime('now')
  `);

  // The head file is large. So the first query leaves it out, and only the second one reads it.
  const selectAvatar = database.prepare('SELECT neck_skin_hex, updated_at FROM avatar_heads WHERE auth0_user_id = ?');
  const selectAvatarHeadGlb = database.prepare('SELECT head_glb FROM avatar_heads WHERE auth0_user_id = ?');
  const upsertAvatar = database.prepare(`
    INSERT INTO avatar_heads (auth0_user_id, head_glb, neck_skin_hex, updated_at)
    VALUES (?, ?, ?, datetime('now'))
    ON CONFLICT (auth0_user_id) DO UPDATE SET
      head_glb = excluded.head_glb,
      neck_skin_hex = excluded.neck_skin_hex,
      updated_at = datetime('now')
  `);

  const selectPreferences = database.prepare('SELECT mood FROM preferences WHERE auth0_user_id = ?');
  const upsertPreferences = database.prepare(`
    INSERT INTO preferences (auth0_user_id, mood) VALUES (?, ?)
    ON CONFLICT (auth0_user_id) DO UPDATE SET
      mood = excluded.mood,
      updated_at = datetime('now')
  `);

  // rowid is SQLite's own counter of rows. It orders two garments that were saved in the same second.
  const selectGarments = database.prepare(
    'SELECT garment_id, details_json FROM garments WHERE auth0_user_id = ? ORDER BY created_at DESC, rowid DESC',
  );
  const selectGarmentId = database.prepare('SELECT garment_id FROM garments WHERE auth0_user_id = ? AND garment_id = ?');
  const countGarments = database.prepare('SELECT count(*) AS total FROM garments WHERE auth0_user_id = ?');
  const upsertGarment = database.prepare(`
    INSERT INTO garments (auth0_user_id, garment_id, details_json, photo, photo_type) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (auth0_user_id, garment_id) DO UPDATE SET
      details_json = excluded.details_json,
      photo = excluded.photo,
      photo_type = excluded.photo_type
  `);
  const selectGarmentPhoto = database.prepare('SELECT photo, photo_type FROM garments WHERE auth0_user_id = ? AND garment_id = ?');
  const deleteGarment = database.prepare('DELETE FROM garments WHERE auth0_user_id = ? AND garment_id = ?');

  return {
    getProfile(userId) {
      const row = selectProfile.get(userId);
      if (!row) return null;
      // Only saveProfile writes these columns, and it only gets data that parseBodyProfile has checked.
      const profile: BodyProfile = { gender: row.gender as Gender, heightCm: Number(row.height_cm), weightKg: Number(row.weight_kg) };
      if (typeof row.proportions_json === 'string') {
        const proportions = parseBodyProportions(JSON.parse(row.proportions_json));
        if (proportions) profile.proportions = proportions;
      }
      return profile;
    },
    saveProfile(user, profile) {
      const proportions = profile.proportions ? JSON.stringify(profile.proportions) : null;
      saveProfile.run(user.userId, user.email, profile.gender, profile.heightCm, profile.weightKg, proportions);
    },

    getAvatar(userId) {
      const row = selectAvatar.get(userId);
      if (!row) return null;
      return { neckSkinHex: String(row.neck_skin_hex), updatedAt: String(row.updated_at) };
    },
    getAvatarHeadGlb(userId) {
      const row = selectAvatarHeadGlb.get(userId);
      return row ? (row.head_glb as Uint8Array) : null;
    },
    saveAvatar(userId, avatar) {
      upsertAvatar.run(userId, avatar.headGlb, avatar.neckSkinHex);
      return this.getAvatar(userId)!;
    },

    getPreferences(userId) {
      const row = selectPreferences.get(userId);
      // Only savePreferences writes this column, and it only gets data that parsePreferences has checked.
      return row ? { mood: row.mood as Mood } : null;
    },
    savePreferences(userId, preferences) {
      upsertPreferences.run(userId, preferences.mood);
    },

    listGarments(userId) {
      return selectGarments.all(userId).map(row => ({ id: String(row.garment_id), detailsJson: String(row.details_json) }));
    },
    hasGarment(userId, garmentId) {
      return selectGarmentId.get(userId, garmentId) !== undefined;
    },
    countGarments(userId) {
      return Number(countGarments.get(userId)!.total);
    },
    saveGarment(userId, garment, photo) {
      upsertGarment.run(userId, garment.id, garment.detailsJson, photo.bytes, photo.contentType);
    },
    getGarmentPhoto(userId, garmentId) {
      const row = selectGarmentPhoto.get(userId, garmentId);
      return row ? { bytes: row.photo as Uint8Array, contentType: String(row.photo_type) } : null;
    },
    deleteGarment(userId, garmentId) {
      deleteGarment.run(userId, garmentId);
    },

    close() {
      database.close();
    },
  };
}
