import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { authorizeCovertCampaign, callEarlyElection, canCallEarlyElection, createGame, decide, electionForecast, getDecision, getParliament, loadGame, nameGovernment, nextTerm, passReform, resolveInvestiture, setInvestitureVote } from '../src/engine.js';

const identity = { partyName: 'Faro del Horizonte', presidentName: 'Iria del Bronce', partyInitials: 'FH', partyLogo: 'sun' };
const reload = game => loadGame(JSON.stringify(game));
function putDecisionFirst(game, id) {
  return { ...game, deck: [id, ...game.deck.filter(item => item !== id)].slice(0, 16) };
}

for (const [mode, seats] of [['easy', 178], ['medium', 165], ['hard', 2]]) {
  test(`${mode} conserva sus escaños de salida y un Congreso de 350 después de guardar`, () => {
    const game = reload(createGame(21, mode));
    const chamber = getParliament(game);
    assert.equal(game.mode, mode);
    assert.equal(game.ownSeats, seats);
    assert.equal(game.stats.seats, seats);
    assert.equal(game.timeline[0].stats.seats, seats);
    assert.equal(chamber.find(party => party.id === 'player').seats, seats);
    assert.equal(chamber.filter(party => party.id !== 'player').reduce((sum, party) => sum + party.seats, 0), 350 - seats);
    assert.equal(game.status, mode === 'medium' ? 'investiture' : 'playing');
  });
}

test('en Difícil la oposición puede votar las cuentas, pero no firmar una reforma ni gastar fondos del Gobierno', () => {
  const game = putDecisionFirst(createGame(9, 'hard'), 'budget');
  const decision = getDecision(game);
  assert.ok(decision.options.some(option => option.id === 'budget-majority'));
  assert.throws(() => passReform(game, 'transparency'), /oposición/i);
  assert.throws(() => authorizeCovertCampaign(game), /oposición/i);
  const next = reload(decide(game, 'budget-majority'));
  assert.equal(next.elapsed, 1);
  assert.equal(next.history[0].ballot.optionId, 'budget-majority');
  assert.equal(next.stats.seats, 2);
});

test('la mayoría inicial aplica su propia rebaja fiscal aunque el jugador vote otra opción', () => {
  const game = putDecisionFirst(createGame(9, 'hard'), 'tax');
  const decision = getDecision(game);
  const vote = decision.options.find(option => option.id !== 'tax-cut');
  const next = reload(decide(game, vote.id));
  const result = next.history[0];
  assert.equal(result.ballot.optionId, vote.id);
  assert.equal(result.ballot.yes, decision.ballot.support['tax-cut']);
  assert.ok(result.ballot.yes >= 176);
  assert.equal(result.optionId, 'tax-cut');
  assert.ok(result.breakdown.policy.approval > 0);
  assert.deepEqual(next.policyLog, []);
});

test('una votación sin mayoría avanza el trimestre sin aplicar ninguna propuesta', () => {
  const game = putDecisionFirst(createGame(9, 'hard'), 'defense');
  const decision = getDecision(game);
  const [vote] = decision.options;
  const next = reload(decide(game, vote.id));
  const result = next.history[0];
  assert.equal(next.elapsed, 1);
  assert.equal(result.ballot.optionId, vote.id);
  assert.ok(result.ballot.yes < 176);
  assert.equal(result.optionId, null);
  assert.deepEqual(result.breakdown.policy, {});
  assert.deepEqual(next.budget, game.budget);
});

test('la previsión crece desde dos escaños y perder la investidura permite seguir en la oposición', () => {
  let game = createGame(9, 'hard');
  assert.equal(electionForecast(game).seats, 2);
  assert.equal(electionForecast(game).high, 2);
  for (let turn = 0; turn < 4; turn++) game = decide(game, getDecision(game).options[0].id);
  assert.equal(game.ownSeats, 2);
  assert.ok(electionForecast(game).high < 176);
  assert.equal(canCallEarlyElection(game), false);
  assert.throws(() => callEarlyElection(game), /oposición/i);

  while (game.status === 'playing') game = decide(game, getDecision(game).options[0].id);
  game = reload(game);
  assert.equal(game.status, 'investiture');
  assert.ok(game.ownSeats > 2 && game.ownSeats < 176);
  assert.equal(electionForecast(game).seats, game.election.seats);
  const offered = getParliament(game).find(party => party.id === 'bng' && party.seats > 0);
  game = resolveInvestiture(setInvestitureVote(game, offered.id, 'yes'));
  assert.equal(game.status, 'lost');
  const continued = reload(nextTerm(game));
  assert.equal(continued.inOpposition, true);
  assert.equal(continued.ownSeats, game.ownSeats);
  assert.equal(continued.stats.seats, game.ownSeats);
  assert.equal(electionForecast(continued).seats, game.ownSeats);
  assert.equal(getDecision(continued).ballot.votes.reduce((sum, vote) => sum + vote.seats, 0), 350 - game.ownSeats);
});

test('una partida anterior de Difícil que ya gobernaba conserva sus poderes al cargar', () => {
  const { inOpposition, ...oldSave } = createGame(9, 'hard');
  const game = reload(oldSave);
  const option = getDecision(game).options[0];
  const next = decide(game, option.id);
  assert.equal(next.history[0].optionId, option.id);
  assert.equal(next.history[0].ballot, undefined);
});

test('Medio puede formar gobierno con un socio o con dos y conservar el pacto para las cuentas', () => {
  const game = createGame(9, 'medium');
  assert.equal(getDecision(game), null);
  assert.throws(() => resolveInvestiture(game), /176/);
  const one = setInvestitureVote(game, 'vox', 'yes');
  const first = setInvestitureVote(game, 'erc', 'yes');
  assert.throws(() => resolveInvestiture(first), /176/);
  const two = setInvestitureVote(reload(first), 'frente', 'yes');
  assert.throws(() => setInvestitureVote(two, 'bildu', 'yes'), /dos socios/);
  assert.deepEqual(setInvestitureVote(two, 'frente', 'no').election.votes, first.election.votes);
  for (const pact of [one, two]) {
    assert.deepEqual(reload(pact), pact);
    const elected = resolveInvestiture(pact);
    assert.equal(elected.status, 'playing');
    assert.equal(elected.elapsed, 0);
    assert.equal(elected.election, null);
    assert.equal(elected.ownSeats, 165);
    assert.equal(elected.stats.seats, 176);
    assert.deepEqual(reload(elected), elected);
    assert.ok(getDecision(putDecisionFirst(elected, 'budget')).options.some(option => option.id === 'budget-majority'));
    const funded = decide(putDecisionFirst(elected, 'budget'), 'budget-majority');
    assert.equal(funded.ownSeats, 165);
    assert.match(funded.history[0].events.join('\n'), /Investidura inicial/);
  }
});

test('el selector solo cambia el modo al crear, nunca al completar una identidad ya guardada', () => {
  const game = nameGovernment(null, { ...identity, mode: 'hard' });
  assert.equal(game.mode, 'hard');
  assert.equal(game.ownSeats, 2);
  const continued = nameGovernment(reload(game), { ...identity, mode: 'easy' });
  assert.equal(continued.mode, 'hard');
  assert.equal(continued.ownSeats, 2);
});

test('los guardados antiguos sin modo conservan su avance y una investidura inicial inválida no carga', () => {
  const raw = readFileSync(new URL('./fixtures/v1-game.json', import.meta.url), 'utf8');
  const legacy = JSON.parse(raw);
  const restored = loadGame(raw);
  assert.equal(restored.mode, 'easy');
  assert.equal(restored.elapsed, legacy.elapsed);
  assert.deepEqual(restored.stats, legacy.stats);
  const { mode, ...oldSave } = decide(createGame(44), 'housing-public');
  assert.deepEqual(reload(oldSave), { ...oldSave, mode });
  const medium = createGame(44, 'medium');
  assert.equal(reload({ ...medium, mode: 'unknown' }), null);
  assert.equal(reload({ ...medium, mode: ['medium'] }), null);
  assert.equal(reload({ ...medium, mode: 'hard' }), null);
  assert.equal(reload({ ...medium, election: { ...medium.election, votes: { erc: 'yes', frente: 'yes', bildu: 'yes' } } }), null);
});
