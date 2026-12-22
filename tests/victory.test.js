import test from 'node:test';
import assert from 'node:assert/strict';
import { authorizeCovertCampaign, covertCampaignOffer, createGame, decide, getDecision, getVictorySummary, loadGame, nextTerm, passReform, resolveInvestiture, setInvestitureVote } from '../src/engine.js';

function advanceTo(game, turn) {
  while (game.elapsed < turn) {
    if (game.status === 'won') game = nextTerm(game);
    game = { ...game, stats: { ...game.stats, approval: 90, trust: 84, cohesion: 86 },
      groups: Object.fromEntries(Object.entries(game.groups).map(([id, group]) => [id, { ...group, approval: 90 }])) };
    const card = getDecision(game);
    game = decide(game, card.options[card.category === 'Escándalo ficticio' ? 2 : 0].id);
  }
  return game;
}

const reload = game => loadGame(JSON.stringify(game));
const nearVictory = () => advanceTo(createGame(27), 119);

function finalDecision(game) {
  return decide(game, getDecision(game).options[0].id);
}

test('una partida a 119 trimestres sigue abierta y la última decisión la cierra sin elecciones', () => {
  const { mode, ...legacy } = nearVictory();
  const start = reload(legacy);
  assert.equal(start.status, 'playing');
  const option = getDecision(start).options[0].label;
  const won = finalDecision(start);
  assert.equal(won.status, 'victory');
  assert.equal(won.elapsed, 120);
  assert.equal(won.term, 8);
  assert.equal(won.election, null);
  assert.equal(won.history.at(-1).choice, option);
  assert.equal(won.history.length, 120);
  assert.deepEqual(won.timeline.at(-1).stats, won.stats);
  assert.deepEqual(reload(won), JSON.parse(JSON.stringify(won)));
  assert.equal(getDecision(won), null);
  assert.throws(() => decide(won, start.deck[0]), /terminado/);
  assert.throws(() => authorizeCovertCampaign(won), /terminado/);
  assert.throws(() => passReform(won, 'transparency'), /terminado/);
  assert.throws(() => setInvestitureVote(won, 'pp', 'yes'), /investidura pendiente/);
  assert.throws(() => resolveInvestiture(won), /investidura pendiente/);
  assert.throws(() => nextTerm(won), /reelección/);
});

test('el resumen cuenta la legislatura parcial y las revelaciones, no los acontecimientos ordinarios', () => {
  let first;
  for (let seed = 1; seed <= 64 && !first; seed++) {
    const game = advanceTo(authorizeCovertCampaign(createGame(seed)), 2);
    if (game.history[1].events.some(text => text.includes('La factura de la campaña sucia'))) first = game;
  }
  assert.ok(first);
  const won = finalDecision(advanceTo(first, 119));
  const summary = getVictorySummary(won);
  assert.equal(summary.years, 30);
  assert.equal(summary.quarters, 0);
  assert.equal(summary.legislatures, 8);
  assert.equal(summary.completedLegislatures, 7);
  assert.deepEqual(summary.indicators, won.timeline.at(-1).stats);
  assert.ok(summary.scandals.some(item => item.turn === 2 && item.text.startsWith('Filtración: «La factura de la campaña sucia».')));
  assert.ok(summary.scandals.some(item => item.text.startsWith('Caso:')));
  assert.ok(summary.scandals.every(item => /^(Caso|Filtración):/.test(item.text)));
});

test('un guardado antiguo pasado del límite se cierra sin rebobinar y sigue cargando al guardarlo de nuevo', () => {
  const atLimit = finalDecision(nearVictory());
  const old = {
    ...atLimit, status: 'playing', turn: 9, elapsed: 121, identity: undefined, mode: undefined,
    history: [...atLimit.history, { ...atLimit.history.at(-1), turn: 121 }],
    timeline: [...atLimit.timeline, { ...atLimit.timeline.at(-1), turn: 121 }],
    projects: atLimit.projects.map(project => project.status === 'pending' && project.due === 121
      ? { ...project, status: 'completed', completedAt: 121 } : project),
    covertCampaign: { uses: 1, started: 121, exposed: false },
  };
  const closed = reload(old);
  assert.equal(closed.status, 'victory');
  assert.equal(closed.mode, 'easy');
  assert.equal(closed.elapsed, 121);
  assert.equal(closed.history.length, 121);
  assert.deepEqual(closed.stats, old.stats);
  assert.deepEqual(reload(closed), closed);
  assert.equal(getVictorySummary(closed).quarters, 1);
});

test('una operación del último trimestre puede destaparse antes de cerrar el legado', () => {
  const near = nearVictory();
  const game = { ...near, stats: { ...near.stats, debt: 120 } };
  assert.equal(covertCampaignOffer(game).duration, 1);
  let final;
  for (let salt = 1; salt <= 64 && !final; salt++) {
    const seed = Math.imul(salt, 0x9e3779b9) >>> 0;
    const result = finalDecision(authorizeCovertCampaign({ ...game, seed }));
    if (result.covertCampaign.exposed) final = result;
  }
  assert.ok(final);
  assert.ok(getVictorySummary(final).scandals.some(item => item.turn === 120 && item.text.startsWith('Filtración: «La factura de la campaña sucia».')));
});

test('una victoria no puede cargarse antes del trimestre 120 ni con una investidura pendiente', () => {
  assert.equal(reload({ ...createGame(9), status: 'victory' }), null);
  const closed = finalDecision(nearVictory());
  assert.equal(reload({ ...closed, status: 'victory', election: { seats: 170, term: 8, won: null, votes: {} } }), null);
});
