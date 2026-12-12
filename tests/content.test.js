import test from 'node:test';
import assert from 'node:assert/strict';
import { DECISIONS, REFORMS, EVENTS, METRICS } from '../src/content.js';

const options = DECISIONS.flatMap(decision => decision.options);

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
