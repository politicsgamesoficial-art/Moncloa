import { METRICS, REFORMS } from './content.js';
import { nameGovernment, getDecision, decide, passReform, nextTerm, electionForecast, loadGame, growthImpact, getChartData, setInvestitureVote, resolveInvestiture } from './engine.js';
import { allocateParliament, tallyInvestiture, ELECTION_REFERENCE, BUDGET_SECTORS, PARTY_LOGOS } from './politics.js';
import { mapSvg, LOCATIONS } from './geography.js';
import { budgetChart, debtChart, hemicycle, governmentMap } from './charts.js';

const $ = selector => document.querySelector(selector);
const STORAGE_KEY = 'la-moncloa-game-v2';
const OLD_STORAGE_KEY = 'la-moncloa-game-v1';
const esc = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const numberFormat = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 });
const number = value => numberFormat.format(value);
const signed = value => `${value > 0 ? '+' : ''}${number(value)}`;
const tone = (key, delta) => delta === 0 ? 'neutral' : delta * METRICS[key].better > 0 ? 'good' : 'bad';
const initials = Object.fromEntries(Object.entries(METRICS).map(([key, metric]) => [key, metric.start]));
const period = elapsed => ({ year: 2028 + Math.floor(elapsed / 4), quarter: elapsed % 4 + 1 });
let selected = null;
let chartMetric = 'approval';
let chartScope = 'current';
let toastTimer;
let state;
let storageProtected = false;
let pendingImport = null;
let importGeneration = 0;
let saved = null;
let oldSaved = null;
try {
  saved = localStorage.getItem(STORAGE_KEY);
  oldSaved = localStorage.getItem(OLD_STORAGE_KEY);
} catch { /* El navegador puede impedir el acceso al almacenamiento local. */ }
const restored = loadGame(saved);
const oldRestored = restored ? null : loadGame(oldSaved);
state = restored || oldRestored;
let setupMode = !state ? 'new' : state.identity?.partyLogo ? null : 'resume';
storageProtected = (saved !== null && !restored) || (!restored && !oldRestored && oldSaved !== null);
if (storageProtected) warnStorage(oldRestored
  ? 'El guardado principal no es válido. Se ha recuperado la copia anterior sin modificar los datos locales. Puedes exportarla o importar una partida válida.'
  : 'El guardado local no es válido. Se conservará hasta que confirmes el inicio de una partida nueva o importes una válida.');

function warnStorage(message) {
  $('#storage-warning').textContent = message;
  $('#storage-warning').hidden = false;
}

function persist() {
  if (storageProtected) {
    $('#save-status').textContent = 'Guardado protegido · partida temporal';
    return false;
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    $('#save-status').textContent = '✓ Guardado en este navegador';
    $('#storage-warning').hidden = true;
    return true;
  } catch {
    warnStorage('El navegador no permite guardar la partida. Puedes jugar, pero perderás el progreso al cerrar o recargar esta página.');
    $('#save-status').textContent = 'Sin guardado · partida temporal';
    return false;
  }
}

function toast(message) {
  clearTimeout(toastTimer);
  $('#toast').textContent = message;
  $('#toast').hidden = false;
  toastTimer = setTimeout(() => { $('#toast').hidden = true; }, 5500);
}

function effectChips(effects, limit = Infinity) {
  return Object.entries(effects).slice(0, limit).map(([key, delta]) => `<span class="effect-chip ${tone(key, delta)}">${esc(METRICS[key].label)} ${signed(delta)}${key === 'growth' || key === 'unemployment' ? ' pp' : key === 'debt' ? ' pp PIB' : ''}</span>`).join('');
}

const groupNames = { low: 'Rentas bajas', middle: 'Rentas medias', high: 'Rentas altas' };
const dateLabel = elapsed => {
  const date = period(elapsed);
  return `${date.year} T${date.quarter}`;
};
const crossesElection = due => due > state.term * 16;
function socialEffects(groups) {
  return Object.entries(groups || {}).map(([key, effects]) => `<p class="delayed-note"><strong>${esc(groupNames[key])}:</strong> ${Object.entries(effects).map(([field, value]) => `${field === 'approval' ? 'aprobación' : field === 'income' ? 'renta mensual' : 'seguridad económica'} ${signed(value)} ${field === 'income' ? '€' : 'puntos'}`).join(' · ')}</p>`).join('');
}
function delayedPreview(delayed, start) {
  if (!delayed) return '';
  const due = start + delayed.turns;
  return `<p class="delayed-note">◷ Previsto para ${dateLabel(due)} (${delayed.turns} trimestres)${crossesElection(due) ? ' · después de las próximas elecciones' : ''}: ${esc(delayed.text)}<br>${effectChips(delayed.effects)}</p>`;
}
function socialPanel() {
  return `<section class="panel social-panel"><div class="panel-heading"><h2>La sociedad</h2></div><p class="chart-description">Modelo ficticio por hogar; pesos: rentas bajas 35 %, medias 50 % y altas 15 %.${state.societySince > 0 ? ` Datos sociales disponibles desde ${dateLabel(state.societySince)}; no se reconstruye el pasado.` : ''}</p><div class="social-grid">${Object.entries(groupNames).map(([key, label]) => {
    const group = state.groups[key];
    const opinion = group.approval >= 65 ? 'Favorable' : group.approval >= 45 ? 'Dividida' : 'Crítica';
    return `<article class="social-group"><h3>${label}</h3><p>${opinion} · aprobación ${number(group.approval)} %</p><p>Renta disponible: ${number(group.income)} €/mes</p><p>Seguridad económica: ${number(group.security)} / 100</p></article>`;
  }).join('')}</div></section>`;
}
function projectsPanel() {
  return `<section class="panel projects-panel"><div class="panel-heading"><h2>Proyectos a largo plazo</h2></div>${state.projects.length ? state.projects.map(project => {
    const duration = project.due - project.started;
    const progress = project.status === 'completed' ? 100 : Math.max(0, Math.min(100, (state.elapsed - project.started) / Math.max(1, duration) * 100));
    const remaining = Math.max(0, project.due - state.elapsed);
    return `<article class="project-item"><h3>${esc(project.name)}</h3>${project.infrastructure ? `<p class="project-location">${esc(project.infrastructure.kind)} · ${project.infrastructure.locations.map(id => esc(LOCATIONS[id].label)).join(', ')} · visible en el mapa</p>` : ''}<p>${project.status === 'completed' ? `Terminado en ${dateLabel(project.completedAt)}` : `En marcha · ${remaining} trimestre${remaining === 1 ? '' : 's'} restante${remaining === 1 ? '' : 's'}`}</p><p>Inicio: ${dateLabel(project.started)} · Previsto: ${dateLabel(project.due)}${project.status === 'pending' && crossesElection(project.due) ? ' · supera las próximas elecciones' : ''}</p><progress max="100" value="${progress}" aria-label="Progreso de ${esc(project.name)}"></progress><p>${esc(project.text)}</p><div class="effect-chips">${effectChips(project.effects)}</div></article>`;
  }).join('') : '<p class="chart-description">Todavía no hay proyectos en marcha ni terminados.</p>'}</section>`;
}
const indexFormat = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 });

function projectionResult(count, unit) {
  const years = unit === 'years' ? count : count / 4;
  const level = 100 * (1 + state.stats.growth / 100) ** years;
  const term = unit === 'years' ? (count === 1 ? 'año' : 'años') : (count === 1 ? 'trimestre' : 'trimestres');
  const change = level === 100 ? 'la misma producción que hoy' : `un ${indexFormat.format(Math.abs(level - 100))} % ${level > 100 ? 'más' : 'menos'} de producción que hoy`;
  return `En ${count} ${term}, el PIB pasaría de 100 a ${indexFormat.format(level)}: ${change}.`;
}

function gdpProjection() {
  return `<section class="gdp-projection"><h3>¿Cuánto produciría el país?</h3>
    <p>Tomamos el PIB de hoy como 100. No son euros: 105 significa producir un 5 % más que hoy.</p>
    <div class="projection-controls"><label>Plazo <select data-horizon>${Array.from({ length: 16 }, (_, i) => `<option>${i + 1}</option>`).join('')}</select></label>
    <label>Unidad <select data-time-unit><option value="years">Años</option><option value="quarters">Trimestres</option></select></label></div>
    <output aria-live="polite">${projectionResult(1, 'years')}</output>
    <p>Suponemos que la tasa anual se mantiene en ${number(state.stats.growth)} %. Cuatro trimestres forman un año; después, el crecimiento se acumula sobre el nuevo nivel. No se adelanta la partida.</p></section>`;
}

const magnitudeFormat = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 3 });

function quarterlyExample(impact) {
  const { growth, unemployment, debtGrowth, debtBase, debtServices, debtTotal } = impact;
  const levelAfter = (key, delta) => {
    const { min, max } = METRICS[key];
    return number(Math.round(Math.min(max, Math.max(min, state.stats[key] + delta)) * 10) / 10);
  };
  const contribution = (delta, unit) => delta === 0 ? 'no cambiaría el resultado' :
    `${delta < 0 ? 'restaría' : 'sumaría'} ${magnitudeFormat.format(Math.abs(delta))} ${unit}`;
  const costs = debtBase + debtServices;
  return `<p>El ${number(growth)} % es la tasa <strong>anual del PIB</strong>. Las cifras de abajo son cambios de otros indicadores <strong>en un trimestre</strong>, no cambios de esa tasa.</p>
    <p><strong>Desempleo:</strong> por sí solo, el crecimiento ${contribution(unemployment, 'puntos porcentuales')}. Con tu paro actual del ${number(state.stats.unemployment)} %, quedaría en torno al <strong>${levelAfter('unemployment', unemployment)} %</strong>, antes de otras medidas o acontecimientos.</p>
    <p><strong>Deuda:</strong> el crecimiento ${contribution(debtGrowth, 'puntos de PIB')}. El coste base y los servicios, juntos, aportarían ${pointFormat.format(costs)} puntos. El saldo sería <strong>${pointFormat.format(debtTotal)} puntos de PIB</strong>: de tu ${number(state.stats.debt)} % actual a aproximadamente el ${levelAfter('debt', debtTotal)} % del PIB.</p>
    <p>Esto mide cuánto pesa la deuda en relación con la economía. Que ese porcentaje baje no significa necesariamente que el Estado deba menos euros.</p>`;
}

function growthPanel() {
  const impact = growthImpact(state.stats);
  return `<section class="country-explainer growth-panel"><strong>Cómo afecta el crecimiento</strong>${gdpProjection()}
    <details><summary>Efecto sobre el paro, la deuda y la renta este trimestre</summary>
    ${quarterlyExample(impact)}
    <p><strong>Renta de los hogares:</strong> por efecto del crecimiento, la renta mensual variaría este trimestre un ${pointFormat.format(impact.incomeRates.low)} % en las rentas bajas, un ${pointFormat.format(impact.incomeRates.middle)} % en las medias y un ${pointFormat.format(impact.incomeRates.high)} % en las altas.</p></details></section>`;
}
function valueLabel(key, value) {
  if (key === 'growth') return `${signed(value)}<span class="unit">%</span>`;
  if (key === 'seats') return `${number(value)}<span class="unit">/ 350</span>`;
  return `${number(value)}<span class="unit">${esc(METRICS[key].unit)}</span>`;
}

const mainMetrics = ['approval', 'growth', 'unemployment', 'debt'];
const pointFormat = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 3, signDisplay: 'exceptZero' });

function metricExplanation(key) {
  const s = state.stats;
  let definition, example;
  switch (key) {
    case 'approval': {
      definition = 'Es el porcentaje de la población simulada que respalda al Gobierno. No equivale al porcentaje de voto.';
      const forecast = electionForecast(state);
      example = `Tu aprobación es del ${number(s.approval)} %. Junto con la confianza institucional (${number(s.trust)}/100) y la cohesión social (${number(s.cohesion)}/100), da una estimación de ${forecast.seats} escaños para tu bloque. No es un resultado electoral garantizado.`;
      break;
    }
    case 'growth':
      return `<div class="metric-explanation"><p>Mide cuánto aumenta o disminuye en un año el valor de lo que produce el país.</p>${quarterlyExample(growthImpact(s))}</div>`;
    case 'unemployment':
      definition = 'Es el porcentaje de la población activa que busca trabajo y no lo encuentra. No incluye a quienes no buscan empleo.';
      example = `Con un paro del ${number(s.unemployment)} %, aproximadamente ${Math.round(s.unemployment * 10)} de cada 1.000 personas activas buscan empleo. En el juego, si el paro supera el 15 % o el PIB cae, la aprobación pierde 1,2 puntos ese trimestre. Con tu paro y tu crecimiento (${number(s.growth)} %), esa penalización ${s.unemployment > 15 || s.growth < 0 ? 'se activaría' : 'no se activaría'} si los valores se mantuvieran.`;
      break;
    case 'debt':
      definition = 'Compara la deuda pública acumulada con lo que produce el país en un año. No es el gasto del trimestre ni una deuda individual.';
      example = `Por cada 100 € de producción anual en tu partida, el Estado debe ${number(s.debt)} €. Si la deuda supera el 130 % del PIB, el juego resta 1 punto de confianza y 0,1 puntos de crecimiento por trimestre. Con tu ${number(s.debt)} % actual, esa penalización ${s.debt > 130 ? 'se activaría' : 'no se activaría'}.`;
      break;
    case 'services':
      definition = 'Este índice resume la capacidad de la sanidad, la educación y las ayudas públicas. No mide cuánto dinero se ha gastado.';
      example = `Con ${number(s.services)} de 100 puntos, ${s.services >= 70 ? 'alcanzas' : `te faltan ${number(70 - s.services)} puntos para alcanzar`} el umbral de 70. Si al cerrar el trimestre los servicios están en 70 o más, aportan 0,4 puntos de aprobación antes de otros efectos.`;
      break;
    case 'cohesion': {
      definition = 'Mide hasta qué punto los grupos sociales y los territorios del país comparten oportunidades y conviven sin grandes divisiones.';
      const alternative = s.cohesion <= 95 ? s.cohesion + 5 : s.cohesion - 5;
      const scenario = electionForecast({ stats: { ...s, cohesion: alternative } });
      example = `Con una cohesión de ${number(s.cohesion)}/100, la estimación central es de ${electionForecast(state).seats} escaños. Si la cohesión ${alternative > s.cohesion ? 'subiera' : 'bajara'} a ${number(alternative)} sin cambiar la aprobación ni la confianza, la estimación sería de ${scenario.seats}. No es un resultado garantizado.`;
      break;
    }
    case 'climate':
      definition = 'Indica cuánto ha avanzado el país hacia una energía más limpia y cómo de preparado está para afrontar problemas ambientales.';
      example = `Tu transición ecológica está en ${number(s.climate)}/100. Si hoy hubiera una sequía, ${s.climate >= 65 ? 'al alcanzar el umbral de 65, la pérdida directa de aprobación se reduciría a medio punto' : 'la aprobación perdería un punto; con 65 de transición o más, solo perdería medio punto'}.`;
      break;
    case 'trust':
      definition = 'Es la credibilidad que tienen las instituciones ante la ciudadanía. Cuenta en las urnas y amortigua algunas crisis.';
      example = `Con ${number(s.trust)}/100 de confianza, una desaceleración europea restaría ${s.trust >= 65 ? '0,2 puntos al crecimiento en lugar de 0,4, porque alcanzas' : '0,4 puntos al crecimiento. Ese impacto se reduce a la mitad al alcanzar'} el umbral de 65.`;
      break;
    case 'seats': {
      definition = `Son los apoyos disponibles para las reformas, no tus escaños propios ni la aprobación ciudadana. Tu partido tiene ${state.ownSeats} diputados (blancos en el mapa); sus escaños solo cambian en elecciones. Los pactos y la disciplina parlamentaria sí pueden cambiar los apoyos sin mover diputados entre partidos.`;
      const margin = s.seats - 176;
      example = `Tienes ${s.seats} de 350 apoyos. ${margin < 0 ? `Te faltan ${-margin} para llegar a los 176 necesarios para aprobar una reforma.` : `${margin === 0 ? 'Alcanzas justo la mayoría necesaria' : `Superas la mayoría necesaria por ${margin} ${margin === 1 ? 'escaño' : 'escaños'}`}. ${state.status !== 'playing' ? 'El mandato ha terminado.' : state.reformUsed ? 'Ya has usado la reforma de este trimestre.' : state.reforms.length === REFORMS.length ? 'Ya se han aprobado todas las reformas de la agenda.' : 'Puedes aprobar una reforma pendiente este trimestre.'}`}`;
      break;
    }
  }
  return `<div class="metric-explanation"><p>${definition}</p><p><strong>En tu partida:</strong> ${example}</p></div>`;
}

function openMetric(key) {
  $('#metric-title').textContent = METRICS[key].label;
  $('#metric-detail').innerHTML = metricExplanation(key) + (key === 'growth' ? gdpProjection() : '');
  $('#metric-dialog').showModal();
}

function renderMetrics() {
  const previous = state.timeline.at(-2)?.stats || initials;
  $('#metrics').innerHTML = mainMetrics.map(key => {
    const metric = METRICS[key];
    const delta = Math.round((state.stats[key] - previous[key]) * 10) / 10;
    return `<button type="button" class="metric-card" data-explain="${key}" aria-haspopup="dialog"><span class="metric-top"><span class="metric-label">${esc(metric.label)}</span><span class="metric-icon" aria-hidden="true">ⓘ</span></span><span class="metric-value">${valueLabel(key, state.stats[key])}</span><span class="metric-bottom"><span class="delta ${tone(key, delta)}">${delta > 0 ? '↗' : delta < 0 ? '↘' : '—'} ${delta ? signed(delta) + ' pp' : 'Sin variación'}</span><span>${state.elapsed ? 'último trimestre' : 'punto de partida'}</span></span></button>`;
  }).join('');
}

function renderInvestiture() {
  const chamber = allocateParliament(state.election.seats);
  const tally = tallyInvestiture(chamber, state.election.votes);
  $('#decision-panel').innerHTML = `<section class="election-card investiture-card"><p class="eyebrow">LAS URNAS HAN HABLADO · LEGISLATURA ${state.term}</p><h2 id="decision-title" tabindex="-1">También puedes<br>gobernar en minoría.</h2><p>Tu partido ha obtenido ${state.election.seats} de 350 escaños. No tener 176 no implica perder el gobierno: negocia apoyos y abstenciones para la investidura.</p><p><strong>Primera votación:</strong> 176 síes. <strong>Segunda, 48 horas después:</strong> más síes que noes. Las abstenciones no cuentan como no.</p><p class="simulation-note">Acuerdos ficticios: elige el voto que consigues negociar con cada partido. No predicen el comportamiento de los partidos reales ni garantizan apoyos para todas tus leyes.</p><div class="investiture-parties">${chamber.filter(party => party.id !== 'player' && party.seats > 0).map(party => `<label><span><span class="legend-dot" style="background:${party.color}"></span>${esc(party.name)} · ${party.seats}</span><select data-investiture="${party.id}" aria-label="Acuerdo de investidura con ${esc(party.name)}">${[['no', 'Sin acuerdo · No'], ['yes', 'Acuerdo · Sí'], ['abstain', 'Abstención']].map(([value, label]) => `<option value="${value}" ${(state.election.votes[party.id] || 'no') === value ? 'selected' : ''}>${label}</option>`).join('')}</select></label>`).join('')}</div><p class="investiture-tally" role="status">${tally.yes} síes · ${tally.no} noes · ${tally.abstain} abstenciones</p><p>${tally.won ? `La investidura saldría adelante en ${tally.round === 1 ? 'primera votación por mayoría absoluta' : 'segunda votación por mayoría simple'}.` : 'Con estos acuerdos, la investidura no saldría adelante. Puedes seguir negociando antes de votar.'}</p><button class="primary-button" data-action="investiture">Celebrar la investidura →</button>${governmentMap(state, state.term)}</section>`;
}

function renderDecision() {
  if (state.status === 'investiture') {
    renderInvestiture();
    return;
  }
  if (state.status !== 'playing') {
    const election = state.election;
    const won = state.status === 'won';
    $('#decision-panel').innerHTML = `<section class="election-card"><p class="eyebrow">LAS URNAS HAN HABLADO · LEGISLATURA ${state.term}</p><h2 id="decision-title" tabindex="-1">${won ? 'España te da<br>otro mandato.' : 'Gobernar también<br>es saber salir.'}</h2><p>${won ? 'Has conseguido la confianza del Congreso para seguir gobernando, con mayoría absoluta o con más síes que noes. El país que heredas conserva sus avances, deudas y desafíos.' : 'No has obtenido la confianza del Congreso en la investidura. Tu legado no desaparece: puedes revisar cada decisión que te ha traído hasta aquí.'}</p><div class="election-number">${election.seats}<small> / 350 escaños</small></div><div class="election-breakdown">Mayoría absoluta: 176 · Índice electoral: ${number(election.vote)} / 100${election.investiture ? ` · Investidura: ${election.investiture.yes} síes, ${election.investiture.no} noes y ${election.investiture.abstain} abstenciones` : ''}</div>${governmentMap(state, state.term)}<a class="country-link" href="#balance">Revisar el legado de mi gobierno <span aria-hidden="true">↗</span></a><button class="primary-button" data-action="${won ? 'next-term' : 'restart'}">${won ? 'Formar el nuevo gobierno' : 'Volver a intentarlo'} <span aria-hidden="true">→</span></button></section>`;
    return;
  }
  const decision = getDecision(state);
  const option = decision.options.find(item => item.id === selected);
  const last = state.history.at(-1);
  const lastResult = last ? `<div class="last-resolution"><p class="eyebrow">MEDIDA FIRMADA · TRIMESTRE ANTERIOR</p><strong>${esc(last.choice)}</strong><details><summary>Consultar sus consecuencias</summary><div class="effect-chips">${effectChips(last.changes)}</div>${last.events.length ? `<ul>${last.events.map(event => `<li>${esc(event)}</li>`).join('')}</ul>` : '<p>La economía ha evolucionado junto a los efectos de la medida.</p>'}</details></div>` : '';
  $('#decision-panel').innerHTML = `<article class="decision-card">${lastResult}<div class="decision-top"><span class="category-tag">${esc(decision.category)}</span><span class="decision-number">DECISIÓN ${String(state.turn + 1).padStart(2, '0')} / 16</span></div><div class="decision-body"><h2 id="decision-title" tabindex="-1">${esc(decision.title)}</h2><p class="decision-brief">${esc(decision.brief)}</p><p class="decision-context">${esc(decision.context)}</p><p class="decision-question">¿QUÉ CAMINO TOMARÁ TU GOBIERNO?</p><div class="options" role="group" aria-label="Opciones de gobierno">${decision.options.map((item, index) => `<button class="option ${selected === item.id ? 'selected' : ''}" data-option="${item.id}" aria-pressed="${selected === item.id}"><span class="option-letter" aria-hidden="true">${String.fromCharCode(65 + index)}</span><span class="option-content"><strong>${esc(item.label)}</strong><small class="option-ideology">${esc(item.ideology.label)}</small><small>${esc(item.description)}</small><small><strong>Ventaja:</strong> ${esc(item.advantage)}</small><small><strong>Desventaja:</strong> ${esc(item.disadvantage)}</small></span>${selected === item.id ? '<span class="selection-check" aria-hidden="true">✓</span>' : ''}</button>`).join('')}</div></div><div class="decision-footer"><p class="preview-label">${option ? 'Efectos directos de la medida · antes de la evolución del país' : 'Selecciona una medida para conocer sus efectos'}</p>${option ? `<div class="effect-chips">${effectChips(option.effects)}</div>${socialEffects(option.groupEffects)}${option.budget ? `<p class="delayed-note">Prioridades del presupuesto: ${Object.entries(option.budget).map(([key, value]) => `${esc(BUDGET_SECTORS[key].label)} ${value > 0 ? 'gana' : 'cede'} peso relativo`).join(' · ')}. El reparto se ajusta de nuevo al 100 %.</p>` : ''}${delayedPreview(option.delayed, state.elapsed + 1)}` : ''}<div class="decision-submit"><span class="small">${state.turn === 15 ? 'El siguiente paso son las elecciones.' : 'Un trimestre. Una decisión. Sus consecuencias.'}</span><button class="primary-button" data-action="decide" ${!option ? 'disabled' : ''}>${state.turn === 15 ? 'Firmar e ir a las urnas' : 'Firmar y avanzar trimestre'} <span aria-hidden="true">→</span></button></div></div></article>`;
}

function renderCountryPanel() {
  const pulse = (state.stats.services + state.stats.cohesion + state.stats.climate) / 3;
  const label = pulse >= 65 ? 'En avance' : pulse < 40 ? 'En tensión' : 'En equilibrio';
  $('#country-panel').innerHTML = `<div class="panel-heading"><div><h2>El pulso de España</h2><p class="panel-kicker">Un país en movimiento</p></div><span class="country-status"><span class="live-dot"></span>${label}</span></div><div class="map-wrapper">${mapSvg('map-desk', state.projects)}</div><p class="map-note">OBRAS EN SU UBICACIÓN · INDICADORES NACIONALES</p><p class="pulse-heading">MÁS ALLÁ DE LA ECONOMÍA</p><div class="pulse-metrics">${Object.entries(METRICS).map(([key, metric]) => `<div class="pulse-metric"><div class="pulse-meta"><span><button type="button" class="pulse-trigger" data-explain="${key}" aria-haspopup="dialog" aria-label="Explicar ${esc(metric.label)}">${esc(metric.label)} ⓘ</button>${metric.better < 0 ? ' · menos es mejor' : ''}</span><strong>${number(state.stats[key])}<span> ${esc(metric.unit)}</span></strong></div><div class="pulse-bar" role="meter" aria-label="${esc(metric.label)}" aria-valuemin="${metric.min}" aria-valuemax="${metric.max}" aria-valuenow="${state.stats[key]}"><span style="width:${(state.stats[key] - metric.min) / (metric.max - metric.min) * 100}%"></span></div></div>`).join('')}</div><a href="#pais" class="country-link">Ver el estado del país <span aria-hidden="true">↗</span></a>`;
}

function renderChart() {
  const { points, start, end, label } = getChartData(state, chartMetric, chartScope);
  const values = points.map(item => item.stats[chartMetric]);
  const min = Math.min(...values) - 0.5;
  const max = Math.max(...values) + 0.5;
  const x = turn => 40 + (turn - start) / Math.max(end - start, 1) * 470;
  const y = value => 112 - (value - min) / (max - min) * 96;
  const path = points.map((point, index) => `${index ? 'L' : 'M'}${x(point.turn).toFixed(1)},${y(point.stats[chartMetric]).toFixed(1)}`).join(' ');
  const separators = Array.from({ length: Math.floor(end / 16) - Math.floor(start / 16) }, (_, index) => (Math.floor(start / 16) + index + 1) * 16).map(turn => `<line x1="${x(turn)}" y1="16" x2="${x(turn)}" y2="112" stroke="#71838f" stroke-dasharray="3 4"/><text class="chart-axis" x="${x(turn) + 2}" y="25">L${turn / 16 + 1}</text>`).join('');
  const grid = [min, (min + max) / 2, max].map(value => `<line x1="40" y1="${y(value)}" x2="510" y2="${y(value)}" stroke="#2b3741" stroke-dasharray="3 5"/><text class="chart-axis" x="35" y="${y(value) + 3}" text-anchor="end">${number(value)}</text>`).join('');
  $('#trend-panel').innerHTML = `<div class="panel-heading"><h2>La huella de tus decisiones</h2><div class="chart-tabs" role="group" aria-label="Indicador del gráfico">${mainMetrics.map(key => `<button class="chart-tab ${chartMetric === key ? 'active' : ''}" data-chart="${key}" aria-pressed="${chartMetric === key}">${esc(METRICS[key].label)}</button>`).join('')}</div></div><label class="chart-scope-label" for="chart-scope">Periodo</label> <select id="chart-scope"><option value="current" ${chartScope === 'current' ? 'selected' : ''}>Legislatura actual</option>${Array.from({ length: Math.max(0, state.term - 1) }, (_, index) => index + 2).map(n => `<option value="${n}" ${chartScope === String(n) ? 'selected' : ''}>Últimas ${n} legislaturas</option>`).join('')}<option value="all" ${chartScope === 'all' ? 'selected' : ''}>Todo el historial</option></select><p class="chart-description">${esc(label)} · ${esc(METRICS[chartMetric].unit)} · datos reales de tu partida</p>${metricExplanation(chartMetric)}<svg class="trend-chart" viewBox="0 0 540 140" role="img" aria-label="${esc(METRICS[chartMetric].label)}, del trimestre ${start} al ${end}">${grid}${separators}${points.length > 1 ? `<path d="${path}" fill="none" stroke="#87bfa7" stroke-width="2"/>` : ''}${points.map(point => `<circle cx="${x(point.turn)}" cy="${y(point.stats[chartMetric])}" r="3" fill="#87bfa7"/>`).join('')}<text class="chart-axis" x="40" y="134">TRIMESTRE ${start}</text><text class="chart-axis" x="510" y="134" text-anchor="end">TRIMESTRE ${end}</text></svg><details><summary>Ver datos del gráfico</summary><table><thead><tr><th>Trimestre</th><th>${esc(METRICS[chartMetric].label)} (${esc(METRICS[chartMetric].unit)})</th></tr></thead><tbody>${points.map(point => `<tr><td>${point.turn}</td><td>${number(point.stats[chartMetric])}</td></tr>`).join('')}</tbody></table></details>`;
}

function partyEmblem(logo) {
  return `<svg class="party-emblem" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${PARTY_LOGOS[logo].path}"/></svg>`;
}

function partyBadge(logo, initials) {
  return `<span class="party-badge" title="Logo: ${esc(PARTY_LOGOS[logo].label)}">${partyEmblem(logo)}<span>${esc(initials)}</span></span>`;
}

function renderParliament() {
  const forecast = electionForecast(state);
  const label = forecast.low >= 176 ? 'Mayoría probable' : forecast.high < 176 ? 'Requiere pactos' : 'Resultado abierto';
  const chamber = allocateParliament(state.ownSeats);
  const { partyName, partyInitials, partyLogo } = state.identity;
  chamber.find(party => party.id === 'player').name = `${partyInitials} · ${partyName}`;
  const legend = chamber.map(party => {
    const own = party.id === 'player';
    const name = own ? `${partyBadge(partyLogo, partyInitials)}<span>${esc(partyName)}</span>` : esc(party.name);
    return `<li${own ? ' class="own-party"' : ''}><span class="legend-dot" style="background:${party.color}" aria-hidden="true"></span><span class="party-legend-name">${name}</span><strong>${party.seats}</strong></li>`;
  }).join('');
  const supports = state.election?.votes ? tallyInvestiture(chamber, state.election.votes).yes : state.stats.seats;
  $('#parliament-panel').innerHTML = `<div class="panel-heading"><h2>El arte de la mayoría</h2><span class="panel-kicker">CONGRESO</span></div>${hemicycle(chamber)}<p class="seat-count">${state.ownSeats} <span>/ 350 escaños propios</span></p><p class="parliament-label">${supports} apoyos ${state.status === 'playing' ? 'para reformas' : 'a la investidura'} · ${supports >= 176 ? 'Mayoría absoluta' : 'Gobierno en minoría: necesita acuerdos'}</p><ul class="party-legend">${legend}</ul><details class="parliament-explainer"><summary>¿Qué significa el apoyo político?</summary><p><strong>Escaños propios:</strong> los diputados de tu partido, siempre blancos. Cambian solo en elecciones.</p><p><strong>Apoyos parlamentarios:</strong> votos disponibles para reformas, incluidos socios y disciplina del partido. Las decisiones y los pactos los pueden aumentar o reducir sin cambiar la composición del Congreso. Este juego exige 176 apoyos para su agenda de reformas.</p><p><strong>Investidura:</strong> puedes formar gobierno sin 176 si consigues más síes que noes en segunda votación; abstenerse no implica apoyar todas tus reformas.</p><p><strong>Aprobación:</strong> respaldo de la población, no diputados. El pronóstico electoral no cambia la cámara actual.</p><p>Un punto = un diputado. Restos mayores: los ${350 - state.ownSeats} escaños ajenos se reparten proporcionalmente a los resultados del <a href="${ELECTION_REFERENCE.url}" target="_blank" rel="noopener noreferrer">${ELECTION_REFERENCE.date} (RTVE / Interior)</a>. La cámara es ficticia.</p></details><div class="forecast"><div>Si hoy hubiera elecciones<strong>${forecast.low}–${forecast.high} escaños propios</strong></div><span class="forecast-badge">${label}</span></div>`;
}

function renderReforms() {
  $('#reforms').innerHTML = REFORMS.map(reform => {
    const approved = state.reforms.includes(reform.id);
    const reason = approved ? '✓ Reforma aprobada' : state.status !== 'playing' ? 'Mandato finalizado' : state.reformUsed ? 'Siguiente trimestre' : state.stats.seats < 176 ? 'Necesitas 176 apoyos' : 'Llevar al Congreso →';
    const disabled = approved || state.status !== 'playing' || state.reformUsed || state.stats.seats < 176;
    return `<article class="reform-card"><span class="reform-tag">${esc(reform.tag)}</span><h3>${esc(reform.name)}</h3><p>${esc(reform.description)}</p><div class="effect-chips">${effectChips(reform.effects)}</div>${reform.delayed && !approved ? delayedPreview(reform.delayed, state.elapsed) : ''}<button class="reform-button ${approved ? 'approved' : ''}" data-reform="${reform.id}" aria-label="${esc(reform.name)}: ${reason}" ${disabled ? 'disabled' : ''}>${reason}</button></article>`;
  }).join('');
}

function renderCountryDetails() {
  $('#country-details').innerHTML = Object.entries(METRICS).map(([key, metric]) => {
    const delta = Math.round((state.stats[key] - metric.start) * 10) / 10;
    return `<article class="detail-card"><h2>${esc(metric.label)}</h2><div class="detail-value">${key === 'growth' ? signed(state.stats[key]) : number(state.stats[key])} <small>${esc(metric.unit)}</small></div><p>${esc(metric.description)}</p><span class="delta ${tone(key, delta)}">${signed(delta)} ${['growth', 'unemployment', 'debt'].includes(key) ? 'pp' : key === 'seats' ? 'escaños' : 'puntos'} desde que llegaste al Gobierno</span></article>`;
  }).join('') + `<section class="panel national-map"><div class="panel-heading"><h2>Las obras que cambian el país</h2></div><p class="chart-description">Silueta geográfica de España · Canarias en recuadro · posiciones por ciudad. Los indicadores del país no son datos regionales.</p>${mapSvg('map-country', state.projects)}<p class="map-legend"><span class="pending-key"></span>En obra <span class="completed-key"></span>Terminada · selecciona un marcador para consultar su obra y ubicación.</p><details><summary>Obras y ubicaciones</summary>${state.projects.filter(p => p.infrastructure).map(p => `<p>${esc(p.name)} · ${p.infrastructure.locations.map(id => esc(LOCATIONS[id].label)).join(', ')} · ${p.status === 'completed' ? 'terminada' : 'en obra'}</p>`).join('') || '<p>Aún no has iniciado infraestructuras físicas.</p>'}</details><p class="chart-description">Cartografía: Natural Earth, dominio público.</p></section>` + growthPanel() + socialPanel();
}

function renderHistory() {
  const forecast = electionForecast(state);
  $('#legacy-summary').innerHTML = `<div class="legacy-overview"><div><strong>${state.elapsed}</strong><span>Trimestres gobernados</span></div><div><strong>${state.reforms.length}</strong><span>Reformas estructurales</span></div><div><strong>${number(state.stats.approval)}%</strong><span>Aprobación actual</span></div><div><strong>${state.election ? state.election.seats : `${forecast.low}–${forecast.high}`}</strong><span>${state.election ? 'Escaños en las urnas' : 'Previsión de escaños'}</span></div></div>`;
  const completedTerms = Array.from({ length: state.status === 'playing' ? state.term - 1 : state.term }, (_, i) => i + 1);
  $('#legacy-summary').innerHTML += `<div class="ideology-history">${completedTerms.map(term => governmentMap(state, term)).join('')}</div>`;
  $('#history').innerHTML = state.history.length ? [...state.history].reverse().map(item => {
    const date = period(item.turn - 1);
    return `<article class="history-item"><span class="history-period">${date.year} · TRIMESTRE ${date.quarter} / ${esc(item.category.toUpperCase())}</span><h2>${esc(item.title)}</h2><p class="chosen-policy">${esc(item.choice)}</p><div class="effect-chips">${effectChips(item.changes)}</div>${item.events.length ? `<ul>${item.events.map(event => `<li>${esc(event)}</li>`).join('')}</ul>` : ''}${item.breakdown ? `<details><summary>Desglose de contribuciones</summary>${Object.entries({ policy: 'Medida', delayed: 'Proyectos', economy: 'Economía', event: 'Acontecimientos', society: 'Sociedad' }).map(([key, label]) => `<p>${label}</p><div class="effect-chips">${effectChips(item.breakdown[key] || {}) || '<span>Sin cambios</span>'}</div>`).join('')}</details>` : ''}</article>`;
  }).join('') : '<div class="empty-history"><h2>Tu historia está por escribir.</h2><p>Las medidas que firmes y sus consecuencias quedarán registradas aquí. El primer capítulo te espera en el despacho.</p><a href="#despacho">Tomar mi primera decisión →</a></div>';
}

function renderAll() {
  const date = period(state.elapsed);
  $('#header-term').textContent = `LEGISLATURA ${String(state.term).padStart(2, '0')}`;
  const { partyName, presidentName, partyInitials, partyLogo } = state.identity;
  $('#government-identity').innerHTML = `${partyBadge(partyLogo, partyInitials)}<span>Presidencia: ${esc(presidentName)} · Partido: ${esc(partyName)}</span>`;
  $('#date-stamp').innerHTML = `<strong>${date.year}<span class="date-divider"></span>T${date.quarter}</strong><p>${state.status === 'playing' ? 'AÑO ' + (Math.floor(state.turn / 4) + 1) + ' DE MANDATO' : 'RESULTADO ELECTORAL'}</p>`;
  $('#sidebar-term').innerHTML = `<p class="eyebrow">EL RELOJ DE TU GOBIERNO</p><strong>Legislatura ${String(state.term).padStart(2, '0')}</strong><div class="term-progress" role="progressbar" aria-label="Progreso de la legislatura" aria-valuenow="${state.turn}" aria-valuemin="0" aria-valuemax="16"><span style="width:${state.turn / 16 * 100}%"></span></div><div class="term-meta"><span>${state.status === 'playing' ? `${16 - state.turn} trimestres para las urnas` : 'La ciudadanía ha decidido'}</span><span>${state.turn}/16</span></div>`;
  renderMetrics(); renderDecision(); renderCountryPanel(); renderChart(); renderParliament(); renderReforms(); renderCountryDetails(); renderHistory();
  $('#budget-panel').innerHTML = budgetChart(state);
  $('#debt-panel').innerHTML = debtChart(state);
  $('#desk-social').innerHTML = socialPanel();
  $('#desk-projects').innerHTML = projectsPanel();
}

function showView() {
  const route = location.hash.slice(1);
  const view = ['despacho', 'pais', 'balance'].includes(route) ? route : 'despacho';
  const configuring = setupMode !== null;
  $('#government-setup').hidden = !configuring;
  $('#new-button').hidden = configuring;
  $('.main-nav').hidden = configuring;
  $('.nav-caption').hidden = configuring;
  $('#sidebar-term').hidden = configuring;
  $('#save-button').textContent = state ? 'Guardar partida' : 'Importar partida';
  $('#save-now').disabled = !state;
  $('#export-save').disabled = !state;
  if (configuring) {
    const replacing = setupMode === 'new' && state !== null;
    $('#header-term').textContent = 'IDENTIDAD DEL GOBIERNO';
    $('#setup-title').textContent = setupMode === 'resume' ? 'Completa tu gobierno' : 'Forma tu gobierno';
    $('#setup-description').textContent = setupMode === 'resume'
      ? 'Completa la identidad de tu gobierno para continuar desde donde lo dejaste.'
      : replacing
        ? 'Al confirmar, la partida actual se sustituirá por un gobierno nuevo.'
        : 'Elige los nombres, las siglas y el logo con los que entrarás en el despacho y en el Congreso.';
    $('#setup-submit').textContent = setupMode === 'resume' ? 'Continuar partida' : 'Empezar partida';
    $('#setup-cancel').hidden = !replacing;
  }
  document.querySelectorAll('.view').forEach(section => { section.hidden = configuring || section.id !== `view-${view}`; });
  document.querySelectorAll('[data-view]').forEach(link => {
    const active = link.dataset.view === view;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
  });
}

function commitAction(nextState, message) {
  state = nextState;
  selected = null;
  if (chartScope !== 'current' && chartScope !== 'all' && Number(chartScope) > state.term) chartScope = 'current';
  persist();
  renderAll();
  toast(message);
}

function renderPartyPreview() {
  const logo = $('#setup-form').elements.partyLogo.value;
  const initials = $('#party-initials').value.trim().toUpperCase();
  $('#party-preview-badge').innerHTML = partyBadge(logo, initials || 'SIGLAS');
}

function resetGovernmentForm() {
  $('#setup-form').reset();
  if (setupMode === 'resume' && state.identity) {
    $('#party-name').value = state.identity.partyName;
    $('#president-name').value = state.identity.presidentName;
  }
  $('#setup-error').textContent = '';
  renderPartyPreview();
}

function startNewGameSetup() {
  setupMode = 'new';
  resetGovernmentForm();
  showView();
  window.scrollTo({ top: 0 });
  $('#party-name').focus();
}

$('#party-logo-options').innerHTML = Object.entries(PARTY_LOGOS).map(([id, logo], index) =>
  `<label class="party-logo-choice"><input class="sr-only" type="radio" name="partyLogo" value="${id}"${index === 0 ? ' checked required' : ''}><span>${partyEmblem(id)}${esc(logo.label)}</span></label>`
).join('');
$('#setup-form').addEventListener('input', event => {
  $('#setup-error').textContent = '';
  if (event.target.name === 'partyInitials' || event.target.name === 'partyLogo') renderPartyPreview();
});
$('#setup-form').addEventListener('submit', event => {
  event.preventDefault();
  const starting = setupMode === 'new';
  let named;
  try {
    named = nameGovernment(starting ? null : state, Object.fromEntries(new FormData(event.currentTarget)));
  } catch (error) {
    $('#setup-error').textContent = error.message;
    return;
  }
  if (starting) {
    storageProtected = false;
    chartScope = 'current';
  }
  setupMode = null;
  commitAction(named, starting ? 'Ya puedes tomar tu primera decisión.' : 'Puedes continuar tu mandato.');
  location.hash = 'despacho';
  showView();
  $('#decision-title').focus();
});

$('#setup-cancel').addEventListener('click', () => {
  setupMode = null;
  showView();
  $('#new-button').focus();
});

$('#save-button').addEventListener('click', () => $('#save-dialog').showModal());
$('#save-now').addEventListener('click', () => {
  if (persist()) toast('Partida guardada en este navegador.');
  else toast('No se ha podido guardar la partida.');
});
$('#export-save').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'la-moncloa-partida.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
$('#import-save').addEventListener('change', async event => {
  const generation = ++importGeneration;
  pendingImport = null;
  $('#confirm-import').disabled = true;
  const file = event.target.files[0];
  if (!file) return;
  let imported = null;
  try {
    imported = loadGame(await file.text());
  } catch {
    imported = null;
  }
  if (generation !== importGeneration) return;
  pendingImport = imported;
  $('#import-message').textContent = pendingImport ? 'Partida válida. Confirma la sustitución de la partida actual.' : 'Archivo inválido o ilegible. La partida actual no se ha modificado.';
  $('#confirm-import').disabled = !pendingImport;
});
$('#confirm-import').addEventListener('click', () => {
  if (!pendingImport) return;
  storageProtected = false;
  state = pendingImport;
  pendingImport = null;
  selected = null;
  chartScope = 'current';
  $('#import-save').value = '';
  $('#confirm-import').disabled = true;
  $('#import-message').textContent = '';
  setupMode = state.identity?.partyLogo ? null : 'resume';
  const savedImported = persist();
  if (setupMode) resetGovernmentForm();
  else renderAll();
  showView();
  $('#save-dialog').close();
  if (setupMode) $(state.identity ? '#party-initials' : '#party-name').focus();
  toast(savedImported ? 'Partida importada y guardada.' : 'Partida importada solo en memoria; no se ha podido guardar.');
});
$('#save-dialog').addEventListener('close', () => {
  importGeneration++;
  pendingImport = null;
  $('#import-save').value = '';
  $('#confirm-import').disabled = true;
  $('#import-message').textContent = '';
});
$('#trend-panel').addEventListener('change', event => {
  if (event.target.id === 'chart-scope') {
    chartScope = event.target.value;
    renderChart();
    $('#chart-scope').focus({ preventScroll: true });
  }
});
document.addEventListener('change', event => {
  if (event.target.dataset.investiture) {
    const partyId = event.target.dataset.investiture;
    state = setInvestitureVote(state, partyId, event.target.value);
    persist();
    renderDecision();
    renderParliament();
    document.querySelector(`[data-investiture="${partyId}"]`).focus({ preventScroll: true });
    return;
  }
  const panel = event.target.closest('.gdp-projection');
  if (!panel) return;
  panel.querySelector('output').textContent = projectionResult(
    Number(panel.querySelector('[data-horizon]').value), panel.querySelector('[data-time-unit]').value
  );
});
$('#help-button').addEventListener('click', () => $('#help-dialog').showModal());
$('#new-button').addEventListener('click', startNewGameSetup);

$('#main').addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button || button.disabled) return;
  if (button.dataset.explain) {
    openMetric(button.dataset.explain);
  } else if (button.dataset.option) {
    selected = button.dataset.option;
    renderDecision();
    document.querySelector(`[data-option="${selected}"]`).focus({ preventScroll: true });
  } else if (button.dataset.chart) {
    chartMetric = button.dataset.chart;
    renderChart();
    document.querySelector(`[data-chart="${chartMetric}"]`).focus({ preventScroll: true });
  } else if (button.dataset.reform) {
    const reform = REFORMS.find(item => item.id === button.dataset.reform);
    const currentSelection = selected;
    commitAction(passReform(state, reform.id), `El Congreso aprueba «${reform.name}». Sus efectos ya forman parte del país.`);
    selected = currentSelection;
    renderDecision();
  } else if (button.dataset.action === 'decide' && selected) {
    commitAction(decide(state, selected), 'Medida firmada. El país avanza un trimestre; consulta las consecuencias o sigue gobernando.');
    $('#decision-title').focus({ preventScroll: true });
    if (matchMedia('(max-width: 720px)').matches) $('#decision-panel').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  } else if (button.dataset.action === 'investiture') {
    const result = resolveInvestiture(state);
    commitAction(result, result.status === 'won' ? 'Investidura aprobada. Puedes formar gobierno.' : 'La investidura no ha obtenido la confianza de la cámara.');
    $('#decision-title').focus({ preventScroll: true });
  } else if (button.dataset.action === 'next-term') {
    commitAction(nextTerm(state), 'Nuevo gobierno formado. Las consecuencias de tu mandato siguen contigo.');
    $('#decision-title').focus({ preventScroll: true });
  } else if (button.dataset.action === 'restart') {
    startNewGameSetup();
  }
});
window.addEventListener('hashchange', () => { showView(); window.scrollTo({ top: 0 }); });
if (setupMode) resetGovernmentForm();
else renderAll();
showView();
if (state) persist();
else $('#save-status').textContent = storageProtected ? 'Guardado protegido' : 'Sin partida iniciada';
