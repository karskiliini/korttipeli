// Vaiheen ajaja (docs/animaatiojono.md 3.3, 3.7, 3.11): jono asuu reducerissa, tämä koukku vain päättää, milloin käynnissä
// oleva vaihe on valmis (lennot, kaatosarja ja pidätykset ohi + vaiheen loppuväli) ja kutsuu `planBurn`-aikajanan
// (timeline.ts, useFlights) valmistuttua `finishStep`iä. Lisäksi pikakelaus taustalta paluussa ja DEV-tarkistus.

import { useEffect } from 'react';
import { ANIM } from '@korttipeli/protocol';
import type { ClientView } from '@korttipeli/engine';
import type { AppController } from '../state/controller.ts';
import type { QueueState } from './stepQueue.ts';
import { devCheck, checkShownFrame, checkOrphanHidden, checkPileBounds } from './devCheck.ts';

export function useStepPlayer(args: { app: AppController; tableId: string; queue: QueueState | undefined; busy: boolean }): void {
  const { app, tableId, queue, busy } = args;
  const cur = queue?.current ?? null;
  const seq = cur?.seq;
  const epoch = queue?.epoch ?? 0;
  const catchUp = queue?.catchUp ?? false;

  // Vaihe valmis, kun mikään animaatio ei ole käynnissä: loppuväli ja seuraava vaihe.
  useEffect(() => {
    if (seq === undefined || busy) return;
    const gap = catchUp ? Math.round(ANIM.stepGapMs * ANIM.catchUpFactor) : ANIM.stepGapMs;
    const id = setTimeout(() => app.finishStep(tableId, seq, epoch), gap);
    return () => clearTimeout(id);
  }, [app, tableId, seq, epoch, busy, catchUp]);

  // Varmistus: jumiutunut animaatio (esim. taustasivu) ei lukitse jonoa ikuisesti.
  useEffect(() => {
    if (seq === undefined) return;
    const id = setTimeout(() => app.finishStep(tableId, seq, epoch), ANIM.maxStepMs + 1500);
    return () => clearTimeout(id);
  }, [app, tableId, seq, epoch]);

  // Taustalta paluu: jos jonossa on yli yksi vaihe, kurotaan kiinni pikakelauksella (3.7).
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisible = (): void => {
      if (document.visibilityState !== 'visible') return;
      if ((app.getState().sessions[tableId]?.queue.inbox.length ?? 0) > 1) app.fastForward(tableId);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [app, tableId]);
}

/** DEV-tarkistus levossa (3.11): näytetty kehys vastaa vaihetta, ja käsi lähetetään palvelimen vertailtavaksi. */
export function useDevCheck(args: { app: AppController; tableId: string; root: { current: HTMLElement | null }; view: ClientView | null; mySeat: number | null; seq: number; idle: boolean; busy: boolean }): void {
  const { app, tableId, root, view, mySeat, seq, idle, busy } = args;
  useEffect(() => {
    if (!devCheck.enabled() || !idle || busy || !view || !root.current) return;
    const hand = checkShownFrame(root.current, view, mySeat, tableId);
    if (hand && mySeat !== null) app.devCheck(tableId, seq, hand);
  }, [app, tableId, root, view, mySeat, seq, idle, busy]);
}

/** DEV-tarkistus jokaisen renderöinnin jälkeen (3.11 kohta 4): orpopiilotus ja pinon korttien rajat. Ei riippuvuuksia: ajetaan joka commitilla. */
export function useDevFrameCheck(args: { tableId: string; root: { current: HTMLElement | null } }): void {
  const { tableId, root } = args;
  useEffect(() => {
    if (!devCheck.enabled() || !root.current) return;
    checkOrphanHidden(root.current, tableId);
    if (typeof window !== 'undefined') checkPileBounds(root.current, { w: window.innerWidth, h: window.innerHeight }, tableId);
  });
}
