import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/engine.js';
import { allocateParliament } from '../src/politics.js';
import { hemicycle, debtChart, governmentMap } from '../src/charts.js';

test('el hemiciclo dibuja un punto por diputado con la cuota blanca exacta', () => {
  for (const own of [0, 1, 175, 176, 349, 350]) {
    const svg = hemicycle(allocateParliament(own));
    assert.equal((svg.match(/<circle /g) || []).length, 350);
    assert.equal((svg.match(/data-party="player"/g) || []).length, own);
    assert.equal((svg.match(/fill="#ffffff"/g) || []).length, own);
    assert.doesNotMatch(svg, /NaN|undefined/);
  }
});

test('la gráfica proyecta la deuda real en ambos cierres y no confunde el presente con el futuro', () => {
  const state = createGame(2);
  state.stats = { ...state.stats, growth: 0, services: 70, debt: 100 };
  const chart = debtChart(state);
  assert.match(chart, /108 %/);
  assert.match(chart, /116 %/);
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
