import test from 'node:test';
import assert from 'node:assert/strict';
import { authorizeCovertCampaign, covertCampaignOffer, createGame, decide, electionForecast, getDecision, loadGame, nextTerm } from '../src/engine.js';

const headline = 'Filtración: «La factura de la campaña sucia».';
const leaks = game => game.history.flatMap(item => item.events.filter(event => event.startsWith(headline)));
const forecastWithoutCampaign = game => electionForecast({ stats: game.stats });

function advance(game, until = game.elapsed + 1) {
  while (game.elapsed < until) game = decide(game, getDecision(game).options[0].id);
  return game;
}

function reload(game) {
  const raw = JSON.stringify(game);
  const loaded = loadGame(raw);
  assert.deepEqual(loaded, JSON.parse(raw));
  return loaded;
}

function findOutcome(start, due, exposed) {
  for (let seed = 1; seed <= 64; seed++) {
    const authorized = authorizeCovertCampaign(advance(createGame(seed), start));
    const before = advance(authorized, due - 1);
    const after = advance(before);
    if (leaks(after).length === Number(exposed)) return { authorized, before, after };
  }
  assert.fail(`No se encontró el resultado esperado para el gasto autorizado al cierre del trimestre ${start}`);
}

test('la operación se financia con deuda y sube el pronóstico sin consumir la decisión ni mover la cámara', () => {
  const game = createGame(12);
  const started = authorizeCovertCampaign(game);
  assert.equal(started.stats.debt, 106.4);
  assert.equal(game.stats.debt, 105.2);
  assert.equal(started.timeline.at(-1).stats.debt, started.stats.debt);
  assert.equal(started.stats.approval, game.stats.approval);
  assert.equal(started.stats.trust, game.stats.trust);
  assert.equal(started.stats.seats, game.stats.seats);
  assert.equal(started.ownSeats, game.ownSeats);
  assert.equal(started.elapsed, game.elapsed);
  assert.equal(getDecision(started).id, getDecision(game).id);
  assert.equal(started.reformUsed, false);
  assert.equal(electionForecast(started).vote, electionForecast(game).vote + 3);
  assert.deepEqual(reload(started).history, game.history);
  assert.throws(() => authorizeCovertCampaign(started), /operación en marcha/i);
});

test('la deuda sin margen impide autorizar incluso cuando la operación aún no se ha usado', () => {
  const game = createGame(2);
  const insufficient = { ...game, stats: { ...game.stats, debt: 218.9 } };
  assert.throws(() => authorizeCovertCampaign(insufficient), /deuda/i);
  const exact = { ...game, stats: { ...game.stats, debt: 218.8 } };
  assert.equal(authorizeCovertCampaign(exact).stats.debt, 220);
});

test('la ventaja caduca y el coste y el riesgo crecen cuando vuelves a autorizar', () => {
  const { authorized, after } = findOutcome(0, 2, false);
  const early = advance(authorized, 3);
  assert.ok(Math.abs(electionForecast(early).vote - forecastWithoutCampaign(early).vote - 3) < .001);
  const expired = reload(advance(after, 4));
  assert.deepEqual(electionForecast(expired), forecastWithoutCampaign(expired));
  const initial = covertCampaignOffer(createGame(8));
  const later = covertCampaignOffer(expired);
  assert.ok(later.cost > initial.cost && later.chance > initial.chance && later.bonus < initial.bonus);
  const repeated = authorizeCovertCampaign(expired);
  assert.equal(repeated.stats.debt, Math.round((expired.stats.debt + 1.8) * 10) / 10);
  assert.ok(Math.abs(electionForecast(repeated).vote - forecastWithoutCampaign(repeated).vote - 1.5) < .001);
  assert.equal(leaks(expired).length, 0, 'un expediente que no se filtra no aparece en el legado');
});

test('el riesgo creciente cambia el resultado de una misma tirada', () => {
  let found = false;
  for (let seed = 1; seed <= 64 && !found; seed++) {
    const game = advance(createGame(seed), 4);
    const first = advance(authorizeCovertCampaign(game), 6);
    const used = reload({ ...game, covertCampaign: { uses: 1, started: 0, exposed: false } });
    const second = advance(authorizeCovertCampaign(used), 6);
    found = !leaks(first).length && leaks(second).length === 1;
  }
  assert.ok(found, 'una tirada que salva el primer uso puede destapar el segundo');
});

test('al destaparse se pierde el margen y el legado registra un golpe único a los tres indicadores', () => {
  const { before, after } = findOutcome(0, 2, true);
  assert.equal(leaks(before).length, 0);
  const reloaded = advance(reload(before));
  assert.deepEqual(reloaded, after);
  assert.deepEqual(after.history.at(-1).breakdown.event, { approval: -9, cohesion: -6, trust: -12 });
  assert.deepEqual(electionForecast(after), forecastWithoutCampaign(after));
  assert.equal(leaks(advance(reload(after), 4)).length, 1);
  const lowTrust = { ...before, stats: { ...before.stats, trust: 30 } };
  assert.deepEqual(advance(lowTrust).history.at(-1).breakdown.event, { approval: -13.5, cohesion: -9, trust: -18 });
});

test('una revisión pendiente no destapa la operación en un turno de oposición', () => {
  const { before } = findOutcome(0, 2, true);
  const after = advance(reload({ ...before, mode: 'hard', inOpposition: true }));
  assert.equal(leaks(after).length, 0);
  assert.equal(after.covertCampaign.exposed, false);
  assert.ok(after.history.at(-1).ballot);
});

test('la misma filtración es más grave en los dos últimos trimestres', () => {
  const { before } = findOutcome(13, 15, true);
  const campaign = advance({ ...before, stats: { ...before.stats, approval: 80, trust: 80, cohesion: 80 } });
  assert.deepEqual(campaign.history.at(-1).breakdown.event, { approval: -13.5, cohesion: -9, trust: -18 });
  assert.match(leaks(campaign)[0], /plena campaña/);
});

test('la última autorización puede dar ventaja en las urnas o destaparse antes del recuento', () => {
  for (const exposed of [false, true]) {
    const { before, after } = findOutcome(15, 16, exposed);
    const forecast = forecastWithoutCampaign(after).vote;
    assert.equal(after.election.vote, exposed ? forecast : Math.round((forecast + 3) * 10) / 10);
    assert.equal(electionForecast(after).vote, forecast);
    assert.equal(covertCampaignOffer(after), null);
    assert.throws(() => authorizeCovertCampaign(after), /mandato ha terminado/i);
    const events = after.history.at(-1).events;
    if (exposed) assert.ok(events.findIndex(text => text.startsWith(headline)) < events.findIndex(text => text.startsWith('Elecciones:')));
    assert.deepEqual(advance(reload(before)).election, reload(after).election);
  }
});

test('una reelección no borra el precio del siguiente uso ni conserva el margen anterior', () => {
  const game = advance(createGame(12), 15);
  const groups = Object.fromEntries(Object.entries(game.groups).map(([id, group]) => [id, { ...group, approval: 87 }]));
  const ready = { ...game, groups, stats: { ...game.stats, approval: 87, trust: 87, cohesion: 87 } };
  const elected = advance(authorizeCovertCampaign(ready));
  const next = reload(nextTerm(elected));
  assert.equal(covertCampaignOffer(next).cost, 1.8);
  assert.deepEqual(electionForecast(next), forecastWithoutCampaign(next));
});

test('un guardado no permite un expediente marcado como destapado antes de su revisión', () => {
  const game = createGame(4);
  assert.ok(loadGame(JSON.stringify(game)), 'los guardados sin operación siguen siendo válidos');
  for (const covertCampaign of [null, { uses: 1, started: 0, exposed: true }, { uses: 2, started: 0, exposed: false }, { uses: 1, started: 1, exposed: false }]) {
    assert.equal(loadGame(JSON.stringify({ ...game, covertCampaign })), null);
  }
});
