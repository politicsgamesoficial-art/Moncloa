import test from 'node:test';
import assert from 'node:assert/strict';
import { LOCATIONS, mapMarkers, mapSvg } from '../src/geography.js';

test('la posición relativa de las ciudades refleja la geografía y Canarias usa un recuadro', () => {
  assert.ok(LOCATIONS.coruna.x < LOCATIONS.barcelona.x);
  assert.ok(LOCATIONS.bilbao.y < LOCATIONS.malaga.y);
  assert.ok(LOCATIONS.valencia.x > LOCATIONS.madrid.x);
  assert.ok(LOCATIONS.palma.x > LOCATIONS.barcelona.x);
  assert.ok(LOCATIONS.ceuta.x < LOCATIONS.melilla.x);
  assert.ok(LOCATIONS.tenerife.y > LOCATIONS.malaga.y);
});

test('las obras pendientes y terminadas conservan su ubicación y se separan', () => {
  const projects = [
    { id: 'a', name: 'Red de agua', status: 'pending', infrastructure: { kind: 'agua', locations: ['madrid', 'valencia'] } },
    { id: 'b', name: 'Viviendas', status: 'completed', infrastructure: { kind: 'vivienda', locations: ['madrid'] } },
    { id: 'c', name: 'Ayudas', status: 'completed' },
    { id: 'd', name: 'Desconocido', status: 'pending', infrastructure: { kind: 'tren', locations: ['inexistente'] } },
  ];
  const markers = mapMarkers(projects);
  assert.equal(markers.length, 3);
  assert.deepEqual(markers.map(m => [m.project.id, m.location]), [['a', 'madrid'], ['a', 'valencia'], ['b', 'madrid']]);
  assert.notDeepEqual([markers[0].x, markers[0].y], [markers[2].x, markers[2].y]);
  const svg = mapSvg('mapa', projects);
  assert.match(svg, /data-project="a"[^>]*data-location="madrid"[^>]*data-status="pending"/);
  assert.match(svg, /data-project="b"[^>]*data-location="madrid"[^>]*data-status="completed"/);
  assert.match(svg, /obra/i);
  assert.match(svg, /terminad/i);
  assert.doesNotMatch(svg, /data-project="c"/);
});

test('los textos y atributos externos no pueden inyectar elementos o atributos SVG', () => {
  const svg = mapSvg('x" onload="alert(1)', [{ id: 'a" onfocus="evil', name: '<script>&"', status: 'pending', infrastructure: { kind: 'agua', locations: ['madrid'] } }]);
  assert.doesNotMatch(svg, /<script>/);
  assert.doesNotMatch(svg, /" on(?:load|focus)="/);
  assert.match(svg, /&lt;script&gt;&amp;&quot;/);
  assert.match(svg, /a&quot; onfocus=&quot;evil/);
});
