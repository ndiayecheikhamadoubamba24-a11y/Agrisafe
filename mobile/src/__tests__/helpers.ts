import { DatabaseSync } from 'node:sqlite';
import { Db } from '../db/db';

/** Vrai moteur SQLite en mémoire : les tests exécutent les mêmes requêtes que le téléphone. */
export function memoryDb(): Promise<Db> {
  const db = new DatabaseSync(':memory:');
  return Db.open({
    exec: async (sql) => { db.exec(sql); },
    run: async (sql, params) => { db.prepare(sql).run(...params); },
    all: async <T>(sql: string, params: (string | number | null)[]) => db.prepare(sql).all(...params) as T[],
  });
}
