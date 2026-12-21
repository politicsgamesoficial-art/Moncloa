import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame, nameGovernment, getDecision, getParliament, decide, passReform, nextTerm, electionForecast, loadGame, growthImpact, getChartData, debtProjection, setInvestitureVote, resolveInvestiture } from '../src/engine.js';
import { allocateParliament, tallyInvestiture } from '../src/politics.js';
import { METRICS, REFORMS, DECISIONS } from '../src/content.js';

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
  assert.equal(start.sectors.technology, 100);
  assert.ok(next.sectors.technology > start.sectors.technology);
  assert.ok(next.history[0].breakdown.policy.growth > option.effects.growth);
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
  assert.equal(game.projects.filter(item => item.status === 'pending').length, 1);
  const due = game.projects[0].due;
  const notice = game.projects[0].text;
  while (game.elapsed < due) game = decide(game, getDecision(game).options[1].id);
  assert.equal(game.projects[0].status, 'completed');
  assert.equal(game.projects[0].completedAt, due);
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

test('el guardado conserva efectos pendientes, reformas y decisiones sin volver a aplicarlos', () => {
  let game = passReform(createGame(33), 'transparency');
  game = decide(game, 'housing-public');
  const restored = loadGame(JSON.stringify(game));
  assert.deepEqual(restored, game);
  const option = getDecision(game).options[1].id;
  assert.deepEqual(decide(restored, option), decide(game, option));
});

test('guarda la identidad del partido y la conserva al ganar otra legislatura', () => {
  const identity = { partyName: 'Unión del Río', presidentName: 'Inés O’Connor', partyInitials: 'UÑ-27', partyLogo: 'bridge' };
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
    assert.equal(result.debtBase, .35);
    assert.equal(result.debtServices, 0);
    assert.ok(Math.abs(result.debtTotal - (.35 + debtGrowth)) < 1e-10);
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
  assert.equal(migrated.version, 3);
  for (const key of ['stats', 'seed', 'deck', 'turn', 'elapsed', 'history', 'timeline', 'reforms', 'election']) {
    assert.deepEqual(migrated[key], legacy[key], key);
  }
  assert.equal(migrated.ownSeats, 178);
  assert.equal(migrated.stats.seats, 174);
  assert.equal(migrated.societySince, 1);
  assert.equal(migrated.sectorsSince, 1);
  assert.equal(migrated.sectors.agriculture, 100);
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
  assert.equal(projection.points[16].debt, 108);
  assert.equal(projection.points[32].debt, 116);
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
  assert.equal(pending.points[2].debt, 99);
  assert.equal(pending.points[3].debt, 99.5);
});

test('la proyección conserva el mismo redondeo que un trimestre real', () => {
  const start = createGame(2);
  const state = { ...start, stats: { ...start.stats, growth: 0, services: 60, debt: 100.8 },
    deck: ['justice', ...start.deck.filter(id => id !== 'justice')].slice(0, 16) };
  // La medida cambia confianza, apoyos y aprobación, pero no deuda, servicios ni crecimiento.
  assert.equal(debtProjection(state).points[1].debt, decide(state, 'justice-pact').stats.debt);
});

test('la cámara propia no cambia por pactos y la investidura permite un gobierno en minoría', () => {
  let game = boost(createGame(81), 30);
  const ownSeats = game.ownSeats;
  const amended = passReform(game, 'transparency');
  assert.equal(amended.ownSeats, ownSeats);
  while (game.status === 'playing') game = decide(boost(game, 30), getDecision(game).options[1].id);
  assert.equal(game.status, 'investiture');
  assert.ok(game.election.seats < 176);
  const chamber = getParliament(game);
  for (const party of chamber.filter(p => p.id !== 'player')) game = setInvestitureVote(game, party.id, 'abstain');
  const snapshot = JSON.stringify(game);
  assert.equal(tallyInvestiture(chamber, game.election.votes).round, 2);
  const won = resolveInvestiture(game);
  assert.equal(won.status, 'won');
  assert.equal(won.election.investiture.round, 2);
  assert.equal(JSON.stringify(game), snapshot);
  assert.deepEqual(loadGame(JSON.stringify(won)), won);
  const next = nextTerm(won);
  assert.equal(next.stats.seats, won.election.seats);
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
    game = decide(boost(game, 29), getDecision(game).options[1].id);
  }
  assert.equal(game.status, 'investiture');
  const elected = getParliament(game);
  assert.notDeepEqual(elected, allocateParliament(game.ownSeats));
  for (const party of elected) {
    if (party.id !== 'player') game = setInvestitureVote(game, party.id, party.id === 'pp' ? 'yes' : 'abstain');
  }
  const won = resolveInvestiture(game);
  assert.equal(won.election.investiture.yes, game.ownSeats + elected.find(p => p.id === 'pp').seats);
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
