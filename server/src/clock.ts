// Injektoitava kello + ajastin (vuoroaikarajat). Tuotannossa järjestelmäkello, testeissä ManualClock.

export type TimerHandle = unknown;

export interface Clock {
  now(): number;
  setTimeout(fn: () => void, ms: number): TimerHandle;
  clearTimeout(handle: TimerHandle): void;
}

export const systemClock: Clock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => {
    const t = setTimeout(fn, ms);
    t.unref?.();
    return t;
  },
  clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
};

/** Täydentää osittaisen kellon (esim. vanha `{ now }`) järjestelmän ajastimilla. */
export function resolveClock(c?: { now(): number } & Partial<Clock>): Clock {
  if (!c) return systemClock;
  return {
    now: () => c.now(),
    setTimeout: c.setTimeout ? (fn, ms) => c.setTimeout!(fn, ms) : systemClock.setTimeout,
    clearTimeout: c.clearTimeout ? (h) => c.clearTimeout!(h) : systemClock.clearTimeout,
  };
}

/** Deterministinen kello testeihin: aika etenee vain `advance`-kutsulla ja ajastimet laukeavat järjestyksessä. */
export class ManualClock implements Clock {
  private t: number;
  private seq = 0;
  private timers = new Map<number, { at: number; fn: () => void }>();

  constructor(start = Date.parse('2026-01-01T12:00:00Z')) {
    this.t = start;
  }
  now(): number {
    return this.t;
  }
  setTimeout(fn: () => void, ms: number): TimerHandle {
    const id = ++this.seq;
    this.timers.set(id, { at: this.t + Math.max(0, ms), fn });
    return id;
  }
  clearTimeout(h: TimerHandle): void {
    this.timers.delete(h as number);
  }
  get pending(): number {
    return this.timers.size;
  }
  /** Aikaisimman odottavan ajastimen laukeamishetki (ms) tai null; testien tarkka ajanajo. */
  nextDue(): number | null {
    let at = Infinity;
    for (const tm of this.timers.values()) at = Math.min(at, tm.at);
    return at === Infinity ? null : at;
  }
  /** Siirtää aikaa ja laukaisee erääntyneet ajastimet aikajärjestyksessä (synkronisesti). */
  advance(ms: number): void {
    const target = this.t + ms;
    for (;;) {
      let nextId = -1;
      let nextAt = Infinity;
      for (const [id, tm] of this.timers) {
        if (tm.at <= target && (tm.at < nextAt || (tm.at === nextAt && id < nextId))) {
          nextId = id;
          nextAt = tm.at;
        }
      }
      if (nextId < 0) break;
      const tm = this.timers.get(nextId)!;
      this.timers.delete(nextId);
      this.t = Math.max(this.t, tm.at);
      tm.fn();
    }
    this.t = target;
  }
}
