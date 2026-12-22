import test from 'node:test';
import assert from 'node:assert/strict';
import * as engine from '../src/engine.js';
import { debtChart, historicalChart } from '../src/charts.js';

const { authorizeCovertCampaign, callEarlyElection, canCallEarlyElection, createGame, debtProjection, decide,
  getChartData, getDecision, getParliament, getVictorySummary, loadGame, nextTerm, resolveInvestiture } = engine;
const step = game => decide(game, getDecision(game).options[0].id);
const opinion = (game, value) => ({
  ...game,
  stats: { ...game.stats, approval: value, trust: value, cohesion: value },
  groups: Object.fromEntries(Object.entries(game.groups).map(([id, group]) => [id, { ...group, approval: value }])),
});

function advance(game, until) {
  while (game.elapsed < until) game = step(game);
  return game;
}

function reload(game) {
  const raw = JSON.stringify(game);
  const loaded = loadGame(raw);
  assert.deepEqual(loaded, JSON.parse(raw));
  return loaded;
}

test('la convocatoria abre tras un año, no firma la medida ni cambia la fecha hasta el trimestre siguiente', () => {
  const start = createGame(12);
  assert.equal(typeof canCallEarlyElection, 'function');
  for (const game of [start, advance(start, 3), createGame(12, 'medium'), advance(start, 15)]) {
    assert.equal(canCallEarlyElection(game), false);
    assert.throws(() => callEarlyElection(game), /convocar|mandato/i);
  }
  const ready = advance(start, 4);
  assert.equal(canCallEarlyElection(reload(ready)), true);
  const called = reload(callEarlyElection(ready));
  assert.equal(called.elapsed, ready.elapsed);
  assert.equal(getDecision(called).id, getDecision(ready).id);
  assert.deepEqual(called.stats, ready.stats);
  assert.equal(debtProjection(called).currentEnd, 5);
  assert.equal(canCallEarlyElection(called), false);
  assert.throws(() => callEarlyElection(called), /convocad/i);
  const result = reload(step(called));
  assert.ok(result.election);
  assert.equal(result.elapsed, 5);
  assert.equal(result.history.length, 5);
  assert.equal(getParliament(result).reduce((sum, party) => sum + party.seats, 0), 350);
});

test('perder escaños resta aprobación, confianza y cohesión después del recuento y abre la investidura ordinaria', () => {
  const ready = opinion(advance(createGame(11), 4), 35);
  const ordinary = step(ready);
  const result = reload(step(callEarlyElection(ready)));
  assert.equal(result.status, 'investiture');
  assert.ok(result.election.seats < ready.ownSeats);
  const last = result.history.at(-1);
  assert.deepEqual(last.breakdown.election, { approval: -4, trust: -6, cohesion: -5 });
  assert.equal(result.stats.approval, Math.round((ordinary.stats.approval - 4) * 10) / 10);
  assert.match(last.events.join(' '), /adelanto.+pierde escaños/i);
  assert.deepEqual(result.timeline.at(-1).stats, result.stats);
  const lost = reload(resolveInvestiture(result));
  assert.equal(lost.status, 'lost');
  assert.equal(canCallEarlyElection(lost), false);
  assert.deepEqual(lost.stats, result.stats, 'el coste no se cobra dos veces por no salir investido');
});

test('ganar escaños no penaliza y la nueva legislatura arranca desde su fecha real', () => {
  const ready = opinion(advance(createGame(11, 'hard'), 5), 87);
  const elected = reload(step(callEarlyElection(ready)));
  assert.equal(elected.status, 'won');
  assert.ok(elected.ownSeats > ready.ownSeats);
  assert.equal(elected.history.at(-1).breakdown.election, undefined);
  const renewed = reload(nextTerm(elected));
  assert.equal(renewed.elapsed, 6);
  assert.equal(renewed.turn, 0);
  assert.equal(canCallEarlyElection(renewed), false);
  assert.equal(getChartData(renewed, 'approval').start, 6);
  assert.equal(debtProjection(renewed).currentEnd, 22);
  assert.match(debtChart(renewed), /Cierre L2/);
  const ongoing = reload(step(renewed));
  assert.equal(getChartData(ongoing, 'approval', 2).start, 0);
  assert.match(historicalChart(ongoing, 'approval', 'all'), /L2<\/text>/);
  assert.deepEqual(ongoing.projects.slice(0, elected.projects.length).map(project => [project.id, project.due]),
    elected.projects.map(project => [project.id, project.due]));
});

test('se paga un segundo adelanto fallido aunque el gobierno conserve la mayoría', () => {
  const first = nextTerm(step(callEarlyElection(opinion(advance(createGame(11), 4), 90))));
  const upcoming = opinion(advance(first, 9), 70);
  const elected = reload(step(callEarlyElection(upcoming)));
  assert.equal(elected.status, 'won');
  assert.ok(elected.ownSeats < first.ownSeats);
  assert.deepEqual(elected.history.at(-1).breakdown.election, { approval: -4, trust: -6, cohesion: -5 });
  const third = reload(nextTerm(elected));
  assert.equal(third.stats.trust, elected.stats.trust);
  assert.equal(getChartData(third, 'trust').start, 10);
  assert.equal(getChartData(third, 'trust', 2).start, 5);
});

test('la campaña encubierta puede destaparse antes del recuento adelantado', () => {
  for (let seed = 1; seed <= 64; seed++) {
    const ready = opinion(advance(createGame(seed), 4), 85);
    const covert = authorizeCovertCampaign(ready);
    const called = reload(callEarlyElection(covert));
    const result = reload(step(called));
    const events = result.history.at(-1).events;
    const leak = events.findIndex(event => event.startsWith('Filtración: «La factura de la campaña sucia».'));
    if (leak < 0) continue;
    assert.match(events[leak], /plena campaña/);
    assert.ok(leak < events.findIndex(event => event.startsWith('Elecciones anticipadas:')));
    assert.equal(result.covertCampaign.exposed, true);
    return;
  }
  assert.fail('ningún adelanto dejó a la vista la operación antes de las urnas');
});

test('las filtraciones pendientes conservan su fecha aunque cambie la legislatura', () => {
  for (let seed = 1; seed <= 64; seed++) {
    const ready = opinion(advance(createGame(seed), 6), 90);
    const cover = getDecision(ready).options.find(option => option.risksLeak);
    if (!cover) continue;
    const covered = decide(ready, cover.id);
    const due = covered.history.at(-1).scandalLeakDue;
    if (!due) continue;
    const early = step(callEarlyElection(covered));
    const newTerm = reload(nextTerm(early));
    assert.equal(newTerm.history[6].scandalLeakDue, due);
    const exposed = reload(advance(newTerm, due));
    assert.ok(exposed.history.at(-1).events.some(event => event.startsWith('Filtración:')));
    return;
  }
  assert.fail('ninguna filtración pendiente cruzó las urnas');
});

test('la victoria llega tras 120 trimestres reales aunque coincida con el fin ordinario del nuevo calendario', () => {
  let game = nextTerm(step(callEarlyElection(opinion(advance(createGame(19), 7), 90))));
  while (game.elapsed < 119) {
    if (game.status === 'won') game = reload(nextTerm(game));
    game = step(opinion(game, 90));
  }
  assert.equal(canCallEarlyElection(game), false);
  assert.throws(() => callEarlyElection(game), /convocar/i);
  const victory = reload(step(game));
  assert.equal(victory.elapsed, 120);
  assert.equal(victory.status, 'victory');
  assert.equal(victory.election, null);
  assert.equal(canCallEarlyElection(victory), false);
  const summary = getVictorySummary(victory);
  assert.equal(summary.years, 30);
  assert.equal(summary.legislatures, victory.term);
  assert.equal(summary.completedLegislatures, 8);
});

test('los guardados rechazan una convocatoria sin sentido y los anteriores conservan su calendario', () => {
  const previous = advance(createGame(11), 4);
  assert.equal(debtProjection(reload(previous)).currentEnd, 16);
  const called = callEarlyElection(previous);
  for (const earlyElection of [true, { ...called.earlyElection, due: 6 }, { ...called.earlyElection, previousSeats: 2 }]) {
    assert.equal(loadGame(JSON.stringify({ ...called, earlyElection })), null);
  }
  const renewed = nextTerm(step(callEarlyElection(opinion(previous, 89))));
  assert.equal(loadGame(JSON.stringify({ ...renewed, termStarts: [0, 4] })), null);
});
