// VAIN KEHITYS/DEMO: pöydän luontiasetus `devScenario` aloittaa pelin valmiiksi pelatusta alkuvaiheesta (esim. iOS-livetestien
// piilokorttivaihe). Käytössä vain, kun ympäristömuuttuja KP_DEV_SCENARIOS=1 (tai true) JA NODE_ENV != production.
//
// Skenaario EI ole erillistä pelilogiikkaa: se on deterministinen siirtosarja (siemen + siirrot), jonka jokainen siirto
// kulkee moottorin `apply`/`legalMoves`-validoinnin läpi ja tallennetaan event logiin. Siksi restore/replay toimii kuten
// tavallisessa pelissä. Siirtosarja haetaan simuloimalla pelaaja 0 (ihminen) ja muut paikat (botit: nostavat pinon aina kun voivat,
// jolloin niiden kädet kasvavat eivätkä ne voita) kunnes skenaarion maalitila on saavutettu.

import type { BaseMove, BaseState, GameModule } from '@korttipeli/engine';

export interface ScenarioMove {
  seat: number;
  move: BaseMove;
}

export interface ScenarioPlan {
  seed: string;
  moves: ScenarioMove[];
}

interface ScenarioDef {
  gameType: string;
  /** Lähtösiemen; jos maalia ei löydy, kokeillaan seuraavia (viimeinen heksamerkki kasvaa) deterministisesti. */
  baseSeed: string;
  /** Tarkistaa pelaajan ja asetusten sopivuuden; palauttaa virheviestin tai null. */
  check(config: Record<string, unknown>, numPlayers: number): string | null;
  /** Maalitila: pelaaja 0 on vuorossa ja hänen seuraava laillinen siirto on haluttu. */
  goal(state: BaseState<any>): boolean;
  /** Pelaajan 0 (ihmisen) siirtovalinta simulaatiossa. */
  human(moves: BaseMove[]): BaseMove;
  /** Muiden paikkojen (bottien) siirtovalinta simulaatiossa. */
  bot(moves: BaseMove[]): BaseMove;
}

const MAX_STEPS = 4000;
const SEED_TRIES = 16;

type PaskahousuLike = BaseState<any> & {
  current: number;
  swapping: boolean;
  hands: string[][];
  deck: string[];
  pile: string[];
  dead: boolean;
  fourPending?: boolean;
  tableUp: (string | null)[][];
  hidden: (string | null)[][];
};

const firstOfTypes = (moves: BaseMove[], types: string[]): BaseMove | undefined => {
  for (const t of types) {
    const m = moves.find((x) => x.type === t);
    if (m) return m;
  }
  return undefined;
};

const SCENARIOS: Record<string, ScenarioDef> = {
  'paskahousu-hidden': {
    gameType: 'paskahousu',
    baseSeed: '00000000000000000000000000000000000000000000000000000000d3adc0d0',
    check: (config, n) => (config.faceDownTableCards === true && n >= 2 ? null : 'Skenaario paskahousu-hidden vaatii faceDownTableCards-asetuksen ja vähintään 2 paikkaa'),
    goal: (state) => {
      const s = state as PaskahousuLike;
      return (
        s.phase === 'playing' && s.current === 0 && !s.swapping && !s.dead && s.fourPending !== true &&
        s.pile.length === 0 && s.deck.length === 0 && s.hands[0].length === 0 &&
        s.tableUp[0].every((c) => c === null) && s.hidden[0].filter((c) => c !== null).length === 3 &&
        // Botit eivät saa olla ehtineet voittaa: jokaisella toisella paikalla on kortteja kädessä.
        s.hands.every((h, i) => i === 0 || h.length > 0)
      );
    },
    human: (moves) => firstOfTypes(moves, ['ready', 'play', 'playTable', 'burnFour', 'tryDeck', 'pickUp']) ?? moves[0],
    bot: (moves) => firstOfTypes(moves, ['ready', 'keepFour', 'pickUp', 'play', 'playTable', 'playHidden', 'tryDeck']) ?? moves[0],
  },
};

export const DEV_SCENARIO_NAMES = Object.keys(SCENARIOS);

/** KP_DEV_SCENARIOS=1|true kehityksessä; NODE_ENV=production estää aina. */
export function devScenariosFromEnv(env: Record<string, string | undefined>): boolean {
  if (env.NODE_ENV === 'production') return false;
  return /^(1|true)$/i.test(env.KP_DEV_SCENARIOS?.trim() ?? '');
}

export function scenarioGameType(name: string): string | undefined {
  return SCENARIOS[name]?.gameType;
}

export function checkScenario(name: string, config: Record<string, unknown>, numPlayers: number): string | null {
  const def = SCENARIOS[name];
  if (!def) return `Tuntematon kehitysskenaario: ${name} (tunnetut: ${DEV_SCENARIO_NAMES.join(', ')})`;
  return def.check(config, numPlayers);
}

function bumpSeed(seed: string, i: number): string {
  return (BigInt(`0x${seed}`) + BigInt(i)).toString(16).padStart(64, '0');
}

/**
 * Rakentaa skenaarion siirtosarjan moottorin läpi. Heittää, jos maalia ei löydy.
 * Jokainen siirto valitaan moduulin legalMoves-listasta ja sovelletaan moduulin apply:lla.
 */
export function buildScenario(name: string, module: GameModule, config: object, numPlayers: number, dealer?: number): ScenarioPlan {
  const def = SCENARIOS[name];
  if (!def) throw new Error(`Tuntematon kehitysskenaario: ${name}`);
  for (let t = 0; t < SEED_TRIES; t++) {
    const seed = bumpSeed(def.baseSeed, t);
    let state: BaseState<any> = module.init(config, numPlayers, seed, dealer);
    const moves: ScenarioMove[] = [];
    for (let step = 0; step < MAX_STEPS; step++) {
      if (def.goal(state)) return { seed, moves };
      if (state.phase === 'finished') break;
      const seat = (state as PaskahousuLike).current;
      const legal = module.legalMoves(state, seat);
      if (legal.length === 0) break;
      const move = seat === 0 ? def.human(legal) : def.bot(legal);
      state = module.apply(state, seat, move).state;
      moves.push({ seat, move });
    }
  }
  throw new Error(`Kehitysskenaarion ${name} rakentaminen epäonnistui`);
}
