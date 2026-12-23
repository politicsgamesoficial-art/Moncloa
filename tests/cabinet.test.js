import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createGame, debtProjection, decide, getCabinetDemand, getDecision, loadGame, nameGovernment,
  nextTerm, reshuffleMinister, resolveInvestiture, setInvestitureVote,
} from '../src/engine.js';

const identity = { partyName: 'Faro del Horizonte', presidentName: 'Iria del Bronce', partyInitials: 'FH', partyLogo: 'sun' };
const portfolios = ['economy', 'interior', 'defense', 'health', 'education', 'ecology'];
const reload = game => loadGame(JSON.stringify(game));
function advance(game, until = game.elapsed + 1) {
  while (game.elapsed < until) game = decide(game, getDecision(game).options[0].id);
  return game;
}

for (const [portfolio, metric, delta, sector] of [
  ['economy', 'debt', -.5, 'industry'], ['interior', 'trust', .5, 'transport'], ['defense', 'trust', .4, 'defense'],
  ['health', 'services', .6, null], ['education', 'services', .4, 'technology'], ['ecology', 'climate', .6, 'energy'],
]) {
  test(`${portfolio}: un perfil técnico aporta gestión cada trimestre a coste de cohesión`, () => {
    const normal = advance(createGame(11));
    const withMinister = advance(createGame(11, 'easy', { [portfolio]: 'technical' }));
    const cabinet = withMinister.history[0].breakdown.cabinet;
    assert.equal(cabinet[metric], delta);
    assert.equal(cabinet.cohesion, -.3);
    assert.ok(!normal.history[0].breakdown.cabinet);
    if (sector) assert.ok(withMinister.sectors[sector] > normal.sectors[sector]);
    assert.deepEqual(reload(withMinister), JSON.parse(JSON.stringify(withMinister)));
  });
}

test('la selección de inicio afecta al pronóstico de deuda y no se pierde al recuperar el guardado', () => {
  const game = nameGovernment(null, identity, { economy: 'technical', health: 'media' });
  assert.equal(reload(game).cabinet.ministers.health.profile, 'media');
  assert.equal(advance(game).history[0].breakdown.cabinet.approval, .4);
  assert.ok(debtProjection(game).points[1].debt < debtProjection(createGame(11)).points[1].debt);
});

test('con mayoría propia se pueden nombrar los seis titulares a la vez al abrir y renovar mandato', () => {
  const opening = Object.fromEntries(portfolios.map(portfolio => [portfolio, 'technical']));
  const renewal = Object.fromEntries(portfolios.map(portfolio => [portfolio, 'media']));
  let game = reload(createGame(11, 'easy', opening));
  assert.deepEqual(Object.values(game.cabinet.ministers).map(({ profile }) => profile), Object.values(opening));

  while (game.status === 'playing') {
    game = advance({ ...game, stats: { ...game.stats, trust: 95, approval: 95, cohesion: 95 } });
  }
  assert.ok(game.election.seats >= 176);
  const next = reload(nextTerm(game, renewal));
  assert.deepEqual(Object.values(next.cabinet.ministers).map(({ profile }) => profile), Object.values(renewal));
  assert.equal(next.stats.cohesion, game.stats.cohesion);
});

test('cada remodelación cobra cohesión una sola vez y conserva el resto del gabinete', () => {
  const game = createGame(11);
  const reshuffled = reshuffleMinister(game, 'interior', 'technical');
  assert.equal(reshuffled.stats.cohesion, game.stats.cohesion - 3);
  assert.equal(reshuffled.timeline[0].stats.cohesion, reshuffled.stats.cohesion);
  assert.equal(reshuffled.elapsed, game.elapsed);
  assert.equal(reshuffled.cabinet.ministers.health, game.cabinet.ministers.health);
  assert.throws(() => reshuffleMinister(reload(reshuffled), 'health', 'media'), /trimestre/);
  const next = advance(reshuffled);
  assert.match(next.history[0].events.join('\n'), /Cesas.*Interior/);
  assert.equal(reshuffleMinister(next, 'health', 'media').cabinet.ministers.health.profile, 'media');
});

test('un mediático puede quedar salpicado, pierde aprobación mientras siga y cesarlo corta el desgaste', () => {
  let leaked, before;
  for (let seed = 1; seed <= 96 && !leaked; seed++) {
    before = advance(createGame(seed, 'easy', { health: 'media' }), 3);
    const after = advance(before);
    if (after.cabinet.ministers.health.scandal) leaked = reload(after);
  }
  assert.ok(leaked);
  const opposition = advance(reload({ ...before, mode: 'hard', inOpposition: true }));
  assert.equal(opposition.cabinet.ministers.health.scandal, null);
  assert.equal(opposition.history.at(-1).breakdown.cabinet, undefined);
  assert.ok(!opposition.history.at(-1).events.some(event => event.startsWith('Filtración:')));
  assert.match(leaked.history[3].events.join('\n'), /Filtración: «.*Sanidad/);
  assert.equal(advance(leaked).history[4].breakdown.cabinet.approval, -1.1);
  assert.equal(advance(leaked, 6).history[5].breakdown.cabinet.approval, -1.1);
  const dismissed = reshuffleMinister(leaked, 'health', 'loyal');
  assert.equal(dismissed.stats.cohesion, leaked.stats.cohesion - 3);
  assert.equal(reload(dismissed).cabinet.ministers.health.scandal, null);
  assert.equal(advance(dismissed).history[4].breakdown.cabinet, undefined);
});

test('una filtración del pack afecta al titular que vivió el caso, no al sustituto', () => {
  let covered;
  for (let seed = 1; seed <= 96 && !covered; seed++) {
    let game = createGame(seed);
    while (game.turn < 15) {
      const card = getDecision(game);
      if (card.id === 'scandal-sanidad') {
        const candidate = decide(game, card.options[2].id);
        if (candidate.history.at(-1).scandalLeakDue <= 15) { covered = candidate; break; }
      }
      game = advance(game);
    }
  }
  assert.ok(covered);
  const due = covered.history.at(-1).scandalLeakDue;
  const retained = advance(reload(covered), due);
  assert.equal(retained.cabinet.ministers.health.scandal, 'Contratos a dedo en sanidad');
  assert.equal(advance(retained).history.at(-1).breakdown.cabinet.approval, -1.5);
  const replacement = advance(reshuffleMinister(covered, 'health', 'technical'), due);
  assert.equal(replacement.cabinet.ministers.health.scandal, null);
  assert.match(replacement.history.at(-1).events.join('\n'), /Filtración: «Contratos a dedo en sanidad»/);
});

test('en Medio el socio obtiene control real de su cartera hasta que se forma otro gobierno', () => {
  const start = createGame(9, 'medium', { defense: 'technical', health: 'technical' });
  const votes = setInvestitureVote(start, 'vox', 'yes');
  assert.deepEqual(getCabinetDemand(votes), { defense: 'vox' });
  let government = reload(resolveInvestiture(votes));
  assert.deepEqual(government.cabinet.coalition, { defense: 'vox' });
  assert.equal(government.cabinet.ministers.defense.profile, 'loyal');
  assert.equal(government.cabinet.ministers.health.profile, 'technical');
  assert.throws(() => reshuffleMinister(government, 'defense', 'media'), /socio/);
  while (government.status === 'playing') {
    government = advance({ ...government, stats: { ...government.stats, trust: 90, cohesion: 90, approval: 90 },
      groups: Object.fromEntries(Object.entries(government.groups).map(([id, group]) => [id, { ...group, approval: 90 }])) });
  }
  assert.equal(government.status, 'won');
  const renewed = reload(nextTerm(government, { defense: 'technical' }));
  assert.equal(renewed.cabinet.coalition, null);
  assert.equal(renewed.cabinet.ministers.defense.profile, 'technical');
  assert.equal(renewed.cabinet.ministers.health.profile, 'technical');
});

test('dos socios imprescindibles se reparten sus carteras y el jugador solo elige en las propias', () => {
  let pact = createGame(9, 'medium');
  for (const id of ['erc', 'frente']) pact = setInvestitureVote(pact, id, 'yes');
  const government = reload(resolveInvestiture(pact, { education: 'media', ecology: 'technical', health: 'technical' }));
  assert.deepEqual(government.cabinet.coalition, { education: 'erc', ecology: 'frente' });
  assert.equal(government.cabinet.ministers.education.profile, 'loyal');
  assert.equal(government.cabinet.ministers.ecology.profile, 'loyal');
  assert.equal(government.cabinet.ministers.health.profile, 'technical');
  assert.throws(() => reshuffleMinister(government, 'ecology', 'media'), /socio/);
  assert.throws(() => reshuffleMinister(government, 'education', 'media'), /socio/);
});

test('la fuerza parlamentaria reparte carteras enteras sin duplicarlas ni premiar abstenciones', () => {
  const state = { ...createGame(9), ownSeats: 150, election: { votes: { pp: 'yes', junts: 'yes', psoe: 'abstain' } } };
  const chamber = [
    { id: 'player', seats: 150 }, { id: 'pp', seats: 110 },
    { id: 'junts', seats: 25 }, { id: 'psoe', seats: 65 },
  ];
  const coalition = getCabinetDemand(state, chamber);
  assert.equal(coalition.economy, 'pp');
  assert.equal(Object.values(coalition).filter(id => id === 'pp').length, 2);
  assert.equal(Object.values(coalition).filter(id => id === 'junts').length, 1);
  assert.ok(!Object.values(coalition).includes('psoe'));
  assert.equal(getCabinetDemand({ ...state, ownSeats: 176 }, chamber), null);
  assert.equal(getCabinetDemand({ ...state, election: { votes: { psoe: 'abstain' } } }, chamber), null);
});

test('un gabinete de coalición guardado con una sola cesión conserva al titular al migrar', () => {
  const pact = setInvestitureVote(createGame(9, 'medium'), 'vox', 'yes');
  const government = resolveInvestiture(pact);
  const old = { ...government, cabinet: { ...government.cabinet, coalition: { partyId: 'vox', portfolio: 'defense' } } };
  assert.deepEqual(reload(old).cabinet, government.cabinet);
  const invalid = { ...government, cabinet: { ...government.cabinet, coalition: { defense: 'player' } } };
  assert.equal(reload(invalid), null);
});

test('un guardado de mayoría propia inicial no admite socios que bloqueen carteras', () => {
  const game = createGame(9, 'easy');
  game.cabinet.coalition = { economy: 'pp' };
  assert.equal(reload(game), null);
});

test('los guardados antiguos ganan un gabinete completo sin cambiar indicadores y se rechazan perfiles imposibles', () => {
  const raw = readFileSync(new URL('./fixtures/v1-game.json', import.meta.url), 'utf8');
  const migrated = loadGame(raw);
  assert.deepEqual(migrated.stats, JSON.parse(raw).stats);
  assert.deepEqual(Object.keys(migrated.cabinet.ministers), portfolios);
  assert.ok(Object.values(migrated.cabinet.ministers).every(minister => minister.profile === 'loyal'));
  const game = createGame(11);
  const invalid = structuredClone(game);
  invalid.cabinet.ministers.ecology.profile = 'fantasma';
  assert.equal(reload(invalid), null);
});
