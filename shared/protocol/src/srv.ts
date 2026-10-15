// Palvelimen rakenteiset näyttöviestit: `Msg` (avain `srv.*` + parametrit, kuten moottorin Msg) ja niiden mallit fi/en.
// Palvelin lähettää suomenkielisen `message`-tekstin (varalle) ja rinnalla `msg`-kentän; asiakas kääntää sen valitulla kielellä.
// Mallit ovat protokollapaketissa, koska sekä palvelin (suomenkielinen teksti, push-tekstit) että asiakkaat (web, iOS-katalogin
// pariteettitesti) käyttävät samaa totuutta.

import { msg, renderMsgWith, interpolate } from '@korttipeli/engine';
import type { Msg, MsgLang, MsgParams } from '@korttipeli/engine';
import { SRV_EN } from './srv-msg-en.ts';
import { SRV_FI } from './srv-msg-fi.ts';

export { SRV_EN, SRV_FI };
export type { Msg, MsgLang };

/** Luo palvelimen viesti: `srv('table.notFound')` -> { key: 'srv.table.notFound' }. */
export function srv(name: string, params?: MsgParams): Msg {
  return msg(`srv.${name}`, params);
}

/** Viesti annetulla kielellä (puuttuva avain -> fi -> avain). */
export function renderSrv(m: Msg, lang: MsgLang = 'fi'): string {
  const dict = lang === 'en' ? SRV_EN : SRV_FI;
  return renderMsgWith(m, (key, params) => interpolate(dict[key] ?? SRV_FI[key] ?? key, params));
}

/** Kielikoodi push-ilmoituksille ja muille: tunnistaa vain fi/en. */
export function isMsgLang(v: unknown): v is MsgLang {
  return v === 'fi' || v === 'en';
}
