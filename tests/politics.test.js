import test from 'node:test';
import assert from 'node:assert/strict';
import { allocateParliament, tallyInvestiture, redistributeBudget, INITIAL_BUDGET, governmentProfile } from '../src/politics.js';

// Detect lost/duplicated seats and rounding that gives the player somebody else's seats.
test('la cámara conserva 350 escaños y la cuota propia en todos los límites', () => {
  for (const own of [0, 1, 80, 175, 176, 239, 349, 350]) {
    const chamber = allocateParliament(own);
    assert.equal(chamber.reduce((sum, party) => sum + party.seats, 0), 350);
    assert.equal(chamber.find(party => party.id === 'player').seats, own);
    assert.ok(chamber.every(party => Number.isInteger(party.seats) && party.seats >= 0));
    const pp = chamber.find(party => party.id === 'pp');
    assert.ok(Math.abs(pp.seats - (350 - own) * 132 / 350) < 1);
  }
  assert.equal(allocateParliament(0).find(party => party.id === 'psoe').seats, 117);
  assert.throws(() => allocateParliament(175.5), /escaños/);
});

test('investidura por mayoría absoluta, simple con abstenciones y empate rechazado', () => {
  const chamber = [
    { id: 'player', seats: 80 }, { id: 'a', seats: 90 },
    { id: 'b', seats: 100 }, { id: 'c', seats: 80 },
  ];
  assert.deepEqual(tallyInvestiture(chamber, { a: 'yes', b: 'abstain', c: 'no' }),
    { yes: 170, no: 80, abstain: 100, won: true, round: 2 });
  assert.deepEqual(tallyInvestiture(chamber, { a: 'yes', b: 'yes', c: 'no' }),
    { yes: 270, no: 80, abstain: 0, won: true, round: 1 });
  assert.deepEqual(tallyInvestiture(chamber, { a: 'abstain', b: 'abstain', c: 'no' }),
    { yes: 80, no: 80, abstain: 190, won: false, round: 2 });
  assert.equal(tallyInvestiture(chamber, {}).won, false);
});

test('las prioridades presupuestarias cambian sin crear porcentajes negativos ni perder gasto', () => {
  const snapshot = JSON.stringify(INITIAL_BUDGET);
  const result = redistributeBudget(INITIAL_BUDGET, { housing: 8, defense: -100 });
  assert.equal(Math.round(Object.values(result).reduce((a, b) => a + b, 0) * 10), 1000);
  assert.ok(result.housing > INITIAL_BUDGET.housing);
  assert.equal(result.defense, 0);
  assert.ok(Object.values(result).every(x => x >= 0));
  assert.equal(JSON.stringify(INITIAL_BUDGET), snapshot);
  assert.deepEqual(redistributeBudget(result), result);
});

test('el perfil ideológico promedia solo políticas y reformas de su legislatura', () => {
  const log = [
    { term: 1, ideology: { economic: -80, social: 60 } },
    { term: 1, ideology: { economic: 40, social: -20 } },
    { term: 2, ideology: { economic: 100, social: 100 } },
  ];
  assert.deepEqual(governmentProfile(log, 1), { economic: -20, social: 20, count: 2 });
  assert.equal(governmentProfile(log, 3), null);
});
