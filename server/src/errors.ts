import { renderSrv, srv, type ErrorCode, type Msg } from '@korttipeli/protocol';
import { renderMsg, type MsgParams } from '@korttipeli/engine';

/** Virhe, joka välitetään asiakkaalle `error`-viestinä. */
export class ServerError extends Error {
  override name = 'ServerError';
  code: ErrorCode;
  /** Rakenteinen viesti (asiakas kääntää); `message` on sen suomenkielinen teksti (varalle). */
  msg?: Msg;
  constructor(code: ErrorCode, message: Msg | string) {
    super(typeof message === 'string' ? message : message.key.startsWith('eng.') ? renderMsg(message, 'fi') : renderSrv(message, 'fi'));
    this.code = code;
    if (typeof message !== 'string') this.msg = message;
  }
}

/** `{ message, msg }` -kenttäpari protokollaviestiin: suomenkielinen varateksti + rakenteinen viesti. */
export function srvFields(name: string, params?: MsgParams): { message: string; msg: Msg } {
  const m = srv(name, params);
  return { message: renderSrv(m, 'fi'), msg: m };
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
