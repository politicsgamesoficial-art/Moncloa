import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame, decide, getDecision, getParliament, loadGame, nameGovernment, passReform, resolveInvestiture, setInvestitureVote } from '../src/engine.js';

const identity = { partyName: 'Faro del Horizonte', presidentName: 'Iria del Bronce', partyInitials: 'FH', partyLogo: 'sun' };
const reload = game => loadGame(JSON.stringify(game));
function putBudgetFirst(game) {
  return { ...game, deck: ['budget', ...game.deck.filter(id => id !== 'budget')].slice(0, 16) };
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

test('en Difícil se puede gobernar pero no aprobar cuentas o reformas por mayoría propia', () => {
  const game = putBudgetFirst(createGame(9, 'hard'));
  assert.ok(getDecision(game).options.every(option => option.id !== 'budget-majority'));
  assert.throws(() => decide(game, 'budget-majority'), /opción/);
  assert.throws(() => passReform(game, 'transparency'), /176/);
  assert.equal(decide(game, 'budget-extend').elapsed, 1);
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
    assert.ok(getDecision(putBudgetFirst(elected)).options.some(option => option.id === 'budget-majority'));
    const funded = decide(putBudgetFirst(elected), 'budget-majority');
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
