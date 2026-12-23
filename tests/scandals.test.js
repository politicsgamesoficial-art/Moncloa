import test from 'node:test';
import assert from 'node:assert/strict';
import { DECISIONS } from '../src/content.js';
import { createGame, decide, electionForecast, getDecision, loadGame, nextTerm } from '../src/engine.js';

const titles = [
  'La mordida de la autovía', 'El sobre de la fundación', 'Contratos a dedo en sanidad',
  'El piso del ministro', 'La caja B del partido', 'Puertas giratorias',
];
const isScandal = decision => decision.category === 'Escándalo ficticio';
const leakHeadline = entry => entry.events.find(text => text.startsWith('Filtración:'));
const supported = (game, trust = 60) => ({
  ...game,
  stats: { ...game.stats, approval: 83, trust, cohesion: 80 },
  groups: Object.fromEntries(Object.entries(game.groups).map(([id, group]) => [id, { ...group, approval: 83 }])),
});

function advance(game) {
  if (game.status === 'won') game = nextTerm(game);
  return decide(game, getDecision(game).options[0].id);
}

function advanceTo(game, turn) {
  while (game.elapsed < turn) game = advance(supported(game));
  return game;
}

function reload(game) {
  const raw = JSON.stringify(game);
  const loaded = loadGame(raw);
  assert.deepEqual(loaded, JSON.parse(raw));
  return loaded;
}

function findCaseAt(turn, filter = () => true) {
  for (let seed = 1; seed <= 64; seed++) {
    const game = supported(advanceTo(createGame(seed), turn - 1));
    const decision = getDecision(game);
    if (isScandal(decision) && filter(game, decision)) return [game, decision];
  }
  assert.fail(`No se encontró un caso adecuado en el trimestre ${turn}`);
}

function coverAt(turn, doesLeak) {
  const [game, decision] = findCaseAt(turn, (state, candidate) => {
    const response = decide(state, candidate.options[2].id);
    const headlines = advanceTo(response, turn + 4).history.slice(turn).some(leakHeadline);
    return headlines === doesLeak;
  });
  return decide(game, decision.options[2].id);
}

test('los seis casos son jugables, con tres contrapartidas y sin repetirse al reelegirse', () => {
  const seen = new Set();
  const years = new Set();
  let game = createGame(27);
  while (game.elapsed < 96) {
    game = supported(game.status === 'won' ? nextTerm(reload(game)) : game);
    const decision = getDecision(game);
    if (isScandal(decision)) {
      const year = Math.floor(game.elapsed / 4);
      assert.ok(!years.has(year), `segundo caso en el año ${year + 1}`);
      assert.ok(!seen.has(decision.title), decision.title);
      seen.add(decision.title);
      years.add(year);
      assert.equal(decision.options.length, 3, decision.title);
      const [open, audit, cover] = decision.options.map(option => {
        const result = decide(game, option.id);
        assert.equal(result.history.at(-1).choice, option.label);
        return result.history.at(-1).breakdown.policy;
      });
      assert.ok(open.trust > audit.trust && audit.trust > 0);
      assert.ok(open.approval < 0 || open.cohesion < 0);
      assert.ok(cover.approval > 0 && cover.cohesion > 0 && cover.trust < 0);
      game = reload(advance(game));
    } else {
      game = advance(game);
    }
  }
  assert.deepEqual([...seen].sort(), [...titles].sort());
  assert.equal(game.history.some(leakHeadline), false, 'publicar los hechos no provoca una filtración');
});

test('un caso respeta las preguntas reservadas de la agenda', () => {
  const [game] = findCaseAt(7);
  const protectedAgenda = DECISIONS.filter(item => item.repeatYears || item.debtRelief || item.id === 'budget' || item.id === 'electric-grid');
  for (const { id } of protectedAgenda) {
    const deck = game.deck.slice();
    const original = deck.indexOf(id);
    if (original !== -1) deck[original] = deck[game.turn];
    deck[game.turn] = id;
    assert.equal(getDecision({ ...game, deck }).id, id);
  }
});

test('la baja confianza agrava las pérdidas del caso, sin inflar la ganancia de confianza', () => {
  const [game, decision] = findCaseAt(7);
  const high = decide(supported(game, 40), decision.options[0].id).history.at(-1).breakdown.policy;
  const low = decide(supported(game, 39), decision.options[0].id).history.at(-1).breakdown.policy;
  assert.ok(low.approval < high.approval);
  assert.ok(low.cohesion < high.cohesion);
  assert.equal(low.trust, high.trust);
});

test('una filtración puede esperar cuatro trimestres y golpear justo antes de las elecciones', () => {
  const covered = coverAt(11, true);
  const before = advanceTo(reload(covered), 14);
  assert.equal(before.history.some(leakHeadline), false);
  assert.ok(!isScandal(getDecision(before)), 'la filtración ocupa el cupo de su año');
  const leaked = advance(supported(before));
  const news = leaked.history.at(-1);
  assert.ok(leakHeadline(news)?.includes(covered.history.at(-1).title));
  assert.ok(news.breakdown.event.approval < 0 && news.breakdown.event.trust < 0 && news.breakdown.event.cohesion < 0);
  assert.ok(electionForecast(leaked).vote < electionForecast(before).vote);
  const low = advance(supported(before, 25)).history.at(-1).breakdown.event;
  for (const metric of ['approval', 'trust', 'cohesion']) assert.ok(low[metric] < news.breakdown.event[metric], metric);
  const elected = advance(reload(leaked));
  assert.equal(elected.election.vote, electionForecast(elected).vote);
  assert.equal(elected.history.filter(leakHeadline).length, 1);
});

test('una filtración tardía sobrevive a guardado y reelección y no habilita otro caso ese año', () => {
  const covered = coverAt(15, true);
  const elected = reload(advance(supported(covered)));
  assert.equal(elected.status, 'won');
  const secondTerm = reload(nextTerm(elected));
  const after = advanceTo(secondTerm, 18);
  assert.equal(after.history.slice(0, -1).some(leakHeadline), false);
  assert.ok(leakHeadline(after.history.at(-1))?.includes(covered.history.at(-1).title));
  assert.ok(!isScandal(getDecision(reload(after))));
  assert.equal(advanceTo(after, 20).history.filter(leakHeadline).length, 1);
});

test('en la oposición no aparecen preguntas ni filtraciones de corrupción, aunque quede un caso previo', () => {
  const [before] = findCaseAt(7);
  const opposition = game => ({ ...game, mode: 'hard', inOpposition: true });
  const ballot = getDecision(reload(opposition(before)));
  assert.equal(ballot.id, before.deck[before.turn]);
  assert.ok(ballot.ballot);

  const covered = coverAt(11, true);
  const due = covered.history.at(-1).scandalLeakDue;
  const after = advanceTo(reload(opposition(covered)), due);
  assert.ok(after.history.at(-1).ballot);
  assert.equal(after.history.some(leakHeadline), false);
  assert.equal(after.cabinet.ministers.health.scandal, null);
});

test('encubrir puede comprar tiempo sin que llegue a publicarse otra prueba', () => {
  const covered = coverAt(7, false);
  const after = advanceTo(reload(covered), 12);
  assert.equal(after.history.some(leakHeadline), false);
});

test('una fecha de filtración imposible invalida el guardado', () => {
  const covered = coverAt(7, true);
  const corrupt = structuredClone(covered);
  corrupt.history.at(-1).scandalLeakDue = covered.elapsed;
  assert.equal(loadGame(JSON.stringify(corrupt)), null);
});
