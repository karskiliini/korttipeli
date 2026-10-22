// Päästää workerin event loopin vapaaksi jokaisen testin jälkeen.
// Syy: vitestin worker->pääprosessi-RPC (onTaskUpdate) aikakatkaistaan 60 s:n kuluttua lähetyksestä.
// Raskaat satunnaispelitestit ovat synkronisia, eikä runner anna testien välillä makrotehtäväkierrosta,
// joten yhden tiedoston peräkkäiset synkroniset testit (esim. paskahousu.test.ts ~40-70 s) ylittivät rajan
// ja ajo päättyi "Unhandled Error: Timeout calling onTaskUpdate" -virheeseen (exit 1) vaikka kaikki testit läpäisivät.
// setTimeout(0) tyhjentää RPC-viestit. Yksittäinen synkroninen testi saa silti kestää enintään < 60 s.
import { afterEach } from 'vitest';

afterEach(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
