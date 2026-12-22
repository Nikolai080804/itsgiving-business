import { describe, expect, test } from 'vitest';
import { matchCharacter } from '../../../src/voice/names.ts';
import { CHARACTERS, character } from './fixture.ts';

/** Asked plainly: "what would X say?" */
const inRequest = (said: string) => matchCharacter(said, CHARACTERS, true)?.character.id ?? null;
/** Any other request: "what did X say about the contract" */
const inPassing = (said: string) => matchCharacter(said, CHARACTERS, false)?.character.id ?? null;

describe('exact names', () => {
  test('match anywhere in the words, with a full score', () => {
    expect(matchCharacter('yesterday Christian Lindner said no', CHARACTERS, false)).toMatchObject({ character: { id: 'lindner' }, score: 1 });
    expect(inPassing("Merkel's successor")).toBe('merkel');
  });

  test('need whole words', () => {
    expect(inPassing('merkelesque scholzen')).toBeNull();
  });

  test('risky aliases count only when somebody plainly asks', () => {
    expect(inPassing('new jobs in Berlin')).toBeNull();
    expect(inRequest('jobs')).toBe('jobs');
    expect(inRequest('canes')).toBe('keynes');
  });

  test('a name that is an everyday first name is as risky as an alias', () => {
    const blake = [character('blake', 'Blake', [], ['blake'])];
    expect(matchCharacter('blake', blake, false)).toBeNull();
    expect(matchCharacter('blake', blake, true)?.character.id).toBe('blake');
  });

  test('umlauts in every spelling', () => {
    for (const s of ['Cem Özdemir', 'Cem Ozdemir', 'cem oezdemir']) expect(inPassing(s)).toBe('oezdemir');
  });

  test('characters switched off are not found', () => {
    expect(matchCharacter('christian lindner', [{ ...CHARACTERS[0]!, enabled: false }], true)).toBeNull();
  });
});

describe('what a recogniser makes of the names', () => {
  test.each([
    ['lindner', ['christian lintner', 'christian lindener', 'christian linda', 'christian lender', 'kristian lindner', 'christian lynn dinner', 'christian linder', 'kristen lindner', 'christian lindna', 'lintner', 'lindener']],
    ['merkel', ['angela merkle', 'angela miracle', 'angela markel', 'angler merkel', 'angela murkel', 'angela merkels']],
    ['draghi', ['mario dragi', 'mario draggy', 'mario drag he', 'mario dragging', 'maria draghi', 'mario drago', 'dragi']],
    ['lagarde', ['christine la garde', 'christine la guard', 'christine lagard', 'christina lagarde', 'christian lagarde', 'la garde', 'lagard']],
    ['scholz', ['olaf schultz', 'olaf shorts', 'olaf sholtz', 'olav scholz', 'olaf shoals', 'olaf schulz', 'sholtz']],
    ['habeck', ['robert habek', 'robert hubback', 'robert ha back', 'robert hayback', 'robert harbeck', 'habek']],
    ['merz', ['friedrich merch', 'friedrich march', 'frederick merz', 'friedrich mertz', 'freidrich merz', 'mertz']],
    ['trapattoni', ['giovanni trapatoni', 'giovanni trap a tony', 'jovani trapattoni', 'giovanni trap tony', 'trappatoni', 'trap a tony']],
    ['beckenbauer', ['france beckenbauer', 'franz becken bauer', 'franz beckenbower', 'france bacon bower', 'beckenbower', 'becken bauer']],
    ['schmidt', ['helmet schmidt', 'helmut schmitt', 'helmut smith', 'helmet smith', 'helmut schmid', 'schmitt']],
    ['lagerfeld', ['karl lagerfelt', 'carl lagerfeld', 'karl lager felt', 'carl lager field', 'lager feld', 'lagerfelt']],
    ['buffett', ['warren buffet', 'warren buffed', 'warren buffay', 'warren buffets', 'buffet']],
    ['jobs', ['steve job', "steve job's", 'steve chops', 'stephen jobs']],
    ['keynes', ['john maynard canes', 'john maynard keens', 'john maynard kanes', 'john mainard keynes', 'john menard keynes', 'john may nard keynes']],
    ['schumpeter', ['joseph shum peter', 'josef schumpeter', 'joseph schumpeta', 'joseph shoe peter', 'joseph shampeter', 'shumpeter']],
  ] as const)('%s', (id, heard) => {
    expect(heard.map((h) => [h, inRequest(h)])).toEqual(heard.map((h) => [h, id]));
  });
});

describe('words that only sound a bit like a name', () => {
  test.each([
    'linda', 'lender', 'london', 'linden', 'dinner', 'leader', 'marcel', 'merkle', 'miracle', 'shorts', 'schultz', 'schulz', 'shoals', 'dragging', 'dragon',
    'merch', 'march', 'mars', 'mercy', 'computer', 'trampoline', 'saint peter', 'peter', 'smith', 'lager', 'buffer', 'buffalo', 'job', 'garden', 'regard',
    'the team', 'my boss', 'you', 'our lender in london', 'the marketing department', 'he', 'our customers', 'the back office',
  ])('%s is nobody', (said) => {
    expect(inRequest(said)).toBeNull();
  });

  test.each([
    'angela davis', 'christian wulff', 'helmut kohl', 'martin schulz', 'mario monti', 'mario super', 'robert kennedy', 'robert bosch', 'robert de niro',
    'karl marx', 'friedrich engels', 'friedrich nietzsche', 'friedrich hayek', 'warren beatty', 'steve ballmer', 'steve wozniak', 'steve jones', 'angela miller', 'angela rayner', 'christian drosten', 'john kennedy', 'joseph stalin',
    'franz kafka', 'christian', 'angela', 'steve', 'friedrich', 'christine',
  ])('%s is somebody else', (said) => {
    expect(inRequest(said)).toBeNull();
  });
});

describe('ties', () => {
  test('two characters named equally well: nobody', () => {
    expect(inRequest('christian lindner and angela merkel')).toBeNull();
    const twins = [character('a', 'Anna Schmitz', ['schmitz']), character('b', 'Bernd Schmitz', ['schmitz'])];
    expect(matchCharacter('schmitz', twins, true)).toBeNull();
  });

  test('the full name decides between two characters with the same surname', () => {
    const twins = [character('a', 'Anna Schmitz', ['schmitz']), character('b', 'Bernd Schmitz', ['schmitz'])];
    expect(matchCharacter('bernd schmitz', twins, true)?.character.id).toBe('b');
  });

  test('an exact name beats one that only sounds similar', () => {
    const pair = [character('lindner', 'Christian Lindner', ['lindner']), character('lintner', 'Karl Lintner', ['lintner'])];
    expect(matchCharacter('lintner', pair, true)?.character.id).toBe('lintner');
  });
});

test('no characters, no words', () => {
  expect(matchCharacter('merkel', [], true)).toBeNull();
  expect(matchCharacter('', CHARACTERS, true)).toBeNull();
});
