import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { deckLayers, isDeckPile } from '../src/game/deck.ts';
import { deckMove, fourChoice, sortHandRedTwos } from '../src/game/moves.ts';

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const rule = (sel: string): string => new RegExp(`(?:^|\\n)${sel.replace(/[.[\]]/g, '\\$&')} \\{([^}]*)\\}`).exec(css)?.[1] ?? '';

describe('sääntö-toast: pöydän ja käden ulkopuolella (390 px ja 1280 px)', () => {
  const toast = rule('.rule-popup');
  it('on kiinnitetty ruudun yläreunaan koko leveydelle yläpalkin korkuisena (ei vaadi leveyskohtaisia sääntöjä)', () => {
    expect(toast).toMatch(/position: fixed/);
    expect(toast).toMatch(/top: 0/);
    expect(toast).toMatch(/left: 0; right: 0/);
    expect(toast).toMatch(/height: var\(--topbar-h/);
    expect(toast).toMatch(/overflow: hidden/);
    // ei vanhaa keskelle ruutua nostavaa sijoitusta
    expect(toast).not.toMatch(/top: 22%|translateX\(-50%\)/);
  });
  it('häipyy animoidusti ja reduced-motion poistaa animaation', () => {
    expect(css).toMatch(/\.rule-popup\.leaving \{[^}]*animation: rule-out/);
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{[^}]*\.rule-popup, \.drawer[^}]*animation: none !important/);
  });
});

describe('ottopakka', () => {
  it('kerrokset: 1, 2, 3, 4–5, 6–10, 11+', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 10, 11, 52].map(deckLayers)).toEqual([0, 1, 2, 3, 4, 4, 5, 5, 6, 6]);
  });
  it('tunnistaa pakkapinot', () => {
    expect(isDeckPile('deck') && isDeckPile('stock') && !isDeckPile('pile')).toBe(true);
  });
  it('häviämis- ja hover-tyylit sekä reduced-motion', () => {
    expect(css).toMatch(/\.deck-stack\.leaving \{[^}]*animation: deck-vanish/);
    expect(css).toMatch(/\.deck-stack\.deck-try:hover/);
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{\s*\.deck-stack\.leaving \{ animation: none/);
  });
});

describe('siirtoapurit', () => {
  const mv = (type: string, extra: object = {}) => ({ move: { type, ...extra }, label: type });
  it('deckMove: tryDeck löytyy, kortilliset eivät, kaksi pakkasiirtoa ei', () => {
    expect(deckMove([mv('play', { cards: ['3H'] }), mv('tryDeck')])?.move.type).toBe('tryDeck');
    expect(deckMove([mv('play', { cards: ['3H'] })])).toBeNull();
    expect(deckMove([mv('tryDeck'), mv('playFromDeck')])).toBeNull();
  });
  it('fourChoice', () => {
    expect(fourChoice([mv('pickUp')])).toBeNull();
    expect(fourChoice([mv('burnFour'), mv('keepFour')])).toMatchObject({ burn: { move: { type: 'burnFour' } }, keep: { move: { type: 'keepFour' } } });
  });
  it('sortHandRedTwos', () => {
    const h = ['3C', 'KS', 'AH', '2D', '2S', '2H'];
    expect(sortHandRedTwos(h, true)).toEqual(['2D', '2H', '3C', 'KS', 'AH', '2S']);
    expect(sortHandRedTwos(h, false)).toEqual(h);
  });
});
