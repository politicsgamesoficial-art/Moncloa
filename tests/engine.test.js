import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame, nameGovernment, getDecision, getParliament, decide, passReform, nextTerm, electionForecast, loadGame, growthImpact, getChartData, debtProjection, setInvestitureVote, resolveInvestiture, getInvestiturePlan, foreignOutlook, gridRisk } from '../src/engine.js';
import { allocateParliament } from '../src/politics.js';
import { METRICS, REFORMS, DECISIONS } from '../src/content.js';
import { demographicOutlook, priceLevel, budgetWithInterest } from '../src/economy.js';

const boost = (game, value) => ({
  ...game,
  stats: { ...game.stats, approval: value, trust: value, cohesion: value },
  groups: Object.fromEntries(Object.entries(game.groups).map(([key, group]) => [key, { ...group, approval: value }])),
});

const withDecision = (game, id) => ({ ...game, deck: [id, ...game.deck.filter(key => key !== id)].slice(0, 16) });

test('los Presupuestos distinguen mayoría propia, apoyos pactados y falta de mayoría', () => {
  const start = withDecision(createGame(5), 'budget');
  for (const [ownSeats, seats, canPass] of [[213, 217, true], [176, 176, true], [175, 176, true], [213, 175, false], [175, 175, false]]) {
    const game = { ...start, ownSeats, stats: { ...start.stats, seats } };
    const budget = getDecision(game);
    assert.ok(budget.brief.includes(String(seats)), budget.brief);
    if (canPass) {
      assert.doesNotMatch(budget.brief + budget.context, /tus socios exigen|sin acuerdo.+prorrogar/i);
      const next = decide(game, 'budget-majority');
      assert.equal(next.elapsed, 1);
      assert.equal(next.history[0].optionId, 'budget-majority');
    } else {
      assert.ok(budget.proposedOptions.some(option => option.id === 'budget-majority'),
        'la propuesta se debe poder mostrar aunque falten votos');
      assert.ok(!budget.options.some(option => option.id === 'budget-majority'));
      assert.throws(() => decide(game, 'budget-majority'), /opción/);
    }
  }
});

test('los recortes bajan la deuda a cambio de servicios o actividad del sector', () => {
  const start = createGame(5);
  const health = decide(withDecision(start, 'health'), 'health-cuts');
  assert.ok(health.stats.debt < start.stats.debt);
  assert.ok(health.stats.services < start.stats.services);
  assert.ok(health.groups.low.security < start.groups.low.security);
  const defense = decide(withDecision(start, 'defense'), 'defense-cuts');
  assert.ok(defense.stats.debt < start.stats.debt);
  assert.ok(defense.sectors.defense < start.sectors.defense);
  assert.equal(defense.sectors.agriculture, start.sectors.agriculture);
});

test('la actividad de tecnología repercute en el crecimiento y se guarda', () => {
  const start = withDecision(createGame(33), 'technology');
  const option = getDecision(start).options.find(item => item.id === 'technology-business');
  const next = decide(start, option.id);
  assert.ok(start.sectors.technology > start.sectors.industry);
  assert.ok(next.sectors.technology > start.sectors.technology);
  assert.ok(next.history[0].breakdown.policy.growth > 0);
  assert.deepEqual(loadGame(JSON.stringify(next)), next);
  assert.equal(loadGame(JSON.stringify({ ...next, sectors: { ...next.sectors, technology: 151 } })), null);
});

test('un proyecto conserva su efecto sectorial tras cargar y lo aplica al terminar', () => {
  const start = passReform(createGame(8), 'research');
  let game = loadGame(JSON.stringify(start));
  const deadline = game.projects.find(project => project.name === 'Pacto por la ciencia').due;
  while (game.elapsed < deadline) {
    const decision = getDecision(game);
    const option = decision.options.find(item => !item.sectorEffects?.technology && !item.delayed?.sectorEffects?.technology);
    game = decide(game, option.id);
    if (game.elapsed < deadline) assert.equal(game.sectors.technology, start.sectors.technology);
  }
  assert.ok(game.sectors.technology > start.sectors.technology);
  const matured = game.sectors.technology;
  const neutral = getDecision(game).options.find(item => !item.sectorEffects?.technology);
  game = decide(game, neutral.id);
  assert.equal(game.sectors.technology, matured);
});

// Catch dropped effects, accidental mutation and election/save boundary bugs.
test('la vivienda pública y la liberalización producen países distintos sin mutar el origen', () => {
  const start = createGame(42);
  const original = JSON.stringify(start);
  const social = decide(start, 'housing-public');
  const market = decide(start, 'housing-market');
  assert.equal(JSON.stringify(start), original);
  assert.ok(social.stats.debt > market.stats.debt);
  assert.ok(social.stats.cohesion > market.stats.cohesion);
  assert.equal(social.turn, 1);
  assert.equal(social.history[0].choice, getDecision(start).options[0].label);
});

test('la inversión en vivienda tiene un beneficio diferido que vence una sola vez', () => {
  let game = decide(createGame(8), 'housing-public');
  const housing = game.projects.find(item => item.infrastructure?.kind === 'vivienda pública');
  const { due, text: notice } = housing;
  while (game.elapsed < due) game = decide(game, getDecision(game).options[1].id);
  const completed = game.projects.find(item => item.id === housing.id);
  assert.equal(completed.status, 'completed');
  assert.equal(completed.completedAt, due);
  assert.equal(game.history.flatMap(item => item.events).filter(text => text === notice).length, 1);
  game = decide(game, getDecision(game).options[1].id);
  assert.equal(game.history.flatMap(item => item.events).filter(text => text === notice).length, 1);
});

test('una decisión de otro trimestre no consume turno ni modifica la partida', () => {
  const game = createGame(3);
  const snapshot = JSON.stringify(game);
  assert.throws(() => decide(game, 'not-a-decision'), /decisión/i);
  assert.equal(JSON.stringify(game), snapshot);
});

test('las reformas requieren mayoría, no pueden repetirse y solo se aprueba una por trimestre', () => {
  const game = createGame(5);
  assert.throws(() => passReform({ ...game, stats: { ...game.stats, seats: 175 } }, 'transparency'), /mayoría/i);
  const amended = passReform(game, 'transparency');
  assert.ok(amended.stats.trust > game.stats.trust);
  assert.equal(game.reforms.length, 0);
  assert.throws(() => passReform(amended, 'transparency'), /aprobada/i);
  assert.throws(() => passReform(amended, 'research'), /trimestre/i);
  const next = decide(amended, getDecision(amended).options[1].id);
  assert.equal(next.reformUsed, false);
  assert.throws(() => passReform(next, 'transparency'), /aprobada/i);
});

test('las métricas respetan sus límites incluso con medidas y crisis acumuladas', () => {
  for (const index of [0, 1, 2, 3]) {
    let game = createGame(17);
    for (let turn = 0; turn < 16; turn++) {
      const { options } = getDecision(game);
      game = decide(game, options[index % options.length].id);
      for (const [key, metric] of Object.entries(METRICS)) {
        assert.ok(Number.isFinite(game.stats[key]), key);
        assert.ok(game.stats[key] >= metric.min && game.stats[key] <= metric.max, key);
      }
    }
    assert.equal(game.turn, 16);
    assert.notEqual(game.status, 'playing');
    assert.equal(game.history.length, 16);
    assert.equal(game.timeline.length, 17);
    assert.equal(game.election.won, game.election.seats >= 176 ? true : null);
    assert.throws(() => decide(game, 'housing-public'), /terminado/i);
    assert.throws(() => passReform(game, 'research'), /terminado/i);
  }
});

test('las mismas decisiones y semilla reproducen también las crisis y las elecciones', () => {
  const play = () => {
    let game = createGame(991);
    while (game.status === 'playing') game = decide(game, getDecision(game).options[1].id);
    return game;
  };
  assert.deepEqual(play(), play());
});

test('la reelección conserva el país, reformas e historial y renueva las decisiones', () => {
  let game = createGame(12);
  game = passReform(game, 'transparency');
  game = boost(game, 95);
  while (game.status === 'playing') game = decide(game, getDecision(game).options[1].id);
  assert.equal(game.status, 'won');
  const next = nextTerm(game);
  assert.equal(next.term, 2);
  assert.equal(next.turn, 0);
  assert.equal(next.elapsed, 16);
  assert.deepEqual(next.reforms, game.reforms);
  assert.equal(next.stats.debt, game.stats.debt);
  assert.equal(next.stats.seats, game.election.seats);
  assert.equal(next.history.length, 16);
  assert.equal(next.election, null);
  assert.equal(loadGame(JSON.stringify(next)).term, 2);
});

test('una derrota impide continuar en el gobierno', () => {
  let game = createGame(12);
  game = boost(game, 1);
  while (game.status === 'playing') game = decide(game, getDecision(game).options[0].id);
  assert.equal(game.status, 'investiture');
  game = resolveInvestiture(game);
  assert.equal(game.status, 'lost');
  assert.throws(() => nextTerm(game), /reelección/i);
});

test('un pronóstico extremo nunca asigna más de 350 ni menos de cero escaños', () => {
  const game = createGame(1);
  for (const value of [0, 100]) {
    const forecast = electionForecast({ ...game, stats: { ...game.stats, approval: value, trust: value, cohesion: value } });
    assert.ok(forecast.low >= 0);
    assert.ok(forecast.high <= 350);
    assert.ok(forecast.low <= forecast.seats && forecast.seats <= forecast.high);
  }
});

test('el pronóstico de un gobierno pierde dos puntos electorales por cada diez de deuda por encima de 110', () => {
  const government = boost(createGame(1), 60);
  const withDebt = (game, debt) => ({ ...game, stats: { ...game.stats, debt } });
  assert.equal(electionForecast(withDebt(government, 109.9)).vote, 60);
  assert.equal(electionForecast(withDebt(government, 110)).vote, 60);
  assert.equal(electionForecast(withDebt(government, 111)).vote, 59.8);
  assert.equal(electionForecast(withDebt(government, 120)).vote, 58);
  assert.equal(electionForecast(withDebt(government, 160)).vote, 50);
  assert.equal(electionForecast(withDebt(boost(government, 1), 220)).vote, 0);
  const opposition = boost(createGame(1, 'hard'), 60);
  const turn = decide(opposition, getDecision(opposition).options[0].id);
  assert.deepEqual(electionForecast(withDebt(turn, 160)), electionForecast(withDebt(turn, 110)));
});

test('la deuda del cierre se descuenta también del índice del recuento definitivo', () => {
  let game = createGame(12);
  while (game.turn < 15) game = decide(boost(game, 90), getDecision(game).options[0].id);
  const ready = boost({ ...game, stats: { ...game.stats, debt: 151 } }, 90);
  const counted = decide(ready, getDecision(ready).options[0].id);
  const { approval, trust, cohesion, debt } = counted.stats;
  assert.ok(debt > 110);
  assert.equal(counted.election.vote, Math.round((approval * .6 + trust * .2 + cohesion * .2 - (debt - 110) * .2) * 10) / 10);
  assert.equal(loadGame(JSON.stringify(counted)).election.vote, counted.election.vote);
});

test('el guardado conserva efectos pendientes, reformas y decisiones sin volver a aplicarlos', () => {
  let game = passReform(createGame(33), 'transparency');
  game = decide(game, 'housing-public');
  const restored = loadGame(JSON.stringify(game));
  assert.deepEqual(restored, game);
  const option = getDecision(game).options[1].id;
  assert.deepEqual(decide(restored, option), decide(game, option));
});

test('guarda la identidad del partido y la conserva al ganar otra legislatura', () => {
  const identity = { partyName: 'Unión del Río', presidentName: 'Inés O’Connor', partyInitials: 'UÑ-27', partyLogo: 'lighthouse' };
  let game = nameGovernment(boost(createGame(33), 95), {
    ...identity,
    partyName: `  ${identity.partyName} `,
    presidentName: ` ${identity.presidentName}  `,
    partyInitials: '  uñ-27  ',
  });
  assert.deepEqual(game.identity, identity);
  while (game.status === 'playing') game = decide(game, getDecision(game).options[1].id);
  const resumed = loadGame(JSON.stringify(nextTerm(game)));
  assert.deepEqual(resumed.identity, identity);
  assert.equal(resumed.term, 2);
});

test('reemplaza la estrella solo al cargar una partida guardada y conserva su progreso', () => {
  const game = decide(createGame(33), 'housing-public');
  const identity = { partyName: 'Horizonte Común', presidentName: 'Lucía Martín', partyInitials: 'HC', partyLogo: 'star' };
  const expected = { ...game, identity: { ...identity, partyLogo: 'sun' } };
  assert.deepEqual(loadGame(JSON.stringify({ ...game, identity })), expected);
  assert.throws(() => nameGovernment(game, identity), /logo/i);
});

test('completar la identidad mantiene el progreso de partidas antiguas con y sin nombres', () => {
  const raw = readFileSync(new URL('./fixtures/v1-game.json', import.meta.url), 'utf8');
  const unnamed = loadGame(raw);
  const names = { partyName: 'Coalición del Valle', presidentName: 'Álex Ruiz' };
  const identity = { ...names, partyInitials: 'CV', partyLogo: 'leaf' };
  for (const previousIdentity of [undefined, names]) {
    const previous = loadGame(JSON.stringify({ ...unnamed, identity: previousIdentity }));
    assert.deepEqual(previous.identity, previousIdentity);
    const named = nameGovernment(previous, identity);
    assert.deepEqual(named, { ...previous, identity });
    assert.deepEqual(previous.identity, previousIdentity);
    assert.deepEqual(loadGame(JSON.stringify(named)), named);
  }
});

test('ambos nombres son obligatorios y no se aceptan nombres inválidos al importar', () => {
  const game = createGame(33);
  for (const names of [
    { partyName: '  ', presidentName: 'Álex' },
    { partyName: 'Verdes', presidentName: '' },
    { partyName: 'a'.repeat(61), presidentName: 'Álex' },
    { partyName: 'Verdes', presidentName: 'Álex\nRuiz' },
    { partyName: 'Verdes', presidentName: 123 },
  ]) {
    const identity = { ...names, partyInitials: 'V', partyLogo: 'sun' };
    assert.throws(() => nameGovernment(game, identity), /nombre/i);
    assert.equal(loadGame(JSON.stringify({ ...game, identity })), null);
  }
  assert.equal(loadGame(JSON.stringify({ ...game, identity: null })), null);
});

test('rechaza siglas inválidas y logos que no pertenecen al catálogo, también al importar', () => {
  const game = createGame(33);
  const valid = { partyName: 'Horizonte Común', presidentName: 'Lucía Martín', partyInitials: 'HC', partyLogo: 'sun' };
  for (const [invalid, error] of [
    [{ partyInitials: undefined }, /siglas/i],
    [{ partyInitials: '  ' }, /siglas/i],
    [{ partyInitials: 'H C' }, /siglas/i],
    [{ partyInitials: 'A'.repeat(11) }, /siglas/i],
    [{ partyInitials: 'HC-' }, /siglas/i],
    [{ partyLogo: undefined }, /logo/i],
    [{ partyLogo: '__proto__' }, /logo/i],
    [{ partyLogo: 'https://example.test/otro.svg' }, /logo/i],
  ]) {
    const identity = { ...valid, ...invalid };
    assert.throws(() => nameGovernment(game, identity), error);
    assert.equal(loadGame(JSON.stringify({ ...game, identity })), null);
  }
});

test('descarta guardados corruptos, versiones desconocidas y estados truncados o fuera de rango', () => {
  const game = createGame(5);
  const bad = [null, '', '{', '{}', JSON.stringify({ ...game, version: 99 }),
    JSON.stringify({ ...game, deck: ['housing'] }),
    JSON.stringify({ ...game, turn: 8 }),
    JSON.stringify({ ...game, stats: { ...game.stats, debt: -1 } }),
    JSON.stringify({ ...game, stats: { ...game.stats, seats: 178.5 } }),
    JSON.stringify({ ...game, projects: [{ id: 'bad', name: 'Proyecto', started: 0, due: 2, effects: { imaginary: 10 }, text: 'x', status: 'pending', completedAt: null }] }),
    JSON.stringify({ ...game, groups: { ...game.groups, low: { approval: -1, income: 1000, security: 50 } } }),
    JSON.stringify({ ...game, societySince: 2 }),
    JSON.stringify({ ...game, reforms: [REFORMS[0].id, REFORMS[0].id] }),
    JSON.stringify({ ...game, status: 'won' })];
  for (const value of bad) assert.equal(loadGame(value), null);
});

test('un guardado de final de legislatura conserva el resultado electoral', () => {
  let game = createGame(77);
  while (game.status === 'playing') game = decide(game, getDecision(game).options[2].id);
  assert.deepEqual(loadGame(JSON.stringify(game)), game);
});

test('cada medida disponible llega al historial y tiene consecuencias', () => {
  const allIds = new Set();
  for (const decision of DECISIONS) {
    assert.ok(decision.options.length >= 4, decision.id);
    for (const option of decision.options) {
      assert.equal(allIds.has(option.id), false, option.id);
      allIds.add(option.id);
      const game = createGame(9);
      game.deck = [decision.id, ...game.deck.filter(id => id !== decision.id)].slice(0, 16);
      const next = decide(game, option.id);
      assert.equal(next.history[0].choice, option.label);
      assert.ok(Object.values(next.history[0].changes).some(delta => delta !== 0), option.id);
      assert.ok(option.advantage && option.disadvantage, option.id);
    }
  }
});

test('la vivienda redistribuye opiniones y renta entre los grupos sociales', () => {
  const game = createGame(42);
  const snapshot = JSON.stringify(game.groups);
  const next = decide(game, 'housing-public');
  assert.equal(JSON.stringify(game.groups), snapshot);
  assert.ok(next.groups.low.approval > next.groups.high.approval);
  assert.ok(next.groups.low.income > game.groups.low.income);
  const weighted = Math.round((next.groups.low.approval * .304 + next.groups.middle.approval * .615 + next.groups.high.approval * .081) * 10) / 10;
  assert.equal(next.stats.approval, weighted);
});

test('el crecimiento positivo, cero y negativo tiene contribuciones explicables', () => {
  for (const [growth, unemployment, debtGrowth, lowRate, highRate] of [
    [2, -.12, -.36, .325, .7], [0, 0, 0, 0, 0], [-2, .12, .36, -.325, -.7],
  ]) {
    const result = growthImpact({ ...createGame(2).stats, growth, services: 60 });
    assert.equal(result.unemployment === 0 ? 0 : result.unemployment, unemployment);
    assert.equal(result.debtGrowth === 0 ? 0 : result.debtGrowth, debtGrowth);
    assert.equal(result.debtServices, 0);
    const debtItems = result.debtBase + result.debtGrowth + result.debtInterest + result.debtPensions + result.debtEmployment;
    assert.ok(Math.abs(result.debtTotal - debtItems) < 1e-10);
    assert.equal(result.incomeRates.low, lowRate);
    assert.equal(result.incomeRates.high, highRate);
  }
  assert.ok(growthImpact({ ...createGame(2).stats, growth: 1, services: 90 }).debtTotal > 0);
});

test('las contribuciones trimestrales suman el cambio realmente observado', () => {
  let game = createGame(48);
  for (let turn = 0; turn < 16; turn++) {
    game = decide(game, getDecision(game).options[turn % 4].id);
    const last = game.history.at(-1);
    for (const key of Object.keys(METRICS)) {
      const total = Object.values(last.breakdown).reduce((sum, stage) => sum + (stage[key] || 0), 0);
      assert.ok(Math.abs(total - (last.changes[key] || 0)) < .001, `${turn} ${key}`);
    }
    assert.ok(last.growthReport);
    assert.ok(loadGame(JSON.stringify(game)));
  }
});

test('los proyectos maduran después de las elecciones y no desaparecen al reelegirse', () => {
  let game = boost(createGame(8), 95);
  while (game.turn < 15) game = decide(game, getDecision(game).options[1].id);
  game = { ...game, stats: { ...game.stats, seats: 200 } };
  game = passReform(game, 'research');
  const project = game.projects.find(item => item.name === 'Pacto por la ciencia');
  assert.equal(project.due, 18);
  game = decide(game, getDecision(game).options[1].id);
  assert.equal(game.status, 'won');
  assert.equal(game.projects.find(item => item.id === project.id).status, 'pending');
  game = nextTerm(game);
  assert.equal(game.projects.find(item => item.id === project.id).due, 18);
  game = decide(game, getDecision(game).options[1].id);
  assert.equal(game.projects.find(item => item.id === project.id).status, 'pending');
  game = decide(game, getDecision(game).options[1].id);
  assert.equal(game.projects.find(item => item.id === project.id).completedAt, 18);
  const loaded = loadGame(JSON.stringify(game));
  assert.deepEqual(loaded, game);
  game = decide(loaded, getDecision(loaded).options[1].id);
  assert.equal(game.history.flatMap(item => item.events).filter(text => text === project.text).length, 1);
});

test('migra una partida real v1 sin alterar su progreso ni aplicar sus efectos pendientes', () => {
  const raw = readFileSync(new URL('./fixtures/v1-game.json', import.meta.url), 'utf8');
  const legacy = JSON.parse(raw);
  const migrated = loadGame(raw);
  assert.equal(migrated.simulationSince, legacy.elapsed);
  for (const key of ['stats', 'seed', 'deck', 'turn', 'elapsed', 'history', 'timeline', 'reforms', 'election']) {
    assert.deepEqual(migrated[key], legacy[key], key);
  }
  assert.equal(migrated.ownSeats, 178);
  assert.equal(migrated.stats.seats, 174);
  assert.equal(migrated.societySince, 1);
  assert.equal(migrated.sectorsSince, 1);
  assert.equal(migrated.sectors.agriculture, 100);
  assert.equal(gridRisk(migrated), gridRisk(createGame(8)));
  assert.equal(migrated.groups.low.approval, legacy.stats.approval);
  assert.equal(migrated.projects[0].due, legacy.pending[0].due);
  assert.deepEqual(migrated.projects[0].effects, legacy.pending[0].effects);
  assert.equal(migrated.projects[0].status, 'pending');
  assert.equal('pending' in migrated, false);
  assert.deepEqual(loadGame(JSON.stringify(migrated)), migrated);
  let continued = migrated;
  while (continued.elapsed < migrated.projects[0].due) continued = decide(continued, getDecision(continued).options[1].id);
  assert.equal(continued.projects[0].status, 'completed');
  assert.deepEqual(JSON.parse(raw), legacy);
});

test('las gráficas respetan la legislatura actual y las últimas dos, tres o todas', () => {
  let game = boost(createGame(2), 95);
  for (let term = 1; term <= 3; term++) {
    while (game.status === 'playing') game = decide(game, getDecision(game).options[1].id);
    assert.equal(game.status, 'won');
    game = boost(nextTerm(game), 95);
  }
  assert.equal(game.term, 4);
  for (const metric of Object.keys(METRICS)) {
    for (const [scope, start, count] of [['current', 48, 1], [2, 32, 17], ['3', 16, 33], ['all', 0, 49]]) {
      const series = getChartData(game, metric, scope);
      assert.equal(series.start, start);
      assert.equal(series.end, 48);
      assert.equal(series.points.length, count);
      assert.equal(series.points[0].turn, start);
      assert.equal(series.points.at(-1).stats[metric], game.timeline.at(-1).stats[metric]);
    }
  }
  const first = createGame(2);
  assert.equal(getChartData(first, 'debt', 3).start, 0);
  assert.equal(getChartData(first, 'debt', 'all').points.length, 1);
  assert.throws(() => getChartData(first, 'toString'), /Indicador histórico desconocido/);
});

test('la proyección de deuda aplica la economía y los proyectos sin avanzar la partida', () => {
  const start = createGame(2);
  const game = { ...start, stats: { ...start.stats, growth: 0, services: 70, debt: 100 } };
  const snapshot = JSON.stringify(game);
  const projection = debtProjection(game);
  assert.equal(projection.currentEnd, 16);
  assert.equal(projection.nextEnd, 32);
  assert.equal(projection.points[0].debt, 100);
  assert.ok(projection.points[16].debt > projection.points[0].debt);
  assert.ok(projection.points[32].debt > projection.points[16].debt);
  assert.equal(JSON.stringify(game), snapshot);
  for (const growth of [-2, 0, 2]) {
    const result = debtProjection({ ...game, stats: { ...game.stats, growth } });
    assert.ok(result.points.every(p => Number.isFinite(p.debt)));
    if (growth < 0) assert.ok(result.points.at(-1).debt > projection.points.at(-1).debt);
    if (growth > 0) assert.ok(result.points.at(-1).debt < projection.points.at(-1).debt);
  }
  const end = { ...game, turn: 16, elapsed: 16 };
  assert.equal(debtProjection(end).points.length, 17);
  const project = { id: 'future', due: 18, status: 'pending', effects: { debt: -2 }, text: 'Ahorro', started: 15 };
  const pending = debtProjection({ ...end, projects: [project] });
  const noProject = debtProjection(end);
  assert.equal(pending.points[1].debt, noProject.points[1].debt);
  assert.ok(pending.points[2].debt < noProject.points[2].debt);
  assert.ok(pending.points[3].debt < noProject.points[3].debt);
});

test('la proyección conserva el mismo redondeo que un trimestre real', () => {
  const start = createGame(2);
  const state = { ...start, stats: { ...start.stats, growth: 0, services: 60, debt: 100.8 },
    deck: ['justice', ...start.deck.filter(id => id !== 'justice')].slice(0, 16) };
  // La medida cambia confianza, apoyos y aprobación, pero no deuda, servicios ni crecimiento.
  assert.equal(debtProjection(state).points[1].debt, decide(state, 'justice-pact').stats.debt);
});

test('un pacto de abstención permite gobernar en minoría y solo se paga tras ganar la investidura', () => {
  let game = boost(createGame(81), 44);
  const ownSeats = game.ownSeats;
  const amended = passReform(game, 'transparency');
  assert.equal(amended.ownSeats, ownSeats);
  while (game.status === 'playing') game = decide(boost(game, 44), getDecision(game).options[1].id);
  assert.equal(game.status, 'investiture');
  const chamber = getParliament(game);
  const agreed = setInvestitureVote(game, 'pp', 'abstain');
  assert.deepEqual(agreed.budget, game.budget);
  assert.equal(agreed.stats.debt, game.stats.debt);
  const snapshot = JSON.stringify(agreed);
  const won = resolveInvestiture(agreed);
  assert.equal(won.status, 'won');
  assert.equal(won.election.investiture.round, 2);
  assert.ok(won.election.investiture.abstain > 0);
  assert.deepEqual(getParliament(won), chamber);
  assert.ok(won.budget.infrastructure > game.budget.infrastructure);
  assert.ok(won.stats.debt > game.stats.debt);
  assert.ok(won.history.at(-1).events.some(event => event.includes('Concesiones de investidura')));
  assert.equal(JSON.stringify(agreed), snapshot);
  assert.deepEqual(loadGame(JSON.stringify(won)), won);
  for (const [debt, charge] of [[219.9, .1], [220, 0]]) {
    const atLimit = { ...agreed, stats: { ...agreed.stats, debt } };
    assert.equal(getInvestiturePlan(atLimit).debt, charge);
    const resolved = resolveInvestiture(atLimit);
    assert.equal(resolved.stats.debt, 220);
    assert.ok(resolved.budget.infrastructure > atLimit.budget.infrastructure);
  }
  const next = nextTerm(won);
  assert.equal(next.stats.seats, won.election.seats);
  assert.equal(next.stats.debt, won.stats.debt);
  assert.deepEqual(next.budget, won.budget);
  assert.equal(next.ownSeats, won.election.seats);
  assert.throws(() => passReform(next, 'research'), /mayoría/i);
  const continued = decide(next, getDecision(next).options[1].id);
  assert.equal(getChartData(continued, 'seats').points[0].stats.seats, won.election.seats);
  assert.equal(won.timeline.at(-1).stats.seats, won.stats.seats);
  const legacy = loadGame(JSON.stringify({ ...next, timeline: won.timeline }));
  assert.equal(getChartData(legacy, 'seats').points[0].stats.seats, won.election.seats);
});

test('las elecciones cambian el reparto rival y la investidura usa esa misma cámara guardada', () => {
  const first = createGame(81);
  assert.deepEqual(getParliament(first), allocateParliament(first.ownSeats));
  let game = first;
  while (game.status === 'playing') {
    game = decide(boost(game, 44), getDecision(game).options[1].id);
  }
  assert.equal(game.status, 'investiture');
  const elected = getParliament(game);
  assert.notDeepEqual(elected, allocateParliament(game.ownSeats));
  game = setInvestitureVote(game, 'pp', 'abstain');
  const won = resolveInvestiture(game);
  assert.equal(won.election.investiture.abstain, elected.find(p => p.id === 'pp').seats);
  assert.deepEqual(getParliament(loadGame(JSON.stringify(won))), elected);
  assert.equal(loadGame(JSON.stringify({ ...won, opposition: { ...won.opposition, weights: { ...won.opposition.weights, pp: 0 } } })), null);
  const next = nextTerm(won);
  const after = decide(next, getDecision(next).options[0].id);
  assert.deepEqual(getParliament(after), elected);
});

test('las preguntas de 12 y 16 años no reaparecen antes y sí vuelven al vencer el plazo', () => {
  let game = boost(createGame(42), 95);
  const previous = new Map();
  const recurring = new Map();
  for (let term = 1; term <= 5; term++) {
    while (game.status === 'playing') {
      const decision = getDecision(game);
      if (previous.has(decision.id) && decision.repeatYears) {
        assert.ok(game.elapsed + 1 - previous.get(decision.id) >= decision.repeatYears * 4, decision.id);
        recurring.set(decision.repeatYears, true);
      }
      previous.set(decision.id, game.elapsed + 1);
      game = decide(boost(game, 95), decision.options[1].id);
    }
    assert.ok(loadGame(JSON.stringify(game)));
    if (term < 5) game = boost(nextTerm(game), 95);
  }
  assert.equal(recurring.get(12), true);
  assert.equal(recurring.get(16), true);
});

test('se guarda una negociación pendiente y se rechazan votos o resultados electorales imposibles', () => {
  let game = boost(createGame(81), 30);
  while (game.status === 'playing') game = decide(boost(game, 30), getDecision(game).options[1].id);
  game = setInvestitureVote(game, 'pp', 'abstain');
  assert.deepEqual(loadGame(JSON.stringify(game)), game);
  assert.throws(() => setInvestitureVote(game, 'psoe', 'yes'), /margen/i);
  const committedBudget = Object.fromEntries(Object.keys(game.budget).map(id => [id, id === 'infrastructure' ? 100 : 0]));
  const noBudgetRoom = { ...game, budget: committedBudget, election: { ...game.election, votes: {} } };
  assert.throws(() => setInvestitureVote(noBudgetRoom, 'pp', 'abstain'), /margen/i);
  const reset = setInvestitureVote(game, 'pp', 'no');
  assert.deepEqual(reset.election.votes, {});
  const failed = resolveInvestiture(game);
  assert.equal(failed.status, 'lost');
  assert.deepEqual(failed.budget, game.budget);
  assert.equal(failed.stats.debt, game.stats.debt);
  const freeVotes = Object.fromEntries(getParliament(game).filter(party => party.id !== 'player').map(party => [party.id, 'abstain']));
  const overspent = { ...game, election: { ...game.election, votes: freeVotes } };
  assert.equal(loadGame(JSON.stringify(overspent)), null);
  const migrated = loadGame(JSON.stringify({ ...overspent, version: 4 }));
  assert.deepEqual(migrated.election.votes, {});
  assert.deepEqual(migrated.stats, game.stats);
  assert.deepEqual(migrated.budget, game.budget);
  assert.equal(migrated.status, 'investiture');
  const badVote = structuredClone(game);
  badVote.election.votes.pp = 'unknown';
  assert.equal(loadGame(JSON.stringify(badVote)), null);
  const badResult = structuredClone(game);
  badResult.election.won = true;
  badResult.status = 'won';
  assert.equal(loadGame(JSON.stringify(badResult)), null);
  assert.throws(() => setInvestitureVote(game, 'imaginary', 'yes'), /inválido/);
});

test('presupuesto, perfil e infraestructura sobreviven al guardado sin duplicar decisiones', () => {
  const start = createGame(9);
  const game = decide(start, 'housing-public');
  assert.ok(game.budget.housing > start.budget.housing);
  assert.equal(game.policyLog.length, 1);
  assert.equal(game.history[0].decisionId, 'housing');
  assert.ok(game.projects[0].infrastructure.locations.includes('madrid'));
  assert.deepEqual(loadGame(JSON.stringify(game)), game);
  const badLocation = structuredClone(game);
  badLocation.projects[0].infrastructure.locations = ['invented'];
  assert.equal(loadGame(JSON.stringify(badLocation)), null);
  const badBudget = structuredClone(game);
  badBudget.budget.health = -5;
  assert.equal(loadGame(JSON.stringify(badBudget)), null);
  const badVote = structuredClone(game);
  badVote.policyLog[0].ideology.economic = Infinity;
  assert.equal(loadGame(JSON.stringify(badVote)), null);
});

test('la migración conserva un resultado electoral y permite reanudar la reelección', () => {
  let game = boost(createGame(3), 95);
  while (game.status === 'playing') game = decide(game, getDecision(game).options[1].id);
  const { groups, societySince, projects, sectors, sectorsSince, opposition, ...legacy } = game;
  legacy.version = 1;
  legacy.pending = projects.filter(item => item.status === 'pending').map(({ due, effects, text }) => ({ due, effects, text }));
  const restored = loadGame(JSON.stringify(legacy));
  assert.deepEqual(restored.election, game.election);
  assert.equal(nextTerm(restored).term, 2);
  const next = nextTerm(restored);
  const { ownSeats, sectors: oldSectors, sectorsSince: oldSectorsSince, opposition: oldOpposition, ...previous } = next;
  const legacyNext = { ...previous, version: 2, stats: { ...next.stats, seats: next.stats.seats - 5 } };
  const migratedNext = loadGame(JSON.stringify(legacyNext));
  assert.equal(migratedNext.ownSeats, game.election.seats);
  assert.equal(migratedNext.stats.seats, next.stats.seats - 5);
});

test('el empleo mejora IRPF y cotizaciones sin contar esos ingresos como crecimiento', () => {
  const stats = { ...createGame(9).stats, growth: 0 };
  const lowEmployment = growthImpact({ ...stats, unemployment: 20 });
  const highEmployment = growthImpact({ ...stats, unemployment: 5 });
  assert.ok(highEmployment.irpfGDP > lowEmployment.irpfGDP);
  assert.ok(highEmployment.contributionsGDP > lowEmployment.contributionsGDP);
  assert.ok(highEmployment.debtTotal < lowEmployment.debtTotal);
  assert.equal(highEmployment.debtGrowth, lowEmployment.debtGrowth);
});

test('la jubilación del baby boom eleva la presión sobre el gasto con el mismo empleo', () => {
  const stats = createGame(9).stats;
  const now = demographicOutlook(0, stats.unemployment);
  const future = demographicOutlook(48, stats.unemployment);
  assert.ok(future.pensioners > now.pensioners);
  assert.ok(future.ratio < now.ratio);
  assert.ok(growthImpact(stats, 48).debtPensions > growthImpact(stats).debtPensions);
});

test('los intereses reservan presupuesto y una deuda mayor deja menos para sanidad', () => {
  const { budget } = createGame(9);
  const low = budgetWithInterest(budget, 70);
  const high = budgetWithInterest(budget, 150);
  for (const distribution of [low, high]) {
    assert.equal(Math.round(Object.values(distribution).reduce((sum, share) => sum + share, 0) * 10), 1000);
  }
  assert.ok(high.interest > low.interest && low.interest > 0);
  assert.ok(high.health < low.health && low.health < budget.health);
});

test('la deuda deteriora servicios cada trimestre; proteger servicios amortigua la pérdida', () => {
  const start = withDecision(createGame(5), 'justice');
  const neutral = { ...start, stats: { ...start.stats, growth: 0, services: 60, debt: 60 } };
  const burdened = { ...neutral, stats: { ...neutral.stats, debt: 160 } };
  const protectedBudget = { ...burdened.budget, health: 25, administration: 5 };
  const steady = decide(neutral, 'justice-pact');
  const worse = decide(burdened, 'justice-pact');
  const protectedServices = decide({ ...burdened, budget: protectedBudget }, 'justice-pact');
  assert.equal(steady.stats.services, 60);
  assert.ok(worse.stats.services < steady.stats.services);
  assert.ok(worse.groups.low.security < steady.groups.low.security);
  assert.equal(protectedServices.stats.services, steady.stats.services);
  assert.equal(debtProjection(burdened).points[1].debt, worse.stats.debt);
});

test('la inflación reduce el poder de compra y la seguridad cuando el ingreso no le sigue el ritmo', () => {
  const start = withDecision(createGame(5), 'justice');
  const state = { ...start, stats: { ...start.stats, growth: 0 } };
  const next = decide(state, 'justice-pact');
  assert.ok(priceLevel(48) > 1.2);
  assert.ok(1500 / priceLevel(48) < 1250);
  assert.ok(next.groups.low.income / priceLevel(1) < state.groups.low.income);
  assert.ok(next.groups.low.security < state.groups.low.security);
});

test('un presupuesto vuelve cada legislatura, las preguntas ordinarias no', () => {
  let game = boost(createGame(42), 95);
  while (game.status === 'playing') game = decide(boost(game, 95), getDecision(game).options[1].id);
  const second = nextTerm(game);
  assert.equal(second.deck.filter(id => id === 'budget').length, 1);
  assert.equal(game.history.filter(item => item.decisionId === 'budget').length, 1);
  assert.ok(game.history.some(item => item.decisionId === 'electric-grid'));
  const earlier = new Set(game.history.map(item => item.decisionId));
  assert.deepEqual(second.deck.filter(id => earlier.has(id)), ['budget']);
});

test('el exceso de deuda, no el 120 % exacto, abre un caso adicional durante el mandato', () => {
  let state = createGame(31);
  while (state.turn < 5) state = decide(state, getDecision(state).options[1].id);
  const exact = { ...state, stats: { ...state.stats, debt: 120 } };
  const over = { ...state, stats: { ...state.stats, debt: 120.1 } };
  assert.ok(!getDecision(exact).debtRelief);
  const opportunity = getDecision(over);
  assert.ok(opportunity.debtRelief);
  const saving = opportunity.options.find(item => item.effects.debt < 0);
  const next = decide(over, saving.id);
  assert.equal(next.history.at(-1).decisionId, opportunity.id);
  assert.ok(next.stats.debt < over.stats.debt);
  assert.deepEqual(loadGame(JSON.stringify(next)), next);
});

test('una medida madura a medio y largo plazo sin volver a cargar su coste', () => {
  const start = createGame(8);
  const first = decide(start, 'housing-public');
  const deadlines = first.projects.filter(item => item.phase).map(item => item.due);
  assert.deepEqual(deadlines, [5, 9]);
  let game = loadGame(JSON.stringify(first));
  while (game.elapsed < 9) game = decide(game, getDecision(game).options[1].id);
  const longer = game.projects.filter(item => item.started === 1 && item.phase);
  assert.ok(longer.every(item => item.completedAt === item.due && !item.effects.debt));
  assert.ok(longer.reduce((sum, item) => sum + (item.effects.cohesion || 0), 0) > first.history[0].breakdown.policy.cohesion);
});

test('al cabo de dos legislaturas una manifestación denuncia el problema más grave', () => {
  let game = boost(createGame(9), 95);
  while (game.elapsed < 31) {
    if (game.status === 'won') game = nextTerm(game);
    game = decide(boost(game, 95), getDecision(game).options[1].id);
  }
  const groups = Object.fromEntries(Object.keys(game.groups).map(id => [id, { approval: 0, income: 0, security: 0 }]));
  const householdRecovery = {
    id: 'household-recovery', started: 31, due: 32, name: 'Recuperación de hogares', text: 'Las ayudas se hacen efectivas.',
    effects: {}, groupEffects: Object.fromEntries(Object.keys(groups).map(id => [id, { approval: 80, income: 5000, security: 80 }])),
    status: 'pending', completedAt: null,
  };
  const stressed = { ...game, groups, projects: [householdRecovery], lastProtest: 0,
    stats: { ...game.stats, approval: 0, debt: 30, services: 99, cohesion: 99, climate: 99, unemployment: 32 } };
  const next = decide(stressed, getDecision(stressed).options[1].id);
  assert.equal(next.lastProtest, 32);
  assert.ok(next.history.at(-1).events.some(item => /^Manifestación por desempleo:/.test(item)));
  assert.equal(loadGame(JSON.stringify(next)).lastProtest, 32);
});

test('el mismo avance de la construcción suma crecimiento aunque madure en tres trimestres', () => {
  const first = createGame(18);
  const agenda = ['justice', 'pensions', 'territorial'];
  const deck = [...agenda, ...first.deck.filter(id => !agenda.includes(id))].slice(0, 16);
  const finish = parts => {
    const projects = parts.map(([due, change]) => ({
      id: `construction-${due}`, started: 0, due, name: 'Construcción', text: 'Entran en servicio las obras.',
      status: 'pending', completedAt: null, effects: {}, sectorEffects: { construction: change },
    }));
    let game = { ...first, deck, projects };
    while (game.elapsed < 3) {
      const option = getDecision(game).options.find(item => !item.sectorEffects && !item.delayed?.sectorEffects);
      game = decide(game, option.id);
    }
    return game;
  };
  const control = finish([]);
  const atOnce = finish([[3, 3]]);
  const phased = finish([[1, .9], [2, 1.2], [3, .9]]);
  assert.ok(atOnce.stats.growth > control.stats.growth);
  assert.equal(phased.sectors.construction, atOnce.sectors.construction);
  assert.equal(phased.stats.growth, atOnce.stats.growth);
});

test('la subida de cotizaciones baja la renta al firmar y aumenta ingresos al madurar, también al cargar', () => {
  const first = withDecision(createGame(12), 'retirement-transition');
  const start = { ...first, stats: { ...first.stats, growth: 0 } };
  const signed = decide(start, 'retirement-contributions');
  assert.ok(signed.groups.low.income < start.groups.low.income);
  const maturity = signed.projects.find(item => item.contributionPoints > 0).due;
  let game = loadGame(JSON.stringify(signed));
  while (game.elapsed < maturity) game = decide(game, getDecision(game).options[1].id);
  const employmentOnly = growthImpact({ ...game.stats, growth: 0 }, game.elapsed);
  assert.ok(game.history.at(-1).growthReport.contributionsGDP > employmentOnly.contributionsGDP);
  assert.equal(loadGame(JSON.stringify(game)).contributionPoints, game.contributionPoints);
});

test('el gasto relativo en defensa modifica la disuasión y la negociación', () => {
  const game = createGame(13);
  const low = { ...game, budget: { ...game.budget, defense: 0, administration: game.budget.administration + 5 } };
  const high = { ...game, budget: { ...game.budget, defense: 10, administration: game.budget.administration - 5 } };
  const underfunded = foreignOutlook(decide(low, 'housing-public'));
  const reinforced = foreignOutlook(decide(high, 'housing-public'));
  assert.ok(underfunded.risk > reinforced.risk);
  assert.ok(underfunded.leverage < reinforced.leverage);
});
