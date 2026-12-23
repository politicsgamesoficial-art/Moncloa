import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, decide, electionForecast, getDecision, loadGame, TERMS } from '../src/engine.js';

function ballotFor(id, ownSeats = 2) {
  const game = createGame(9, 'hard');
  const stats = { ...game.stats, seats: ownSeats };
  return {
    ...game, ownSeats, stats, timeline: [{ ...game.timeline[0], stats }],
    deck: [id, ...game.deck.filter(item => item !== id)].slice(0, TERMS),
  };
}

test('una votación sin mayoría cambia la opinión sobre el partido, pero no aplica ninguna ley', () => {
  const game = decide(ballotFor('defense'), 'defense-cuts');
  const { ballot, optionId, breakdown } = game.history[0];
  assert.equal(optionId, null);
  assert.equal(ballot.chosenYes, 12);
  assert.equal(ballot.yes, 153);
  assert.equal(ballot.swing, undefined);
  assert.equal(ballot.householdEffects, undefined);
  assert.deepEqual(breakdown.policy, {});
  assert.deepEqual(game.partyOpinion, { low: 49, middle: 49, high: 49 });
});

test('si se aprueba otra propuesta, sus efectos son reales pero tu partido solo responde por su postura', () => {
  const game = decide(ballotFor('housing'), 'housing-public');
  const { ballot, optionId } = game.history[0];
  assert.equal(ballot.optionId, 'housing-public');
  assert.equal(ballot.chosenYes, 6);
  assert.equal(optionId, 'housing-market');
  assert.equal(ballot.yes, 195);
  assert.equal(ballot.swing, undefined);
  assert.deepEqual(ballot.householdEffects.low, { approval: -0.6, income: -3, security: -0.3 });
  assert.deepEqual(ballot.householdEffects.high, { approval: 0.6, income: 7.5, security: 0.3 });
  assert.deepEqual(ballot.reactions.low, { stance: 2, result: 0, change: 2 });
  assert.deepEqual(ballot.reactions.high, { stance: -1, result: 0, change: -1 });
  assert.deepEqual(game.partyOpinion, { low: 52, middle: 51, high: 49 });
});

test('el desglose de aprobación suma el efecto común de la medida realmente aprobada', () => {
  const { ballot, optionId } = decide(ballotFor('tax'), 'tax-progressive').history[0];
  assert.equal(optionId, 'tax-cut');
  assert.equal(ballot.householdEffects.low.approval, 1.2);
  assert.equal(ballot.householdEffects.middle.approval, 1.8);
  assert.equal(ballot.householdEffects.high.approval, 2.1);
});

test('bloquear una alternativa que tus escaños podían aprobar genera crédito y reproche según el grupo', () => {
  const game = decide(ballotFor('housing', 37), 'housing-public');
  const { ballot, optionId, breakdown } = game.history[0];
  assert.equal(optionId, null);
  assert.equal(ballot.yes, 175);
  assert.deepEqual(ballot.swing, { optionId: 'housing-market', yes: 212 });
  assert.deepEqual(breakdown.policy, {});
  assert.deepEqual(ballot.reactions.low, { stance: 2, result: 1, change: 3 });
  assert.deepEqual(ballot.reactions.high, { stance: -1, result: -1, change: -2 });
  assert.deepEqual(game.partyOpinion, { low: 53, middle: 51.5, high: 48 });
});

test('aprobar una ley con tus votos decisivos atribuye la responsabilidad al partido', () => {
  const game = decide(ballotFor('housing', 37), 'housing-market');
  const { ballot, optionId } = game.history[0];
  assert.equal(optionId, 'housing-market');
  assert.equal(ballot.chosenYes, 212);
  assert.deepEqual(ballot.swing, { optionId: 'housing-market', yes: 212 });
  assert.deepEqual(ballot.reactions.low, { stance: -2, result: -1, change: -3 });
  assert.deepEqual(ballot.reactions.high, { stance: 2, result: 1, change: 3 });
});

test('el cambio registrado respeta los límites del saldo de cada grupo', () => {
  const game = decide({ ...ballotFor('housing'), partyOpinion: { low: 99.5, middle: 50, high: 0.4 } }, 'housing-public');
  assert.deepEqual(game.partyOpinion, { low: 100, middle: 51, high: 0 });
  assert.equal(game.history[0].ballot.reactions.low.change, 0.5);
  assert.equal(game.history[0].ballot.reactions.high.change, -0.4);
});

test('el peso de cada grupo del saldo influye en la previsión y en las urnas, no en la economía', () => {
  let game = createGame(9, 'hard');
  while (game.turn < TERMS - 1) game = decide(game, getDecision(game).options[0].id);
  const backedByMiddle = { ...game, partyOpinion: { low: 50, middle: 80, high: 50 } };
  const backedByHigh = { ...game, partyOpinion: { low: 50, middle: 50, high: 80 } };
  assert.ok(electionForecast(backedByMiddle).seats > electionForecast(backedByHigh).seats);
  const choice = getDecision(game).options[0].id;
  const resultMiddle = decide(backedByMiddle, choice);
  const resultHigh = decide(backedByHigh, choice);
  assert.ok(resultMiddle.election.seats > resultHigh.election.seats);
  assert.deepEqual(resultMiddle.groups, resultHigh.groups);
});

test('la postura del último trimestre cuenta en las urnas aunque salga la misma ley', () => {
  let game = createGame(9, 'hard');
  game = { ...game, deck: [...game.deck.filter(id => id !== 'housing').slice(0, TERMS - 1), 'housing'] };
  while (game.turn < TERMS - 1) game = decide(game, getDecision(game).options[0].id);
  const supported = decide(game, 'housing-alternative');
  const opposed = decide(game, 'housing-market');
  assert.equal(supported.history.at(-1).optionId, 'housing-market');
  assert.equal(opposed.history.at(-1).optionId, 'housing-market');
  assert.deepEqual(supported.groups, opposed.groups);
  assert.ok(supported.election.seats > opposed.election.seats);
});

test('el saldo y el desglose se guardan; las partidas antiguas parten de un saldo neutro', () => {
  const game = decide(ballotFor('housing'), 'housing-public');
  assert.deepEqual(loadGame(JSON.stringify(game)), game);
  const { partyOpinion, ...legacy } = game;
  const entry = game.history[0];
  const ballot = { optionId: entry.ballot.optionId, yes: entry.ballot.yes };
  const restored = loadGame(JSON.stringify({ ...legacy, history: [{ ...entry, ballot }] }));
  assert.deepEqual(restored.partyOpinion, { low: 50, middle: 50, high: 50 });
  assert.deepEqual(restored.history[0].ballot, ballot);
  assert.equal(loadGame(JSON.stringify({ ...game, partyOpinion: { ...partyOpinion, high: 101 } })), null);
  const forgedBallot = { ...entry.ballot, swing: { optionId: 'housing-market', yes: 195 } };
  assert.equal(loadGame(JSON.stringify({ ...game, history: [{ ...entry, ballot: forgedBallot }] })), null);
});

test('el límite del saldo no puede invertir el cambio de opinión de un voto importado', () => {
  const game = decide(ballotFor('housing'), 'housing-public');
  const entry = game.history[0];
  const { ballot } = entry;
  const reactions = { ...ballot.reactions, low: { ...ballot.reactions.low, change: -2 } };
  const history = [{ ...entry, ballot: { ...ballot, reactions } }];
  assert.ok(!loadGame(JSON.stringify({ ...game, history })), 'El voto favorable no puede aparecer como una pérdida de opinión');
});
