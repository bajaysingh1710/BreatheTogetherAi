declare module "node:sqlite" {
  export interface StatementSync {
    run(...params: Array<string | number | null | bigint | Uint8Array>): {
      changes: number | bigint;
      lastInsertRowid: number | bigint;
    };
    get(...params: Array<string | number | null | bigint | Uint8Array>): unknown;
    all(...params: Array<string | number | null | bigint | Uint8Array>): unknown[];
  }

  export class DatabaseSync {
    constructor(location: string);
    exec(sql: string): void;
    prepare(sql: string): StatementSync;
    close(): void;
  }
}
