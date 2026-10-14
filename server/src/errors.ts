import type { ErrorCode } from '@korttipeli/protocol';

/** Virhe, joka välitetään asiakkaalle `error`-viestinä. */
export class ServerError extends Error {
  override name = 'ServerError';
  code: ErrorCode;
  constructor(code: ErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

/** Ajaa tehtävät yksi kerrallaan jonossa (pöytä- ja sessiokohtainen sarjallistus). */
export class Serial {
  private tail: Promise<unknown> = Promise.resolve();
  private count = 0;
  /** Jonossa olevien (myös käsiteltävänä olevan) tehtävien määrä. */
  get pending(): number {
    return this.count;
  }
  run<T>(fn: () => Promise<T> | T): Promise<T> {
    this.count++;
    const result = this.tail.then(fn, fn);
    this.tail = result.catch(() => undefined).then(() => {
      this.count--;
    });
    return result;
  }
}

export interface Logger {
  info(...args: unknown[]): void;
  warn(...args: unknown[]): void;
  error(...args: unknown[]): void;
}

export const consoleLogger: Logger = {
  info: (...a) => console.log(...a),
  warn: (...a) => console.warn(...a),
  error: (...a) => console.error(...a),
};

export const silentLogger: Logger = { info() {}, warn() {}, error() {} };
