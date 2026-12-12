import test from 'node:test';
import assert from 'node:assert/strict';
import { allocateParliament, tallyInvestiture, redistributeBudget, INITIAL_BUDGET, governmentProfile, PARTIES, ELECTION_ISSUES, simulateOpposition } from '../src/politics.js';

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

test('el reparto ponderado respeta restos mayores, empates y extremos', () => {
  const weights = Object.fromEntries(PARTIES.map(({ id }) => [id, 1]));
  weights.pp = 3;
  weights.psoe = 2;
  const chamber = allocateParliament(343, weights);
  assert.deepEqual(chamber.slice(0, 4).map(p => p.seats), [1, 1, 1, 1]);
  assert.equal(chamber.reduce((sum, p) => sum + p.seats, 0), 350);
  assert.deepEqual(allocateParliament(343, weights), chamber);
  for (const own of [0, 1, 349, 350]) {
    const result = allocateParliament(own, weights);
    assert.equal(result.reduce((sum, p) => sum + p.seats, 0), 350);
    assert.equal(result.at(-1).seats, own);
    assert.ok(result.every(p => Number.isInteger(p.seats) && p.seats >= 0));
  }
  assert.equal(allocateParliament(349, weights).filter(p => p.id !== 'player' && p.seats === 0).length, PARTIES.length - 1);
});

test('las crisis de hogares y sectores alteran prioridades y cámara con la misma cuota propia', () => {
  const stats = { unemployment: 11.2, debt: 105.2, services: 58, cohesion: 55, climate: 49 };
  const groups = {
    low: { approval: 52, security: 50, income: 12000 },
    middle: { approval: 52, security: 65, income: 25000 },
    high: { approval: 52, security: 80, income: 45000 },
  };
  const sectors = Object.fromEntries(['technology', 'defense', 'agriculture', 'industry', 'tourism', 'energy', 'construction', 'transport'].map(id => [id, 100]));
  const before = JSON.stringify({ stats, groups, sectors });
  const baseline = simulateOpposition(stats, groups, sectors);
  const crisis = simulateOpposition(
    { ...stats, unemployment: 30, services: 20 },
    { ...groups, low: { approval: 10, security: 10, income: 3000 } },
    { ...sectors, agriculture: 50, tourism: 50 },
  );
  for (const result of [baseline, crisis, simulateOpposition(
    { unemployment: 40, debt: 220, services: 0, cohesion: 0, climate: 0 },
    Object.fromEntries(Object.keys(groups).map(id => [id, { approval: 0, security: 0, income: 0 }])),
    Object.fromEntries(Object.keys(sectors).map(id => [id, 50])),
  )]) {
    assert.deepEqual(Object.keys(result.weights), PARTIES.map(p => p.id));
    assert.ok(Object.values(result.weights).every(w => Number.isInteger(w) && w > 0 && w <= 100000));
    assert.equal(new Set(result.issues).size, 3);
    assert.ok(result.issues.every(issue => typeof ELECTION_ISSUES[issue] === 'string'));
  }
  assert.deepEqual(simulateOpposition(stats, groups, sectors), baseline);
  assert.equal(JSON.stringify({ stats, groups, sectors }), before);
  assert.notDeepEqual(crisis.issues, baseline.issues);
  assert.notDeepEqual(allocateParliament(175, crisis.weights), allocateParliament(175, baseline.weights));

  const ruralCrisis = simulateOpposition(stats, groups, { ...sectors, agriculture: 55 });
  const digitalCrisis = simulateOpposition(stats, groups, { ...sectors, technology: 55 });
  assert.equal(ruralCrisis.issues[0], 'agriculture');
  assert.equal(digitalCrisis.issues[0], 'technology');
  assert.notDeepEqual(allocateParliament(175, ruralCrisis.weights), allocateParliament(175, digitalCrisis.weights));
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
