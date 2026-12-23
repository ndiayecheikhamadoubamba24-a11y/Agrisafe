/** Accès SQL minimal : expo-sqlite sur le téléphone, node:sqlite dans les tests. */
export type Param = string | number | null;
export interface Driver {
  exec(sql: string): Promise<void>;
  run(sql: string, params: Param[]): Promise<void>;
  all<T>(sql: string, params: Param[]): Promise<T[]>;
}
export interface Sql {
  run(sql: string, ...params: Param[]): Promise<void>;
  all<T>(sql: string, ...params: Param[]): Promise<T[]>;
}

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS outbox (
    seq INTEGER PRIMARY KEY AUTOINCREMENT, client_uuid TEXT UNIQUE NOT NULL, entity TEXT NOT NULL, op TEXT NOT NULL,
    subject_uuid TEXT, payload TEXT NOT NULL, client_ts TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','rejected')), reason TEXT, sent_at TEXT);
  CREATE INDEX IF NOT EXISTS outbox_status ON outbox (status, seq);
  CREATE TABLE IF NOT EXISTS items (kind TEXT NOT NULL, id TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY (kind, id));
`;

/**
 * File d'attente devant SQLite. Une transaction garde la main jusqu'à la fin : sans cela, une déclaration
 * enregistrée pendant une synchronisation qui échoue serait annulée avec elle.
 */
export class Db implements Sql {
  private tail: Promise<unknown> = Promise.resolve();

  private constructor(private readonly driver: Driver) {}

  static async open(driver: Driver): Promise<Db> {
    await driver.exec(SCHEMA);
    return new Db(driver);
  }

  run(sql: string, ...params: Param[]) { return this.queue(() => this.driver.run(sql, params)); }

  all<T>(sql: string, ...params: Param[]) { return this.queue(() => this.driver.all<T>(sql, params)); }

  transaction<T>(work: (tx: Sql) => Promise<T>): Promise<T> {
    return this.queue(async () => {
      await this.driver.exec('BEGIN IMMEDIATE');
      try {
        const result = await work({
          run: (sql, ...params) => this.driver.run(sql, params),
          all: (sql, ...params) => this.driver.all(sql, params),
        });
        await this.driver.exec('COMMIT');
        return result;
      } catch (error) {
        await this.driver.exec('ROLLBACK');
        throw error;
      }
    });
  }

  private queue<T>(work: () => Promise<T>): Promise<T> {
    const next = this.tail.then(work, work);
    this.tail = next.catch(() => undefined);
    return next;
  }
}
