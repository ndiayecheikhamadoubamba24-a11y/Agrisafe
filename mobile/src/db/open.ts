import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { openDatabaseAsync } from 'expo-sqlite';
import { Db } from './db';

const KEY = 'agrisafe.dbkey';

/** Base chiffrée par SQLCipher ; la clé reste dans le magasin sécurisé du téléphone. */
export async function openDb(): Promise<Db> {
  let key = await SecureStore.getItemAsync(KEY);
  if (!key) {
    key = Array.from(Crypto.getRandomBytes(32), (b) => b.toString(16).padStart(2, '0')).join('');
    await SecureStore.setItemAsync(KEY, key);
  }
  const db = await openDatabaseAsync('agrisafe.db');
  // PRAGMA key doit être la toute première instruction. La clé est hexadécimale : pas d'injection possible.
  await db.execAsync(`PRAGMA key = "x'${key}'"; PRAGMA journal_mode = WAL;`);
  const cipher = await db.getFirstAsync<{ cipher_version: string }>('PRAGMA cipher_version');
  if (!cipher?.cipher_version) throw new Error('Base non chiffrée : SQLCipher absent de cette version.');
  return Db.open({
    exec: (sql) => db.execAsync(sql),
    run: async (sql, params) => { await db.runAsync(sql, params); },
    all: (sql, params) => db.getAllAsync(sql, params),
  });
}
