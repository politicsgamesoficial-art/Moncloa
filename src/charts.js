import { BUDGET_SECTORS, governmentProfile } from './politics.js';
import { debtProjection, getChartData, legislatureStart } from './engine.js';
import { METRICS } from './content.js';
import { budgetWithInterest } from './economy.js';

const fmt = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 });
const number = value => fmt.format(value);
const esc = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

export function historicalChart(state, key, scope) {
  const { firstTerm, points, start, end, label } = getChartData(state, key, scope);
  const metric = METRICS[key];
  const name = esc(metric.label);
  const unit = esc(metric.unit);
  let min = points[0].stats[key];
  let max = min;
  for (const { stats } of points) {
    min = Math.min(min, stats[key]);
    max = Math.max(max, stats[key]);
  }
  const pad = key === 'seats' ? 1 : .5;
  min = Math.max(metric.min, min - pad);
  max = Math.min(metric.max, max + pad);
  const x = turn => start === end ? 241 : 48 + (turn - start) / (end - start) * 386;
  const y = value => 113 - (value - min) / (max - min) * 96;
  const mid = (min + max) / 2;
  const ticks = new Set([min, key === 'seats' ? Math.round(mid) : mid, max]);
  let grid = '';
  for (const value of ticks) {
    const py = y(value).toFixed(1);
    grid += `<line class="chart-grid" x1="48" x2="434" y1="${py}" y2="${py}"/><text class="chart-axis" x="42" y="${py}" dy=".35em" text-anchor="end">${number(value)}</text>`;
  }
  let separators = '';
  for (let term = firstTerm + 1; term <= state.term; term++) {
    const turn = legislatureStart(state, term);
    if (turn >= end) break;
    const px = x(turn).toFixed(1);
    separators += `<line class="chart-divider" x1="${px}" x2="${px}" y1="17" y2="113"/><text class="chart-axis" x="${px}" y="14" text-anchor="middle">L${term}</text>`;
  }
  let line = '', dots = '', rows = '';
  for (const { turn, stats } of points) {
    const px = x(turn).toFixed(1);
    const py = y(stats[key]).toFixed(1);
    const value = number(stats[key]);
    line += `${line ? 'L' : 'M'}${px},${py}`;
    dots += `<circle cx="${px}" cy="${py}" r="3" fill="var(--green)"><title>Trimestre ${turn}: ${value} ${unit}</title></circle>`;
    rows += `<tr><td>${turn}</td><td>${value}</td></tr>`;
  }
  const axis = start === end
    ? `<text class="chart-axis" x="${x(start)}" y="139" text-anchor="middle">TRIMESTRE ${start}</text>`
    : `<text class="chart-axis" x="48" y="139">TRIMESTRE ${start}</text><text class="chart-axis" x="434" y="139" text-anchor="end">TRIMESTRE ${end}</text>`;
  const period = start === end ? `trimestre ${start}` : `trimestres ${start} a ${end}`;
  return `<p class="chart-description">${esc(label)} · ${unit} · datos de tu partida</p>
    <svg class="trend-chart" viewBox="0 0 460 150" role="img" aria-label="${name} (${unit}), ${period}">${grid}${separators}${points.length > 1 ? `<path d="${line}" fill="none" stroke="var(--green)" stroke-width="2"/>` : ''}${dots}${axis}</svg>
    <details class="historical-data"><summary>Ver datos del gráfico</summary><table><thead><tr><th scope="col">Trimestre</th><th scope="col">${name} (${unit})</th></tr></thead><tbody>${rows}</tbody></table></details>`;
}

const spendingAreas = Object.entries({
  ...BUDGET_SECTORS,
  interest: { label: 'Intereses de la deuda pública', color: '#d79188' },
});

export function budgetChart(state) {
  const budget = budgetWithInterest(state.budget, state.stats.debt, state.elapsed);
  let offset = 0;
  const segments = spendingAreas.map(([key, sector]) => {
    const share = budget[key];
    const segment = `<circle cx="70" cy="70" r="52" pathLength="100" fill="none" stroke="${sector.color}" stroke-width="18" stroke-dasharray="${share} ${100 - share}" stroke-dashoffset="${-offset}" transform="rotate(-90 70 70)"><title>${sector.label}: ${number(share)} %</title></circle>`;
    offset += share;
    return segment;
  }).join('');
  return `<div class="panel-heading"><h2>¿A qué va tu presupuesto?</h2><span class="panel-kicker">REPARTO ACTUAL</span></div><p class="chart-description">Los intereses de la deuda y el gasto adicional en pensiones se cubren primero. El margen restante se reparte según tus prioridades. Son porcentajes simulados del gasto, no euros ni datos oficiales.${state.budgetSince ? ` Reparto inicializado al recuperar la partida en el trimestre ${state.budgetSince}; no reconstruye el gasto anterior.` : ''}</p><div class="budget-layout"><svg class="budget-chart" viewBox="0 0 140 140" role="img" aria-label="Reparto del presupuesto por áreas; los porcentajes se detallan en la tabla">${segments}<text class="budget-total" x="70" y="69" text-anchor="middle">100 %</text><text class="chart-axis" x="70" y="85" text-anchor="middle">DEL GASTO</text></svg><table class="budget-table"><caption class="sr-only">Porcentaje del gasto por área</caption><tbody>${spendingAreas.map(([key, sector]) => `<tr><th scope="row"><span class="legend-dot" style="background:${sector.color}"></span>${sector.label}</th><td>${number(budget[key])} %</td></tr>`).join('')}</tbody></table></div>`;
}

export function debtChart(state) {
  const { points, currentEnd, nextEnd } = debtProjection(state);
  const values = points.map(p => p.debt);
  const low = Math.min(...values) - 1;
  const high = Math.max(...values) + 1;
  const x = turn => 40 + (turn - state.elapsed) / (nextEnd - state.elapsed) * 440;
  const y = debt => 124 - (debt - low) / (high - low) * 96;
  const path = points.map((point, i) => `${i ? 'L' : 'M'}${x(point.turn).toFixed(1)} ${y(point.debt).toFixed(1)}`).join(' ');
  const milestones = [...new Set([state.elapsed, currentEnd, nextEnd])].map(turn => points[turn - state.elapsed]);
  const grid = [low, (low + high) / 2, high].map(value => `<line x1="40" x2="480" y1="${y(value)}" y2="${y(value)}" class="chart-grid"/><text class="chart-axis" x="35" y="${y(value) + 3}" text-anchor="end">${number(value)}</text>`).join('');
  const label = turn => turn === state.elapsed ? 'Hoy' : `Cierre L${state.term + Number(turn === nextEnd)}`;
  return `<div class="panel-heading"><h2>La deuda que dejas</h2><span class="panel-kicker">ESCENARIO · % DEL PIB</span></div><p class="chart-description">De hoy al cierre de esta legislatura y de la siguiente.</p><svg class="debt-chart" viewBox="0 0 520 156" role="img" aria-label="Proyección de deuda pública del trimestre ${state.elapsed} al ${nextEnd}">${grid}<line class="chart-divider" x1="${x(currentEnd)}" x2="${x(currentEnd)}" y1="20" y2="124"/><path d="${path}" class="projected-line"/>${milestones.map(p => `<circle cx="${x(p.turn)}" cy="${y(p.debt)}" r="3" class="projection-point"/><text class="chart-axis" x="${x(p.turn)}" y="145" text-anchor="${p.turn === state.elapsed ? 'start' : p.turn === nextEnd ? 'end' : 'middle'}">${label(p.turn)}</text>`).join('')}</svg><dl class="projection-values">${milestones.map(p => `<div><dt>${label(p.turn)}</dt><dd>${number(p.debt)} %</dd></div>`).join('')}</dl><details class="projection-assumptions"><summary>Supuestos y datos de la proyección</summary><p>Aplica las reglas trimestrales de la partida: crecimiento, empleo, ingresos laborales, intereses, pensiones y servicios, con la penalización por superar el 130 %. Incluye los efectos ya comprometidos; excluye nuevas decisiones y acontecimientos aleatorios. No es una predicción ni adelanta la partida.</p><table><thead><tr><th>Trimestre</th><th>Deuda (% PIB)</th></tr></thead><tbody>${points.map(p => `<tr><td>${p.turn}</td><td>${number(p.debt)}</td></tr>`).join('')}</tbody></table></details>`;
}

export function hemicycle(chamber) {
  const positions = [40, 48, 56, 62, 68, 76].flatMap((count, row) => Array.from({ length: count }, (_, i) => {
    const angle = Math.PI - i / (count - 1) * Math.PI;
    const radius = 72 + row * 18;
    return { angle, x: 175 + Math.cos(angle) * radius, y: 180 - Math.sin(angle) * radius };
  })).sort((a, b) => b.angle - a.angle || a.y - b.y);
  let index = 0;
  const dots = chamber.map(party => Array.from({ length: party.seats }, () => {
    const p = positions[index++];
    return `<circle data-party="${esc(party.id)}" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.1" fill="${party.color}"><title>${esc(party.name)} · 1 escaño</title></circle>`;
  }).join('')).join('');
  return `<svg class="hemicycle" viewBox="0 0 350 192" role="img" aria-label="Congreso de 350 diputados; cada punto es un escaño. Tu partido es marrón.">${dots}</svg>`;
}

export function governmentMap(state, term) {
  const profile = governmentProfile(state.policyLog, term);
  if (!profile) return `<section class="panel ideology-panel"><h3>Legislatura ${term}</h3><p class="chart-description">Sin políticas ideológicas registradas en esta legislatura; no se reconstruyen las decisiones de los guardados antiguos.</p></section>`;
  const x = 200 + profile.economic * 1.15;
  const y = 160 - profile.social;
  return `<section class="panel ideology-panel"><div class="panel-heading"><h2>Tu tipo de gobierno · Legislatura ${term}</h2></div><svg class="ideology-map" viewBox="0 0 400 320" role="img" aria-label="Perfil: eje comunitario a liberal ${profile.economic}; eje conservador a progresista ${profile.social}; escala de menos 100 a 100"><rect x="85" y="60" width="230" height="200" class="ideology-field"/><path d="M85 160H315 M200 60V260" class="ideology-axis"/><text x="200" y="38" text-anchor="middle" class="ideology-label">PROGRESISTA</text><text x="200" y="290" text-anchor="middle" class="ideology-label">CONSERVADOR</text><text x="78" y="164" text-anchor="end" class="ideology-label">COMUNITARIO</text><text x="322" y="164" class="ideology-label">LIBERAL</text><circle cx="${x}" cy="${y}" r="7" class="ideology-position"><title>Media de ${profile.count} políticas y reformas de la legislatura</title></circle></svg><p class="chart-description">Media de ${profile.count} decisiones y reformas realmente adoptadas${state.budgetSince ? ' desde la actualización de esta partida' : ''}. No mide calidad del gobierno ni intención de voto.</p><details><summary>Cómo se calcula</summary><p>Cada política tiene dos coordenadas: economía comunitaria (−100) a liberal (+100), y valores conservadores (−100) a progresistas (+100). Todas pesan igual. Las posiciones son aproximaciones de esta simulación, no clasificaciones oficiales.</p><p>Eje económico: ${profile.economic} · Eje social: ${profile.social}.</p></details></section>`;
}
