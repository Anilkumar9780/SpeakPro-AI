import * as SQLite from "expo-sqlite";
import { deduplicateMutations } from "@flexspeak/utilities";
import type { OfflineSyncMutation, VocabularyItem } from "@flexspeak/shared-types";
import type { FlexSpeakApiClient } from "@flexspeak/api-client";

let dbInstance: SQLite.SQLiteDatabase | null = null;

async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbInstance) {
    dbInstance = await SQLite.openDatabaseAsync("flexspeak_offline.db");
    await dbInstance.execAsync(`
      CREATE TABLE IF NOT EXISTS cached_vocabulary (
        id INTEGER PRIMARY KEY,
        payload TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sync_queue (
        client_id TEXT PRIMARY KEY,
        entity TEXT NOT NULL,
        payload TEXT NOT NULL,
        created_at TEXT NOT NULL,
        retries INTEGER DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS offline_lessons (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        content TEXT NOT NULL
      );
    `);
  }
  return dbInstance;
}

export async function cacheVocabulary(items: VocabularyItem[]): Promise<void> {
  const db = await getDb();
  for (const item of items) {
    await db.runAsync(
      "INSERT OR REPLACE INTO cached_vocabulary (id, payload) VALUES (?, ?)",
      item.id,
      JSON.stringify(item)
    );
  }
}

export async function getCachedVocabulary(): Promise<VocabularyItem[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ payload: string }>("SELECT payload FROM cached_vocabulary");
  return rows.map((r) => JSON.parse(r.payload) as VocabularyItem);
}

export async function enqueueOfflineMutation(mutation: OfflineSyncMutation): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    "INSERT OR IGNORE INTO sync_queue (client_id, entity, payload, created_at, retries) VALUES (?, ?, ?, ?, 0)",
    mutation.client_id,
    mutation.entity,
    JSON.stringify(mutation.payload),
    mutation.created_at
  );
}

export async function getPendingSyncCount(): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ cnt: number }>("SELECT COUNT(*) as cnt FROM sync_queue");
  return row?.cnt ?? 0;
}

export async function syncPendingMutations(client: FlexSpeakApiClient): Promise<{ synced: number; remaining: number }> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    client_id: string;
    entity: OfflineSyncMutation["entity"];
    payload: string;
    created_at: string;
  }>("SELECT client_id, entity, payload, created_at FROM sync_queue ORDER BY created_at ASC");

  const mutations = deduplicateMutations(
    rows.map((r) => ({
      client_id: r.client_id,
      entity: r.entity,
      payload: JSON.parse(r.payload) as Record<string, unknown>,
      created_at: r.created_at,
    }))
  );

  let synced = 0;
  for (const m of mutations) {
    try {
      if (m.entity === "chat_turn") {
        await client.chat(m.payload as { message: string });
      } else if (m.entity === "vocab_review") {
        await client.request(`/vocabulary/${m.payload.id}/review`, {
          method: "POST",
          body: JSON.stringify({ quality: m.payload.quality }),
        });
      }
      await db.runAsync("DELETE FROM sync_queue WHERE client_id = ?", m.client_id);
      synced += 1;
    } catch {
      await db.runAsync("UPDATE sync_queue SET retries = retries + 1 WHERE client_id = ?", m.client_id);
    }
  }

  const remaining = await getPendingSyncCount();
  return { synced, remaining };
}
