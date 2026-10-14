import { describe, expect, it } from 'vitest';
import { buildChatFilter, filterChat } from '../src/chatfilter.ts';

describe('chat-sanasuodatin', () => {
  it('korvaa listan sanat tähdillä kokonaisina sanoina, isot/pienet kirjaimet eivät merkitse', () => {
    expect(filterChat('Voi VITTU, tämä on shit')).toBe('Voi *****, tämä on ****');
    expect(filterChat('Fuck you!')).toBe('**** you!');
  });

  it('taivutusmuodot (loppu-*) menevät läpi', () => {
    expect(filterChat('vitun idiootti, vittuun')).toBe('***** idiootti, *******');
    expect(filterChat('fucking hell')).toBe('******* hell');
  });

  it('ei koske sanan osaa eikä viattomia sanoja', () => {
    expect(filterChat('Scunthorpe classic assassin hello')).toBe('Scunthorpe classic assassin hello');
    expect(filterChat('Paskahousu on hauska peli. Saatan tulla.')).toBe('Paskahousu on hauska peli. Saatan tulla.');
  });

  it('tunnistaa sanan välimerkkien ja ääkkösten vieressä', () => {
    expect(filterChat('(kusipää)')).toBe('(*******)');
    expect(filterChat('paskiaisen')).toBe('paskiaisen'); // jatkuu kirjaimella, ei loppu-* -merkintää listassa
  });

  it('buildChatFilter: kommentit ja tyhjät rivit ohitetaan, tyhjä lista ei muuta tekstiä', () => {
    const f = buildChatFilter('# kommentti\n\nKirosana\nalku*\n');
    expect(f('Tämä kirosana ja alkuun, mutta ei kirosanat')).toBe('Tämä ******** ja ******, mutta ei kirosanat');
    expect(buildChatFilter('# vain kommentti')('moi')).toBe('moi');
  });
});
