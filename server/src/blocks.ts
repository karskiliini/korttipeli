// Käyttäjien estot muistivälimuistilla: chat-viestin jakelu kysyy estoja jokaiselta vastaanottajalta, joten
// kantaan ei mennä joka viestillä. Kirjoitukset menevät läpi kantaan (yksi palvelinprosessi).

import type { Store } from './store.ts';

export class BlockList {
  private cache = new Map<string, Set<string>>();
  private store: Store;
  private now: () => number;

  constructor(store: Store, now: () => number) {
    this.store = store;
    this.now = now;
  }

  private async load(userId: string): Promise<Set<string>> {
    let set = this.cache.get(userId);
    if (!set) {
      set = new Set(await this.store.getBlockedIds(userId));
      // Kirjoitus voi olla ehtinyt välimuistiin latauksen aikana: yhdistä.
      const existing = this.cache.get(userId);
      if (existing) for (const id of existing) set.add(id);
      this.cache.set(userId, set);
    }
    return set;
  }

  /** Onko `blockerId` estänyt käyttäjän `blockedId`. */
  async isBlocked(blockerId: string, blockedId: string): Promise<boolean> {
    return (await this.load(blockerId)).has(blockedId);
  }

  /** Käyttäjän estämät, vanhin ensin. */
  async list(userId: string): Promise<string[]> {
    return this.store.getBlockedIds(userId);
  }

  async count(userId: string): Promise<number> {
    return (await this.load(userId)).size;
  }

  async add(blockerId: string, blockedId: string): Promise<void> {
    await this.store.addBlock(blockerId, blockedId, new Date(this.now()).toISOString());
    (await this.load(blockerId)).add(blockedId);
  }

  async remove(blockerId: string, blockedId: string): Promise<void> {
    await this.store.removeBlock(blockerId, blockedId);
    (await this.load(blockerId)).delete(blockedId);
  }

  /** Tilin poiston jälkeen: unohda käyttäjän estot välimuistista (kannasta ne on jo poistettu). */
  forget(userId: string): void {
    this.cache.delete(userId);
    for (const set of this.cache.values()) set.delete(userId);
  }
}
