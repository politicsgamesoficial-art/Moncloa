import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, decide, debtProjection } from '../src/engine.js';
import { allocateParliament } from '../src/politics.js';
import { hemicycle, debtChart, governmentMap, historicalChart } from '../src/charts.js';

test('cada histórico presenta las muestras y unidades de la cifra elegida', () => {
  const game = decide(createGame(42), 'housing-public');
  const cohesion = historicalChart(game, 'cohesion', 'all');
  assert.match(cohesion, /Cohesión social \(\/100\)/);
  assert.ok(cohesion.includes(`<tr><td>0</td><td>55</td></tr><tr><td>1</td><td>${game.stats.cohesion.toLocaleString('es-ES')}</td></tr>`));
  const support = historicalChart(game, 'seats', 'all');
  assert.match(support, /Apoyo parlamentario \(escaños\)/);
  assert.match(support, /<tr><td>0<\/td><td>178<\/td><\/tr><tr><td>1<\/td><td>176<\/td><\/tr>/);
});

test('la gráfica de una partida nueva muestra solo el valor inicial', () => {
  const chart = historicalChart(createGame(42), 'services', 'all');
  assert.equal((chart.match(/<circle /g) || []).length, 1);
  assert.equal((chart.match(/>TRIMESTRE 0</g) || []).length, 1);
  assert.match(chart, /<tr><td>0<\/td><td>58<\/td><\/tr>/);
  assert.doesNotMatch(chart, /NaN|undefined/);
});

test('el hemiciclo dibuja un punto por diputado con la cuota marrón exacta', () => {
  for (const own of [0, 1, 175, 176, 349, 350]) {
    const svg = hemicycle(allocateParliament(own));
    assert.equal((svg.match(/<circle /g) || []).length, 350);
    assert.equal((svg.match(/data-party="player"/g) || []).length, own);
    assert.equal((svg.match(/fill="#ae7955"/g) || []).length, own);
    assert.match(svg, /Tu partido es marrón/);
    assert.doesNotMatch(svg, /NaN|undefined/);
  }
});

test('la gráfica proyecta la deuda real en ambos cierres y no confunde el presente con el futuro', () => {
  const state = createGame(2);
  state.stats = { ...state.stats, growth: 0, services: 70, debt: 100 };
  const chart = debtChart(state);
  const projection = debtProjection(state);
  for (const end of [projection.currentEnd, projection.nextEnd]) {
    const value = projection.points[end].debt.toLocaleString('es-ES', { maximumFractionDigits: 1 });
    assert.ok(chart.includes(`${value} %`));
  }
  assert.match(chart, /Cierre L1/);
  assert.match(chart, /Cierre L2/);
  assert.doesNotMatch(chart, /NaN|undefined/);
});

test('el mapa ideológico muestra el perfil de la legislatura elegida, sin inventar el pasado', () => {
  const state = createGame(2);
  assert.match(governmentMap(state, 1), /Sin políticas/);
  state.policyLog = [
    { term: 1, ideology: { economic: -80, social: 60 } },
    { term: 2, ideology: { economic: 100, social: -100 } },
  ];
  assert.match(governmentMap(state, 1), /cx="108" cy="100"/);
  assert.match(governmentMap(state, 2), /cx="315" cy="260"/);
});
