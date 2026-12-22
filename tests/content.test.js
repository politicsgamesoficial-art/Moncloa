import test from 'node:test';
import assert from 'node:assert/strict';
import { DECISIONS, REFORMS, EVENTS, METRICS } from '../src/content.js';

const options = DECISIONS.flatMap(decision => decision.options);

test('la red distingue obras tardías, ayudas industriales y gestión de demanda', () => {
  const grid = DECISIONS.find(decision => decision.id === 'electric-grid');
  const get = id => grid.options.find(item => item.id === id);
  const investment = get('grid-invest');
  const aid = get('grid-industry-aid');
  const market = get('grid-market');
  const demand = get('grid-demand');
  assert.ok(investment.infrastructure && investment.delayed?.sectorEffects?.energy > 0);
  assert.ok(investment.effects.debt > 0 && investment.delayed.turns > 0);
  assert.ok(!aid.infrastructure && aid.effects.debt > 0);
  assert.ok(market.effects.trust || market.effects.growth);
  assert.ok(demand.delayed?.sectorEffects?.energy > 0);
  assert.equal(new Set([investment, aid, market, demand].map(item => JSON.stringify(item.effects))).size, 4);
});

test('las decisiones extraordinarias ofrecen ahorro de deuda con costes', () => {
  const relief = DECISIONS.filter(decision => decision.debtRelief);
  assert.ok(relief.length >= 4);
  for (const decision of relief) {
    assert.ok(decision.options.some(item => item.effects.debt < 0 &&
      (item.effects.services < 0 || item.effects.approval < 0 || item.effects.growth < 0 || item.effects.unemployment > 0)));
    assert.ok(decision.options.some(item => (item.effects.debt ?? 0) >= 0));
  }
});

test('la financiación europea no elimina deuda sin coste y genera beneficios posteriores', () => {
  const europe = DECISIONS.find(decision => decision.id === 'europe');
  const reform = europe.options.find(option => option.id === 'europe-reform');
  assert.ok(reform.effects.debt > 0);
  assert.ok(reform.delayed && Object.values(reform.delayed.effects).some(value => value > 0));
  for (const option of europe.options) assert.ok((option.effects.debt ?? 0) >= 0);
  for (const event of EVENTS.filter(event => /fondos europeos/i.test(event.title))) {
    assert.ok((event.effects.debt ?? 0) >= 0);
  }
});

test('las decisiones ofrecen alternativas ideológicas distintas y consecuencias acotadas', () => {
  const ids = new Set();
  for (const decision of DECISIONS) {
    assert.ok(decision.options.length >= 4 && decision.options.length <= 7);
    assert.ok(new Set(decision.options.map(option => `${option.ideology.economic},${option.ideology.social}`)).size >= 3);
    for (const option of decision.options) {
      assert.ok(!ids.has(option.id)); ids.add(option.id);
      for (const effects of [option.effects, option.delayed?.effects].filter(Boolean)) {
        for (const [metric, value] of Object.entries(effects)) {
          assert.ok(METRICS[metric] && Number.isFinite(value));
          assert.ok(Math.abs(value) <= (METRICS[metric].max - METRICS[metric].min));
        }
      }
    }
  }
});

test('los recortes ahorran deuda con costes diferenciados y las cuentas tienen una opción con mayoría', () => {
  const cuts = ['budget', 'health', 'defense', 'technology'].map(id =>
    DECISIONS.find(decision => decision.id === id).options.find(option => option.id === `${id}-cuts`));
  for (const cut of cuts) {
    assert.ok(cut.effects.debt < 0);
    assert.ok(['services', 'approval', 'growth'].some(key => (cut.effects[key] ?? 0) < 0) || (cut.effects.unemployment ?? 0) > 0);
    assert.ok(Object.values(cut.groupEffects).some(group => group.approval < 0 || group.income < 0 || group.security < 0));
    assert.ok(cut.ideology);
  }
  assert.equal(new Set(cuts.map(cut => JSON.stringify(cut.effects))).size, 4);
  assert.notEqual(cuts[0].requiresMajority, true);
  assert.ok(cuts[1].budget.health < 0);
  assert.ok(cuts[2].budget.defense < 0);
  assert.ok(cuts[3].budget.education < 0);
  const majority = DECISIONS.find(decision => decision.id === 'budget').options.find(option => option.id === 'budget-majority');
  assert.equal(majority.requiresMajority, true);
  assert.ok(majority.effects.debt > 0 && majority.effects.services > 0);
  assert.ok(majority.ideology && majority.groupEffects);
});

test('la actividad sectorial diferencia políticas, recortes y proyectos terminados', () => {
  const byId = id => [...options, ...REFORMS].find(item => item.id === id);
  const valid = new Set(['technology', 'defense', 'agriculture', 'industry', 'tourism', 'energy', 'construction', 'transport']);
  for (const item of [...options, ...REFORMS, ...EVENTS]) {
    for (const sectorEffects of [item.sectorEffects, item.delayed?.sectorEffects].filter(Boolean)) {
      for (const [sector, delta] of Object.entries(sectorEffects)) {
        assert.ok(valid.has(sector) && Number.isFinite(delta) && delta !== 0);
      }
    }
  }
  assert.ok(byId('technology-business').sectorEffects.technology > 0);
  assert.ok(byId('technology-cuts').sectorEffects.technology < 0);
  assert.ok(byId('defense-cuts').sectorEffects.defense < 0);
  assert.ok(byId('housing-public').delayed.sectorEffects.construction > 0);
  assert.ok(byId('research').delayed.sectorEffects.technology > 0);
  assert.ok(byId('tourism-limit').sectorEffects.tourism < 0);
  assert.ok(byId('tourism-promote').sectorEffects.tourism > 0);
  assert.ok(byId('water-limits').sectorEffects.agriculture < 0);
  assert.ok(byId('rail-local').sectorEffects.transport > 0);
  assert.ok(byId('energy-renewable').delayed.sectorEffects.energy > 0);
  assert.ok(EVENTS.some(event => (event.sectorEffects?.agriculture ?? 0) < 0));
  assert.ok(EVENTS.some(event => (event.sectorEffects?.industry ?? 0) < 0));
  assert.ok(EVENTS.some(event => (event.sectorEffects?.tourism ?? 0) > 0));
});

test('perfil y obras tienen metadatos utilizables por el motor y el mapa', () => {
  const locations = new Set(['madrid', 'barcelona', 'valencia', 'seville', 'bilbao', 'zaragoza', 'malaga', 'murcia', 'valladolid', 'coruna', 'palma', 'tenerife', 'ceuta', 'melilla']);
  const sectors = new Set(['health', 'education', 'social', 'housing', 'infrastructure', 'defense', 'climate', 'administration']);
  for (const item of [...options, ...REFORMS]) {
    assert.ok(item.ideology && item.ideology.label);
    for (const axis of ['economic', 'social']) assert.ok(Number.isFinite(item.ideology[axis]) && Math.abs(item.ideology[axis]) <= 100);
    for (const [sector, delta] of Object.entries(item.budget ?? {})) assert.ok(sectors.has(sector) && Number.isFinite(delta));
    if (item.infrastructure) {
      assert.ok(item.delayed && item.infrastructure.kind && item.infrastructure.locations.length);
      for (const location of item.infrastructure.locations) assert.ok(locations.has(location));
    }
  }
  for (const years of [12, 16]) assert.ok(DECISIONS.filter(decision => decision.repeatYears === years).length >= 2);
});
