import { openDatabaseAsync } from 'expo-sqlite';
import { Db } from './db';

/** Navigateur : pour les essais seulement, la base n'y est PAS chiffrée. */
export async function openDb(): Promise<Db> {
  const db = await openDatabaseAsync('agrisafe.db');
  return Db.open({
    exec: (sql) => db.execAsync(sql),
    run: async (sql, params) => { await db.runAsync(sql, params); },
    all: (sql, params) => db.getAllAsync(sql, params),
  });
}
