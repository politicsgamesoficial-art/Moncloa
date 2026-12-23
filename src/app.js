import { MEDIA_LEAK_CHANCE, MINISTER_PROFILES, PORTFOLIOS, RESHUFFLE_COST, SCANDAL_DRAG } from './cabinet.js';
import { getCabinetDemand, reshuffleMinister } from './engine.js';
import { callEarlyElection, canCallEarlyElection, completedLegislatures, EARLY_ELECTION_BACKLASH, electionDeadline, ELECTORAL_DEBT_THRESHOLD, electoralDebtPenalty, getVictorySummary, legislatureStart, LEGISLATIVE_MAJORITY, MIN_EARLY_ELECTION_TURN, TERMS, VICTORY_QUARTERS } from './engine.js';
import { DECISIONS, GAME_MODES, METRICS, REFORMS } from './content.js';
import { authorizeCovertCampaign, covertCampaignOffer } from './engine.js';
import { nameGovernment, getDecision, getParliament, decide, passReform, nextTerm, electionForecast, loadGame, growthImpact, getInvestiturePlan, setInvestitureVote, resolveInvestiture, foreignOutlook, gridRisk } from './engine.js';
import { tallyInvestiture, investitureOffer, investitureFits, ELECTION_REFERENCE, ELECTION_ISSUES, BUDGET_SECTORS, PARTY_LOGOS, PLAYER_COLOR, PARTIES, proposalSupportFor, proposalStances } from './politics.js';
import { mapSvg, mapLegend, LOCATIONS } from './geography.js';
import { budgetChart, debtChart, hemicycle, governmentMap, historicalChart } from './charts.js';
import { HOUSEHOLDS, HOUSEHOLD_REFERENCE, SECTORS, START_YEAR, MODEL_INFLATION, demographicOutlook, priceLevel, sectorBaselines } from './economy.js';
import { SECTOR_REFERENCES, DEMOGRAPHIC_REFERENCE, IRPF_REFERENCE, VOTE_REFERENCE, ATENEO_REFERENCES } from './spain-data.js';
import { policyTiming } from './policy-timing.js';
import { mountAccount } from './account.js';

void mountAccount();

const $ = selector => document.querySelector(selector);
const STORAGE_KEY = 'la-moncloa-game-v2';
const OLD_STORAGE_KEY = 'la-moncloa-game-v1';
const esc = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const numberFormat = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 });
const number = value => numberFormat.format(value);
const signed = value => `${value > 0 ? '+' : ''}${number(value)}`;
const tone = (key, delta) => delta === 0 ? 'neutral' : delta * METRICS[key].better > 0 ? 'good' : 'bad';
const initials = Object.fromEntries(Object.entries(METRICS).map(([key, metric]) => [key, metric.start]));
const period = elapsed => ({ year: START_YEAR + Math.floor(elapsed / 4), quarter: elapsed % 4 + 1 });
const source = (url, label) => `<a class="source-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
let selected = null;
let chartMetric = 'approval';
let chartScope = 'current';
let openingCabinetDraft = null;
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
const setupFor = game => !game ? 'new' : game.status === 'victory' || game.identity?.partyLogo ? null : 'resume';
let setupMode = setupFor(state);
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

function effectChips(effects, limit = Infinity, omitSeats = false) {
  let chips = '';
  let count = 0;
  for (const [key, delta] of Object.entries(effects)) {
    if (count >= limit) break;
    if (omitSeats && key === 'seats') continue;
    chips += `<span class="effect-chip ${tone(key, delta)}">${esc(METRICS[key].label)} ${signed(delta)}${key === 'growth' || key === 'unemployment' ? ' pp' : key === 'debt' ? ' pp PIB' : ''}</span>`;
    count++;
  }
  return chips;
}

const mapKey = mapLegend();
const dateLabel = elapsed => {
  const date = period(elapsed);
  return `${date.year} T${date.quarter}`;
};
const crossesElection = due => {
  const deadline = electionDeadline(state);
  return due > deadline && deadline < VICTORY_QUARTERS;
};
function socialEffects(groups) {
  return Object.entries(groups || {}).map(([key, effects]) => `<p class="delayed-note"><strong>${HOUSEHOLDS[key].label}:</strong> ${Object.entries(effects).map(([field, value]) => `${field === 'approval' ? 'aprobación' : field === 'income' ? 'renta mensual' : 'seguridad económica'} ${signed(value)} ${field === 'income' ? '€' : 'puntos'}`).join(' · ')}</p>`).join('');
}
function sectorEffects(effects) {
  return effects ? `<p class="delayed-note"><strong>Actividad sectorial:</strong> ${Object.entries(effects).map(([id, value]) => `${SECTORS[id].label} ${signed(value)}`).join(' · ')} (puntos de índice).</p>` : '';
}
function delayedPreview(delayed, start) {
  const due = start + delayed.turns;
  const contributions = delayed.contributionPoints ? `<p class="delayed-note">Cotizaciones: ${signed(delayed.contributionPoints)} puntos de PIB de referencia al entrar en vigor, hasta el límite del modelo.</p>` : '';
  return `<p class="delayed-note">◷ Previsto para ${dateLabel(due)} (${delayed.turns} trimestres)${crossesElection(due) ? ' · después de las próximas elecciones' : ''}: ${esc(delayed.text)}<br>${effectChips(delayed.effects, Infinity, state.inOpposition)}</p>${sectorEffects(delayed.sectorEffects)}${socialEffects(delayed.groupEffects)}${contributions}`;
}
function socialPanel() {
  const prices = priceLevel(state.elapsed, state.simulationSince);
  const base = dateLabel(state.simulationSince);
  return `<section class="panel social-panel"><div class="panel-heading"><h2>La sociedad</h2></div>
    <p class="chart-description">La aprobación se pondera por hogares (${source(HOUSEHOLD_REFERENCE, 'ECV: rentas de 2023')}). Para la seguridad cuenta lo que la renta puede comprar, no solo su importe nominal. Inflación simulada: ${MODEL_INFLATION} % anual; precios ${signed((prices - 1) * 100)} % desde ${base}.</p>
    <p class="chart-description">La opinión de tu partido va de 0 a 100 y parte de 50. Es distinta de la aprobación del Gobierno: recoge cómo recibe cada grupo tus votos en la oposición e influye en la previsión y el recuento según el peso de sus hogares.</p>
    <div class="social-grid">${Object.entries(HOUSEHOLDS).map(([key, { label, weight }]) => {
      const group = state.groups[key];
      const opinion = group.approval >= 65 ? 'Favorable' : group.approval >= 45 ? 'Dividida' : 'Crítica';
      return `<article class="social-group"><h3>${label} · ${number(weight * 100)} % de hogares</h3><p>${opinion} · aprobación del Gobierno ${number(group.approval)} %</p><p><strong>Opinión de tu partido: ${number(state.partyOpinion[key])} / 100</strong></p><p>Renta disponible: ${number(group.income)} €/mes nominales. Equivale a <strong>${number(group.income / prices)} €/mes</strong> a precios de ${base}.</p><p>Seguridad económica: ${number(group.security)} / 100</p></article>`;
    }).join('')}</div></section>`;
}

function sectorsPanel() {
  const baselines = sectorBaselines(state.sectorBasis);
  const basis = state.sectorBasis === 'legacy' ? 'Esta partida conserva su escala original, de base 100.'
    : 'Los valores iniciales equivalen a 100 más la mitad de la variación interanual de cada indicador.';
  return `<section class="panel sectors-panel"><div class="panel-heading"><h2>Sectores de la economía</h2></div>
    <p class="chart-description">${basis} Las fuentes de España se detallan por sector. Los índices no son porcentajes ni cuotas del PIB.</p>
    <dl class="sector-grid">${Object.entries(SECTORS).map(([id, { label }]) => {
      const activity = state.sectors[id];
      const baseline = baselines[id];
      const change = Math.round((activity - baseline) * 10) / 10;
      const reference = SECTOR_REFERENCES[id];
      return `<div class="sector-item" data-sector="${id}"><dt>${label}</dt><dd><strong>${number(activity)}</strong>
        <small class="${change > 0 ? 'good' : change < 0 ? 'bad' : ''}">Referencia inicial: ${number(baseline)}${change ? ` · ${signed(change)} puntos` : ''}</small>
        <small>${esc(reference.indicator)}: ${esc(reference.value)}. ${source(reference.url, reference.period)}</small></dd></div>`;
    }).join('')}</dl>${state.sectorsSince ? `<p class="chart-description">Esta partida registra los sectores desde ${dateLabel(state.sectorsSince)}; se conserva el progreso anterior sin reconstruir datos.</p>` : ''}</section>`;
}
function projectsPanel() {
  const visible = state.projects.filter(project => !project.phase || project.status === 'pending');
  return `<section class="panel projects-panel"><div class="panel-heading"><h2>Proyectos y efectos previstos</h2></div>${visible.length ? visible.map(project => {
    const duration = project.due - project.started;
    const progress = project.status === 'completed' ? 100 : Math.max(0, Math.min(100, (state.elapsed - project.started) / Math.max(1, duration) * 100));
    const remaining = Math.max(0, project.due - state.elapsed);
    return `<article class="project-item"><h3>${esc(project.name)}${project.phase ? ` · ${project.phase === 'medium' ? 'medio plazo' : 'largo plazo'}` : ''}</h3>${project.infrastructure ? `<p class="project-location">${esc(project.infrastructure.kind)} · ${project.infrastructure.locations.map(id => esc(LOCATIONS[id].label)).join(', ')} · visible en el mapa</p>` : ''}<p>${project.status === 'completed' ? `Terminado en ${dateLabel(project.completedAt)}` : `En marcha · ${remaining} trimestre${remaining === 1 ? '' : 's'} restante${remaining === 1 ? '' : 's'}`}</p><p>Inicio: ${dateLabel(project.started)} · Previsto: ${dateLabel(project.due)}${project.status === 'pending' && crossesElection(project.due) ? ' · supera las próximas elecciones' : ''}</p><progress max="100" value="${progress}" aria-label="Progreso de ${esc(project.name)}"></progress><p>${esc(project.text)}</p><div class="effect-chips">${effectChips(project.effects)}</div>${sectorEffects(project.sectorEffects)}</article>`;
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
const currentGrowthImpact = () => growthImpact(state.stats, state.elapsed + 1, state.contributionPoints, state.budget);

function quarterlyExample(impact) {
  const { growth, unemployment, debtGrowth, debtBase, debtServices, debtInterest, debtPensions, debtEmployment, debtTotal } = impact;
  const levelAfter = (key, delta) => {
    const { min, max } = METRICS[key];
    return number(Math.round(Math.min(max, Math.max(min, state.stats[key] + delta)) * 10) / 10);
  };
  const contribution = (delta, unit) => delta === 0 ? 'no cambiaría el resultado' :
    `${delta < 0 ? 'restaría' : 'sumaría'} ${magnitudeFormat.format(Math.abs(delta))} ${unit}`;
  const costs = debtBase + debtServices;
  return `<p>El ${number(growth)} % es la tasa <strong>anual del PIB</strong>. Las cifras de abajo son cambios de otros indicadores <strong>en un trimestre</strong>, no cambios de esa tasa.</p>
    <p><strong>Desempleo:</strong> por sí solo, el crecimiento ${contribution(unemployment, 'puntos porcentuales')}. Con tu paro actual del ${number(state.stats.unemployment)} %, quedaría en torno al <strong>${levelAfter('unemployment', unemployment)} %</strong>, antes de otras medidas o acontecimientos.</p>
    <p><strong>Deuda:</strong> el crecimiento ${contribution(debtGrowth, 'puntos de PIB')}. El saldo de base y servicios aporta ${pointFormat.format(costs)} puntos; los intereses ${pointFormat.format(debtInterest)}, las pensiones adicionales ${pointFormat.format(debtPensions)} y el efecto del empleo sobre IRPF y cotizaciones ${pointFormat.format(debtEmployment)}. El saldo sería <strong>${pointFormat.format(debtTotal)} puntos de PIB</strong>: del ${number(state.stats.debt)} % a aproximadamente el ${levelAfter('debt', debtTotal)} % del PIB.</p>
    <p>Esto mide cuánto pesa la deuda en relación con la economía. Que ese porcentaje baje no significa necesariamente que el Estado deba menos euros.</p>`;
}

function growthPanel() {
  const impact = currentGrowthImpact();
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
      example = state.inOpposition ? `La estimación central es de ${forecast.seats} escaños. Parte de tus escaños actuales y evoluciona gradualmente por trimestre; no es un resultado garantizado.` : `Tu aprobación es del ${number(s.approval)} %. La previsión también incorpora la confianza institucional, la cohesión social, la campaña y la penalización por deuda. La estimación central es de ${forecast.seats} escaños. No es un resultado garantizado.`;
      break;
    }
    case 'growth':
      return `<div class="metric-explanation"><p>Mide cuánto aumenta o disminuye en un año el valor de lo que produce el país.</p>${quarterlyExample(currentGrowthImpact())}</div>`;
    case 'unemployment':
      definition = 'Es el porcentaje de la población activa que busca trabajo y no lo encuentra. No incluye a quienes no buscan empleo.';
      example = `Con un paro del ${number(s.unemployment)} %, aproximadamente ${Math.round(s.unemployment * 10)} de cada 1.000 personas activas buscan empleo. En el juego, si el paro supera el 15 % o el PIB cae, la aprobación pierde 1,2 puntos ese trimestre. Con tu paro y tu crecimiento (${number(s.growth)} %), esa penalización ${s.unemployment > 15 || s.growth < 0 ? 'se activaría' : 'no se activaría'} si los valores se mantuvieran.`;
      break;
    case 'debt': {
      definition = `Compara la deuda pública con la producción de un año. Al gobernar, cada punto de deuda por encima del ${ELECTORAL_DEBT_THRESHOLD} % del PIB resta 0,2 puntos a tu índice electoral, tanto en la previsión como en las urnas. Estar justo en el ${ELECTORAL_DEBT_THRESHOLD} % no penaliza.`;
      const penalty = liveDebtPenalty();
      const electoral = penalty === null
        ? 'El recuento ya está cerrado. Los cambios posteriores de deuda no alteran ese resultado.'
        : state.inOpposition ? 'En la oposición, tu partido no recibe este castigo electoral.' : penalty
          ? `Con una deuda del ${number(s.debt)} % del PIB, tu ajuste es de ${pointFormat.format(-penalty)} puntos electorales.`
          : 'Tu deuda actual no tiene penalización electoral.';
      example = `${electoral} Los intereses reducen el margen para financiar servicios. Al superar el 120 % pueden surgir más ocasiones de reducir deuda; por encima del 130 % también caen la confianza y el crecimiento.`;
      break;
    }
    case 'services': {
      definition = 'Este índice resume la capacidad de la sanidad, la educación y la protección social. Los intereses y las pensiones adicionales reducen el margen que queda para financiarlas.';
      const { fundedServices, servicesFunding } = currentGrowthImpact();
      example = `Con tus prioridades, queda el ${number(fundedServices)} % del gasto para estas partidas, sin contar la reserva adicional de pensiones. ${servicesFunding < 0 ? `La falta de financiación restaría ${number(-servicesFunding)} puntos de servicios este trimestre` : 'La financiación basta para evitar un deterioro'} antes de aplicar nuevas medidas. Puedes proteger estas partidas para amortiguar intereses altos. A partir de 70 puntos de servicios, el cierre del trimestre aporta 0,4 puntos de aprobación.`;
      break;
    }
    case 'cohesion': {
      definition = 'Mide hasta qué punto los grupos sociales y los territorios del país comparten oportunidades y conviven sin grandes divisiones.';
      const alternative = s.cohesion <= 95 ? s.cohesion + 5 : s.cohesion - 5;
      const scenario = electionForecast({ ...state, stats: { ...s, cohesion: alternative } });
      example = state.inOpposition ? `En la oposición, la previsión parte de tus ${state.ownSeats} escaños y evoluciona gradualmente por trimestre. La estimación central es de ${electionForecast(state).seats}; no es un resultado garantizado.` : `Con una cohesión de ${number(s.cohesion)}/100, la estimación central es de ${electionForecast(state).seats} escaños. Si la cohesión ${alternative > s.cohesion ? 'subiera' : 'bajara'} a ${number(alternative)} sin cambiar la aprobación ni la confianza, la estimación sería de ${scenario.seats}. No es un resultado garantizado.`;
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
      definition = state.inOpposition ? `Tu partido tiene ${state.ownSeats} diputados (marrones en el hemiciclo). Los apoyos a cada propuesta se cuentan en la votación, no son una mayoría fija de tu partido.` : `Son los apoyos disponibles para las reformas y para aprobar los Presupuestos, no tus escaños propios ni la aprobación ciudadana. Tu partido tiene ${state.ownSeats} diputados (marrones en el hemiciclo); sus escaños solo cambian en elecciones. Los pactos y la disciplina parlamentaria sí pueden cambiar los apoyos sin mover diputados entre partidos.`;
      const margin = s.seats - 176;
      example = state.inOpposition ? 'Una propuesta necesita 176 votos para aprobarse. Tus diputados votan juntos por la opción que elijas.' : `Tienes ${s.seats} de 350 apoyos. ${margin < 0 ? `Te faltan ${-margin} para llegar a los 176 necesarios para aprobar una reforma.` : `${margin === 0 ? 'Alcanzas justo la mayoría necesaria' : `Superas la mayoría necesaria por ${margin} ${margin === 1 ? 'escaño' : 'escaños'}`}. ${state.status !== 'playing' ? 'El mandato ha terminado.' : state.reformUsed ? 'Ya has usado la reforma de este trimestre.' : state.reforms.length === REFORMS.length ? 'Ya se han aprobado todas las reformas de la agenda.' : 'Puedes aprobar una reforma pendiente este trimestre.'}`}`;
      break;
    }
  }
  return `<div class="metric-explanation"><p>${definition}</p><p><strong>En tu partida:</strong> ${example}</p></div>`;
}

function openMetric(key) {
  const dialog = $('#metric-dialog');
  $('#metric-title').textContent = METRICS[key].label;
  $('#metric-detail').innerHTML = `${metricExplanation(key)}
    <section class="metric-history" aria-labelledby="metric-history-title">
      <h3 id="metric-history-title">Evolución histórica</h3>${historicalChart(state, key, 'all')}
    </section>${key === 'growth' ? gdpProjection() : ''}`;
  dialog.showModal();
  dialog.scrollTop = 0;
}

function countedElection() {
  return state.elapsed > 0 ? state.election : null;
}

function liveDebtPenalty() {
  return countedElection() ? null : electoralDebtPenalty(state);
}

function renderMetrics() {
  const previous = state.timeline.at(-2)?.stats || initials;
  const debtPenalty = liveDebtPenalty();
  const penaltyText = debtPenalty === null ? '' : debtPenalty ? `${pointFormat.format(-debtPenalty)} puntos electorales` :
    state.inOpposition ? 'Sin castigo para tu partido' : `Sin castigo electoral (hasta ${ELECTORAL_DEBT_THRESHOLD} %)`;
  $('#metrics').innerHTML = mainMetrics.map(key => {
    const metric = METRICS[key];
    const delta = Math.round((state.stats[key] - previous[key]) * 10) / 10;
    return `<button type="button" class="metric-card" data-explain="${key}" aria-haspopup="dialog"><span class="metric-top"><span class="metric-label">${esc(metric.label)}</span><span class="metric-icon" aria-hidden="true">ⓘ</span></span><span class="metric-value">${valueLabel(key, state.stats[key])}</span><span class="metric-bottom"><span class="delta ${tone(key, delta)}">${delta > 0 ? '↗' : delta < 0 ? '↘' : '—'} ${delta ? signed(delta) + ' pp' : 'Sin variación'}</span><span>${state.elapsed ? 'último trimestre' : 'punto de partida'}</span></span>
      ${key === 'debt' && penaltyText ? `<span class="debt-electoral ${debtPenalty ? 'bad' : 'neutral'}">${penaltyText}</span>` : ''}</button>`;
  }).join('');
}

function ministerPreview(id, profile) {
  const { effects, sectorEffects: sectors } = PORTFOLIOS[id].impacts[profile];
  return `<p class="cabinet-note">${esc(MINISTER_PROFILES[profile].description)}</p>
    ${Object.keys(effects).length ? `<div class="effect-chips">${effectChips(effects)}</div>` : ''}${sectorEffects(sectors)}`;
}

function ministerSelect(id, profile, label) {
  return `<select aria-label="${esc(label)}" data-minister-profile="${id}">${Object.entries(MINISTER_PROFILES).map(([key, { label }]) =>
    `<option value="${key}"${key === profile ? ' selected' : ''}>${esc(label)}</option>`).join('')}</select>`;
}

function coalitionCabinetNote(coalition, chamber = getParliament(state)) {
  if (!coalition) return '';
  const concessions = chamber.flatMap(party => {
    const portfolios = Object.keys(coalition).filter(id => coalition[id] === party.id);
    return portfolios.length ? [`<li><strong>${esc(party.name)}</strong> · ${party.seats} escaños: ${portfolios.map(id => esc(PORTFOLIOS[id].label)).join(', ')}.</li>`] : [];
  });
  return `<div class="coalition-cabinet-note"><p><strong>Reparto del gabinete.</strong> Los socios con voto afirmativo reciben carteras según sus escaños y si su voto es decisivo. Cada socio nombra a sus titulares; tú eliges los de tu partido.</p><ul>${concessions.join('')}</ul></div>`;
}

function cabinetFields(ministers, coalition, draft) {
  return `<p class="cabinet-note">Si no cambias un perfil, se mantiene la gestión prevista. En un año sin otro escándalo, cada mediático añade ${number(MEDIA_LEAK_CHANCE * 100)} puntos de probabilidad de filtración.</p>
    <div class="cabinet-grid">${Object.entries(PORTFOLIOS).map(([id, { label, scope }]) => {
      const current = ministers?.[id];
      const profile = draft?.[id] ?? current?.profile ?? 'loyal';
      const owner = coalition?.[id];
      return `<div class="cabinet-ministry" data-portfolio="${id}"><h3>${esc(label)}</h3><p class="cabinet-note">${esc(scope)}</p>
        ${owner ? `<p><strong>Cartera de ${esc(PARTIES.find(party => party.id === owner).name)}</strong> · perfil fiel</p>` :
          `${ministerSelect(id, profile, `Perfil de ${label}`)}${current?.scandal ? `<p class="cabinet-alert">Titular salpicado: «${esc(current.scandal)}». Cambia de perfil para relevarlo.</p>` : ''}
          <div data-minister-preview aria-live="polite">${ministerPreview(id, profile)}</div>`}</div>`;
    }).join('')}</div>`;
}

function chosenCabinet(container) {
  return Object.fromEntries([...container.querySelectorAll('select[data-minister-profile]')].map(select =>
    [select.dataset.ministerProfile, select.value]));
}

function renderCabinet() {
  const panel = $('#cabinet-panel');
  panel.hidden = state.status !== 'playing' || state.inOpposition;
  if (panel.hidden) return;
  const { ministers, coalition, reshuffleTurn } = state.cabinet;
  const compromised = Object.values(ministers).filter(minister => minister.scandal).length;
  const summary = panel.querySelector('summary');
  summary.textContent = compromised ? `Gabinete · ${compromised} ${compromised === 1 ? 'titular salpicado' : 'titulares salpicados'}` : 'Gabinete';
  if (!panel.open) return;
  const used = reshuffleTurn === state.elapsed;
  $('#cabinet-panel-details').innerHTML = `<p class="cabinet-note">Efectos por trimestre. El cese cuesta ${RESHUFFLE_COST} puntos de cohesión; puedes relevar a una persona por trimestre.${used ? ' Ya has remodelado este trimestre.' : ''} Cada mediático añade ${number(MEDIA_LEAK_CHANCE * 100)} puntos de probabilidad de filtración en un año sin otro escándalo.</p>
    <div class="cabinet-grid">${Object.entries(PORTFOLIOS).map(([id, { label, scope }]) => {
      const { profile, scandal } = ministers[id];
      const owner = coalition?.[id];
      return `<section class="cabinet-ministry" data-portfolio="${id}"><h3>${esc(label)}</h3><p class="cabinet-note">${esc(scope)}</p>
        <p><strong>Titular:</strong> ${owner ? `Fiel de ${esc(PARTIES.find(party => party.id === owner).name)} · cartera cedida` : esc(MINISTER_PROFILES[profile].label)}</p>
        ${ministerPreview(id, profile)}
        ${scandal ? `<p class="cabinet-alert" role="status">Salpicado: «${esc(scandal)}». Mantener al titular resta ${number(SCANDAL_DRAG)} puntos de aprobación por trimestre.</p>` : ''}
        ${owner || used ? '' : `${ministerSelect(id, profile, `Sustituto para ${label}`)}
          <button type="button" class="outline-button" data-action="reshuffle" data-current="${profile}" disabled>Cesar y nombrar</button>
          <div data-minister-preview aria-live="polite"></div>`}
        </section>`;
    }).join('')}</div>`;
}

function renderOpeningInvestiture() {
  const chamber = getParliament(state);
  const { votes } = state.election;
  const { yes } = tallyInvestiture(chamber, votes);
  const canGovern = yes >= LEGISLATIVE_MAJORITY;
  const coalition = canGovern ? getCabinetDemand(state, chamber) : null;
  const atLimit = Object.keys(votes).length === GAME_MODES.medium.partners;
  const offers = chamber.filter(party => party.id !== 'player' && party.seats > 0).map(party => {
    const joined = votes[party.id] === 'yes';
    return `<label><span><span class="legend-dot" style="background:${party.color}"></span>${esc(party.name)} · ${party.seats}</span>
      <select data-investiture="${party.id}" aria-label="Pacto inicial con ${esc(party.name)}">
        <option value="no" ${joined ? '' : 'selected'}>Sin acuerdo</option>
        <option value="yes" ${joined ? 'selected' : atLimit ? 'disabled' : ''}>Apoyo</option>
      </select></label>`;
  }).join('');
  $('#decision-panel').innerHTML = `<section class="election-card investiture-card">
    <p class="eyebrow">MODO MEDIO · ANTES DEL PRIMER TRIMESTRE</p><h2 id="decision-title" tabindex="-1">Negocia la investidura inicial.</h2>
    <p>Tienes ${state.ownSeats} escaños propios. Pacta con uno o dos socios para reunir 176 votos. El acuerdo garantiza 176 apoyos iniciales para las cuentas, no una mayoría propia.</p>
    <p class="simulation-note">Los acuerdos de la partida son ficticios.</p>
    <div class="investiture-parties">${offers}</div>
    <p class="investiture-tally" role="status">${yes} síes de 176 necesarios${yes < 176 ? ` · faltan ${176 - yes}` : ' · mayoría alcanzada'}</p>
    ${canGovern ? `${coalitionCabinetNote(coalition, chamber)}<details id="opening-cabinet" class="cabinet-chooser" open><summary>Elige tus ministerios</summary>${cabinetFields(state.cabinet.ministers, coalition, openingCabinetDraft)}</details>` : ''}
    <button class="primary-button" data-action="opening-investiture" ${canGovern ? '' : 'disabled'}>Firmar el pacto y gobernar →</button></section>`;
}

function renderInvestiture() {
  const chamber = getParliament(state);
  const { votes } = state.election;
  const tally = tallyInvestiture(chamber, votes);
  const plan = getInvestiturePlan(state, chamber);
  const available = plan.capacity - plan.cost;
  const offers = chamber.filter(party => party.id !== 'player' && party.seats > 0).map(party => {
    const current = votes[party.id] ?? 'no';
    const abstain = investitureOffer(party, 'abstain');
    const yes = investitureOffer(party, 'yes');
    const otherCosts = plan.cost - (current === 'yes' ? yes.cost : current === 'abstain' ? abstain.cost : 0);
    const budgetRoom = plan.budgetRoom - (Object.hasOwn(plan.priorities, abstain.sector) ? 0 : state.budget[abstain.sector]);
    const fits = offer => investitureFits(otherCosts + offer.cost, plan.capacity, budgetRoom);
    return `<label><span><span class="legend-dot" style="background:${party.color}"></span>${esc(party.name)} · ${party.seats}
      <small>Exige priorizar ${esc(BUDGET_SECTORS[abstain.sector].label.toLowerCase())}.</small></span>
      <select data-investiture="${party.id}" aria-label="Acuerdo de investidura con ${esc(party.name)}">
        <option value="no" ${current === 'no' ? 'selected' : ''}>Sin acuerdo · No</option>
        <option value="abstain" ${current === 'abstain' ? 'selected' : ''} ${fits(abstain) ? '' : 'disabled'}>Abstención · ${abstain.cost}</option>
        <option value="yes" ${current === 'yes' ? 'selected' : ''} ${fits(yes) ? '' : 'disabled'}>Apoyo · ${yes.cost}</option>
      </select></label>`;
  }).join('');
  $('#decision-panel').innerHTML = `<section class="election-card investiture-card">
    <p class="eyebrow">LAS URNAS HAN HABLADO · LEGISLATURA ${state.term}</p><h2 id="decision-title" tabindex="-1">Negocia la investidura.</h2>
    <p>Tu partido tiene ${state.election.seats} de 350 escaños. Necesitas 176 síes en primera votación o más síes que noes en segunda. Sin pacto, la oposición vota no.</p>
    <p class="simulation-note">Cada acuerdo consume margen y traslada recursos de partidas no pactadas a la prioridad que exige el socio. El margen político depende de tus escaños y de la confianza institucional. Los acuerdos son ficticios y solo se pagan si ganas la investidura.</p>
    <p class="investiture-tally" role="status">${available} de ${plan.capacity} puntos de negociación libres · ${number(plan.debt)} puntos de PIB de deuda comprometidos</p>
    <div class="investiture-parties">${offers}</div>
    <p class="investiture-tally" role="status">${tally.yes} síes · ${tally.no} noes · ${tally.abstain} abstenciones</p>
    <p>${tally.won ? `La investidura saldría adelante en ${tally.round === 1 ? 'primera votación por mayoría absoluta' : 'segunda votación por mayoría simple'}.` : 'Con estos pactos, no hay votos para la investidura. Puedes revisar las ofertas antes de votar.'}</p>
    <button class="primary-button" data-action="investiture">Celebrar la investidura →</button>${governmentMap(state, state.term)}</section>`;
}

function stanceMarks(stances, optionId) {
  const panel = `stance-${optionId}`;
  return stances.length ? `<div class="proposal-matches" role="group" aria-label="Posturas de los partidos">${stances.map(({ id, name, color, optionId: preferred, supports }) => {
    const label = `${name}: ${supports ? 'apoya' : 'rechaza'}`;
    return `<button type="button" class="proposal-trigger" data-party-stance="${id}" data-preferred="${preferred}" aria-controls="${panel}" aria-expanded="false" title="${esc(label)}" aria-label="${esc(label)}"><span aria-hidden="true" class="proposal-dot${supports ? '' : ' proposal-rejects'}" style="--party-color:${color}"></span></button>`;
  }).join('')}</div><div class="proposal-detail" id="${panel}" hidden></div>` : '';
}

function togglePartyStance(button) {
  const wrap = button.closest('.option-wrap');
  const panel = document.getElementById(button.getAttribute('aria-controls'));
  const announcement = $('#party-stance-announcement');
  const current = wrap.querySelector('[data-party-stance][aria-expanded="true"]');
  current?.setAttribute('aria-expanded', 'false');
  if (current === button) {
    panel.hidden = true;
    announcement.textContent = '';
    return;
  }
  const decision = getDecision(state);
  const preferred = (decision.proposedOptions ?? decision.options).find(item => item.id === button.dataset.preferred);
  const party = PARTIES.find(item => item.id === button.dataset.partyStance);
  const supports = wrap.querySelector('[data-option]').dataset.option === preferred.id;
  panel.innerHTML = `<strong>${esc(party.name)}</strong> · ${supports ? 'Apoya esta opción: es la que mejor encaja con su posición simulada en esta decisión.' : `Rechaza esta opción. Su alternativa preferida en la simulación es «${esc(preferred.label)}».`}`;
  button.setAttribute('aria-expanded', 'true');
  panel.hidden = false;
  announcement.textContent = panel.textContent;
}

function previewPolicy(policy, start) {
  const { immediate, scheduled } = policyTiming(policy);
  return `<div class="effect-chips">${effectChips(immediate.effects, Infinity, state.inOpposition)}</div>${sectorEffects(immediate.sectorEffects)}${socialEffects(immediate.groupEffects)}
    ${scheduled.map(stage => delayedPreview(stage, start)).join('')}`;
}

function earlyElectionResult() {
  const { previousSeats } = state.earlyElection;
  const cost = state.history.at(-1).breakdown?.election;
  const seats = state.election.seats;
  return `<div class="last-resolution"><p class="eyebrow">ELECCIONES ANTICIPADAS · ${previousSeats} → ${seats} ESCAÑOS PROPIOS</p>
    <strong>${seats < previousSeats ? 'El adelanto sale mal: pierdes escaños.' : seats > previousSeats ? 'El adelanto te da más escaños.' : 'Conservas tus escaños.'}</strong>
    ${cost ? `<div class="effect-chips">${effectChips(cost)}</div>` : ''}</div>`;
}

function supportBadge(seats) {
  const hint = `${seats} apoyos disponibles. Se necesitan ${LEGISLATIVE_MAJORITY} para aprobar.`;
  return `<span class="vote-badge ${seats >= LEGISLATIVE_MAJORITY ? 'vote-ready' : 'vote-short'}" title="${hint}"><span aria-hidden="true">${seats}/${LEGISLATIVE_MAJORITY}</span><span class="sr-only">${hint}</span></span>`;
}

function ballotOutcome(item) {
  const { optionId, yes, chosenYes, swing } = item.ballot;
  const decision = DECISIONS.find(entry => entry.id === item.decisionId);
  const choice = decision?.options.find(option => option.id === optionId);
  const enacted = item.optionId ? item.choice : 'Ninguna propuesta alcanzó la mayoría';
  const tally = chosenYes === undefined ? '' : ` · ${chosenYes}/${LEGISLATIVE_MAJORITY} votos`;
  const alternative = swing && !item.optionId ? decision?.options.find(option => option.id === swing.optionId) : null;
  const influence = chosenYes === undefined ? '' : swing
    ? item.optionId ? 'Tus escaños fueron decisivos para aprobar la medida.'
      : `Con tus escaños, «${esc(alternative?.label ?? swing.optionId)}» habría alcanzado ${swing.yes} votos.`
    : 'Con los demás votos tal como se emitieron, tus escaños no podían cambiar el resultado.';
  return `<p><strong>Tu voto:</strong> ${esc(choice?.label ?? optionId)}${tally}</p><p><strong>Resultado:</strong> ${esc(enacted)} · ${yes} votos${item.optionId ? '' : ' (mayor recuento)'}</p>${influence ? `<p>${influence}</p>` : ''}`;
}

function ballotHouseholds(item) {
  const { reactions, householdEffects, swing } = item.ballot ?? {};
  if (!reactions) return '';
  const enacted = Boolean(item.optionId);
  return `<section class="ballot-households">
    <h3>Repercusión por grupo</h3>
    <p>${enacted ? 'Efectos directos de la medida aprobada este trimestre, antes de otros cambios y de los topes de cada indicador.'
      : 'No se ha aplicado ninguna medida. La economía y los acontecimientos del trimestre siguen su curso.'}</p>
    <div class="social-grid">${Object.entries(HOUSEHOLDS).map(([key, { label }]) => {
      const { stance, result, change } = reactions[key];
      const effect = householdEffects?.[key];
      const impact = [];
      if (effect?.income) impact.push(`${signed(effect.income)} €/mes de renta real`);
      if (effect?.security) impact.push(`${signed(effect.security)} puntos de seguridad económica`);
      if (effect?.approval) impact.push(`${signed(effect.approval)} puntos de aprobación del Gobierno`);
      const responsibility = swing ? ` · Por ${enacted ? 'hacer posible la aprobación' : 'no sacar adelante la alternativa'}: ${signed(result)}` : '';
      const movement = change ? `${signed(change)} ${Math.abs(change) === 1 ? 'punto' : 'puntos'}` : 'sin cambios';
      return `<article class="social-group"><h4>${label}</h4>
        ${enacted ? `<p>Medida aprobada: ${impact.join(' · ') || 'sin efecto directo específico para este grupo'}.</p>` : ''}
        <p><strong>Opinión de tu partido: ${movement}.</strong></p>
        <p>Por tu postura: ${signed(stance)}${responsibility}.${roundOpinion(stance + result) !== change ? ' El saldo queda limitado a la escala de 0 a 100.' : ''}</p>
      </article>`;
    }).join('')}</div>
  </section>`;
}

function roundOpinion(value) {
  return Math.round(value * 10) / 10;
}

function renderDecision() {
  if (state.status === 'investiture') {
    if (state.elapsed === 0) renderOpeningInvestiture();
    else {
      renderInvestiture();
      if (state.earlyElection) $('#decision-title').insertAdjacentHTML('afterend', earlyElectionResult());
      const demand = getCabinetDemand(state);
      if (demand) $('#decision-panel [data-action="investiture"]').insertAdjacentHTML('beforebegin', coalitionCabinetNote(demand));
    }
    return;
  }
  if (state.status !== 'playing') {
    const election = state.election;
    const won = state.status === 'won';
    const continuing = state.status === 'lost' && state.inOpposition;
    $('#decision-panel').innerHTML = `<section class="election-card"><p class="eyebrow">LAS URNAS HAN HABLADO · LEGISLATURA ${state.term}</p><h2 id="decision-title" tabindex="-1">${won ? (state.inOpposition ? 'España te da<br>un mandato.' : 'España te da<br>otro mandato.') : continuing ? 'La oposición<br>continúa.' : 'Gobernar también<br>es saber salir.'}</h2><p>${won ? 'Has conseguido la confianza del Congreso para gobernar, con mayoría absoluta o con más síes que noes. El país conserva sus avances, deudas y desafíos.' : continuing ? 'No has obtenido la confianza del Congreso. Continúas en la oposición con los escaños obtenidos en las urnas.' : 'No has obtenido la confianza del Congreso en la investidura. Tu legado no desaparece: puedes revisar cada decisión que te ha traído hasta aquí.'}</p><div class="election-number">${election.seats}<small> / 350 escaños</small></div><div class="election-breakdown">Mayoría absoluta: 176 · Índice electoral: ${number(election.vote)} / 100${election.investiture ? ` · Investidura: ${election.investiture.yes} síes, ${election.investiture.no} noes y ${election.investiture.abstain} abstenciones` : ''}</div>${governmentMap(state, state.term)}<a class="country-link" href="#balance">Revisar el historial <span aria-hidden="true">↗</span></a><button class="primary-button" data-action="${won || continuing ? 'next-term' : 'restart'}">${won ? 'Formar el nuevo gobierno' : continuing ? 'Seguir en la oposición' : 'Volver a intentarlo'} <span aria-hidden="true">→</span></button></section>`;
    if (state.earlyElection) $('#decision-title').insertAdjacentHTML('afterend', earlyElectionResult());
    if (won) {
      const demand = getCabinetDemand(state);
      const ownMajority = election.seats >= LEGISLATIVE_MAJORITY;
      $('#decision-panel [data-action="next-term"]').insertAdjacentHTML('beforebegin', `<details id="term-cabinet" class="cabinet-chooser" open>
        <summary>${ownMajority ? 'Mayoría propia · Elige todos los ministerios' : 'Elige tus ministerios'}</summary>${coalitionCabinetNote(demand)}${cabinetFields(state.cabinet.ministers, demand)}</details>`);
    }
    return;
  }
  const decision = getDecision(state);
  const option = decision.options.find(item => item.id === selected);
  const last = state.history.at(-1);
  const lastResult = last ? `<div class="last-resolution"><p class="eyebrow">${last.ballot ? 'VOTACIÓN · TRIMESTRE ANTERIOR' : 'MEDIDA FIRMADA · TRIMESTRE ANTERIOR'}</p>${last.ballot ? ballotOutcome(last) : `<strong>${esc(last.choice)}</strong>`}<details><summary>Consultar sus consecuencias</summary>${ballotHouseholds(last)}<div class="effect-chips">${effectChips(last.changes)}</div>${last.events.length ? `<ul>${last.events.map(event => `<li>${esc(event)}</li>`).join('')}</ul>` : '<p>La economía ha evolucionado durante el trimestre.</p>'}</details></div>` : '';
  const chamber = getParliament(state);
  const ballot = decision.ballot;
  const listedOptions = decision.proposedOptions ?? decision.options;
  const stances = proposalStances(chamber, decision, ballot);
  const selectedMatches = option ? proposalSupportFor(chamber, option.id) : [];
  const seats = state.stats.seats;
  const noVote = decision.proposedOptions ? 'Sin recuento' : 'Sin votación';
  const optionCards = listedOptions.map((item, index) => {
    const chosen = item === option;
    const blocked = !ballot && item.requiresMajority && seats < LEGISLATIVE_MAJORITY;
    const total = ballot ? (ballot.support[item.id] ?? 0) + (chosen ? state.ownSeats : 0) : 0;
    const badge = ballot ? `<span class="vote-badge ${total >= LEGISLATIVE_MAJORITY ? 'vote-ready' : 'vote-short'}">${total}/${LEGISLATIVE_MAJORITY} votos</span>` : item.requiresMajority ? supportBadge(seats) : `<span class="vote-badge no-vote">${noVote}</span>`;
    return `<div class="option-wrap"><button class="option${chosen ? ' selected' : ''}" data-option="${item.id}" aria-pressed="${chosen}"${blocked ? ' disabled' : ''}>
      <span class="option-letter" aria-hidden="true">${String.fromCharCode(65 + index)}</span>
      <span class="option-content"><span class="option-status">${badge}${chosen ? '<span class="selection-check" aria-hidden="true">✓</span>' : ''}</span><strong>${esc(item.label)}</strong><small class="option-ideology">${esc(item.ideology.label)}</small><small>${esc(item.description)}</small><small><strong>Ventaja:</strong> ${esc(item.advantage)}</small><small><strong>Desventaja:</strong> ${esc(item.disadvantage)}</small></span></button>
      ${stanceMarks(stances[item.id], item.id)}</div>`;
  }).join('');
  const deadline = electionDeadline(state);
  const toVictory = state.elapsed + 1 === VICTORY_QUARTERS;
  const toBallot = !toVictory && state.elapsed + 1 === deadline;
  const termLength = deadline - legislatureStart(state);
  $('#decision-panel').innerHTML = `<article class="decision-card">${lastResult}
    <div class="decision-top"><span class="category-tag">${esc(decision.category)}</span><span class="decision-number">DECISIÓN ${String(state.turn + 1).padStart(2, '0')} / ${termLength}</span></div>
    <div class="decision-body"><h2 id="decision-title" tabindex="-1">${esc(decision.title)}</h2><p class="decision-brief">${esc(decision.brief)}</p><p class="decision-context">${esc(decision.context)}</p>
    <p class="decision-question">${ballot ? '¿QUÉ PROPUESTA APOYARÁ TU PARTIDO?' : '¿QUÉ CAMINO TOMARÁ TU GOBIERNO?'}</p>
    ${ballot ? `<div class="ballot-panel"><p><strong>Gobierno rival:</strong> ${ballot.government.map(id => esc(chamber.find(party => party.id === id)?.name ?? id)).join(' · ')}</p><p>Votos simulados de los demás partidos antes de tu voto:</p><ul>${ballot.votes.map(vote => `<li><span><span class="legend-dot" style="background:${esc(vote.color)}"></span>${esc(vote.name)} · ${vote.seats} escaños</span><strong>${esc(listedOptions.find(item => item.id === vote.optionId)?.label ?? vote.optionId)}</strong></li>`).join('')}</ul><p>Los totales a la derecha incluyen tus ${state.ownSeats} escaños solo en la opción seleccionada. Se necesitan ${LEGISLATIVE_MAJORITY} votos para aprobar una propuesta.</p></div>` : !decision.proposedOptions ? '<p class="decision-context"><strong>«Sin votación»:</strong> puedes firmar estas decisiones sin que el Congreso las apruebe.</p>' : ''}
    <p class="chart-description">Pulsa un punto para leer la postura simulada de ese partido: lleno = apoya; vacío = rechaza. No son posturas reales.</p>
    <div class="options" role="group" aria-label="${ballot ? 'Opciones de voto' : 'Opciones de gobierno'}">${optionCards}</div>
    <p id="party-stance-announcement" class="sr-only" aria-live="polite" aria-atomic="true"></p></div>
    <div class="decision-footer"><p class="preview-label">${option ? ballot ? 'Efectos de esta propuesta si resulta aprobada · antes de otros acontecimientos' : 'Al firmar y en los próximos trimestres · antes de otros acontecimientos' : 'Selecciona una medida para conocer sus efectos'}</p>
    ${option ? `${previewPolicy(option, state.elapsed + 1)}
      ${option.budget ? `<p class="delayed-note">Prioridades del presupuesto: ${Object.entries(option.budget).map(([key, value]) => `${esc(BUDGET_SECTORS[key].label)} ${value > 0 ? 'gana' : 'cede'} peso relativo`).join(' · ')}.</p>` : ''}
      ${selectedMatches.length ? `<p class="delayed-note"><strong>Fuentes de la propuesta:</strong> ${selectedMatches.map(party => source(party.url, party.title)).join(' · ')}</p>` : ''}` : ''}
    <div class="decision-submit"><span class="small">${state.earlyElection ? 'Elecciones anticipadas convocadas.' : toBallot ? 'El siguiente paso son las elecciones.' : 'Un trimestre. Una decisión. Sus consecuencias.'}</span><button class="primary-button" data-action="decide" ${!option ? 'disabled' : ''}>${ballot ? toVictory ? 'Votar y terminar la partida' : toBallot ? 'Votar e ir a las urnas' : 'Votar y avanzar trimestre' : toVictory ? 'Firmar y completar el mandato' : toBallot ? 'Firmar e ir a las urnas' : 'Firmar y avanzar trimestre'} <span aria-hidden="true">→</span></button></div>
    ${!state.inOpposition && canCallEarlyElection(state) ? '<button type="button" class="outline-button early-election-button" data-action="open-early-election" aria-haspopup="dialog">Convocar elecciones anticipadas</button>' : ''}</div></article>`;
}

function renderCountryPanel() {
  const pulse = (state.stats.services + state.stats.cohesion + state.stats.climate) / 3;
  const label = pulse >= 65 ? 'En avance' : pulse < 40 ? 'En tensión' : 'En equilibrio';
  $('#country-panel').innerHTML = `<div class="panel-heading"><div><h2>El pulso de España</h2><p class="panel-kicker">Un país en movimiento</p></div><span class="country-status"><span class="live-dot"></span>${label}</span></div><div class="map-wrapper">${mapSvg('map-desk', state.projects)}${mapKey}</div><p class="map-note">OBRAS EN SU UBICACIÓN · INDICADORES NACIONALES</p><p class="pulse-heading">MÁS ALLÁ DE LA ECONOMÍA</p><div class="pulse-metrics">${Object.entries(METRICS).map(([key, metric]) => `<div class="pulse-metric"><div class="pulse-meta"><span><button type="button" class="pulse-trigger" data-explain="${key}" aria-haspopup="dialog" aria-label="Explicar ${esc(metric.label)}">${esc(metric.label)} ⓘ</button>${metric.better < 0 ? ' · menos es mejor' : ''}</span><strong>${number(state.stats[key])}<span> ${esc(metric.unit)}</span></strong></div><div class="pulse-bar" role="meter" aria-label="${esc(metric.label)}" aria-valuemin="${metric.min}" aria-valuemax="${metric.max}" aria-valuenow="${state.stats[key]}"><span style="width:${(state.stats[key] - metric.min) / (metric.max - metric.min) * 100}%"></span></div></div>`).join('')}</div><a href="#pais" class="country-link">Ver el estado del país <span aria-hidden="true">↗</span></a>`;
}

function renderChart() {
  $('#trend-panel').innerHTML = `<div class="panel-heading"><h2>La huella de tus decisiones</h2><div class="chart-tabs" role="group" aria-label="Indicador del gráfico">${mainMetrics.map(key => `<button class="chart-tab ${chartMetric === key ? 'active' : ''}" data-chart="${key}" aria-pressed="${chartMetric === key}">${esc(METRICS[key].label)}</button>`).join('')}</div></div><label class="chart-scope-label" for="chart-scope">Periodo</label> <select id="chart-scope"><option value="current" ${chartScope === 'current' ? 'selected' : ''}>Legislatura actual</option>${Array.from({ length: Math.max(0, state.term - 1) }, (_, index) => index + 2).map(n => `<option value="${n}" ${chartScope === String(n) ? 'selected' : ''}>Últimas ${n} legislaturas</option>`).join('')}<option value="all" ${chartScope === 'all' ? 'selected' : ''}>Todo el historial</option></select>${metricExplanation(chartMetric)}${historicalChart(state, chartMetric, chartScope)}`;
}

function partyEmblem(logo) {
  return `<svg class="party-emblem" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${PARTY_LOGOS[logo].path}"/></svg>`;
}

function partyBadge(logo, initials) {
  return `<span class="party-badge" style="--party-color:${PLAYER_COLOR}" title="Logo: ${esc(PARTY_LOGOS[logo].label)}">${partyEmblem(logo)}<span>${esc(initials)}</span></span>`;
}

function voterReference() {
  const rows = PARTIES.filter(party => Object.hasOwn(VOTE_REFERENCE.groups, party.id)).map(party => {
    const { gender, age } = VOTE_REFERENCE.groups[party.id];
    return `<tr><th scope="row">${esc(party.name)}</th><td>${signed(gender)} pp</td><td>${signed(age)} pp</td></tr>`;
  }).join('');
  return `<details class="parliament-explainer"><summary>Brechas de voto por edad y género</summary>
    <p>Ateneo del Dato · ${esc(VOTE_REFERENCE.period)}. Son diferencias, no cuotas de voto. El juego pondera ambas brechas con el cambio proyectado de la composición adulta por edad y sexo (${source(DEMOGRAPHIC_REFERENCE.projectionUrl, 'INE')}); no estima participación ni cambia la primera cámara.</p>
    <table class="reference-table"><thead><tr><th scope="col">Partido</th><th scope="col">Mujeres − hombres</th><th scope="col">Mayores de 65 − jóvenes de 18 a 24</th></tr></thead><tbody>${rows}</tbody></table>
    <p>${source(VOTE_REFERENCE.url, 'Encuesta CIS de referencia')}</p></details>`;
}

function renderParliament() {
  const counted = countedElection();
  const forecast = counted ? null : electionForecast(state);
  const label = counted ? 'Recuento cerrado' : forecast.low >= 176 ? 'Mayoría probable' : forecast.high < 176 ? 'Requiere pactos' : 'Resultado abierto';
  const outlook = counted ? `${counted.seats}` : `${forecast.low}–${forecast.high}`;
  const chamber = getParliament(state);
  const { partyName, partyInitials, partyLogo } = state.identity;
  chamber.find(party => party.id === 'player').name = `${partyInitials} · ${partyName}`;
  const legend = chamber.map(party => {
    const own = party.id === 'player';
    const name = own ? `${partyBadge(partyLogo, partyInitials)}<span>${esc(partyName)}</span>` : esc(party.name);
    return `<li${own ? ' class="own-party"' : ''}><span class="legend-dot" style="background:${party.color}" aria-hidden="true"></span><span class="party-legend-name">${name}</span><strong>${party.seats}</strong></li>`;
  }).join('');
  const supports = state.election?.votes ? tallyInvestiture(chamber, state.election.votes).yes : state.election?.seats ?? state.stats.seats;
  const supportSummary = state.inOpposition && state.status === 'playing' ? 'En la oposición · los apoyos se cuentan en cada votación' : state.status === 'playing'
    ? `${supports} apoyos para votar medidas${supports < 176 ? ' · faltan votos para llegar a 176' : ''}`
    : `${supports} apoyos a la investidura`;
  const composition = state.opposition
    ? `<strong>Reparto simulado en las últimas elecciones.</strong> Principales problemas: ${state.opposition.issues.map(id => ELECTION_ISSUES[id].toLowerCase()).join(', ')}.`
    : `<strong>Reparto de referencia.</strong> Basado en los resultados del <a href="${ELECTION_REFERENCE.url}" target="_blank" rel="noopener noreferrer">${ELECTION_REFERENCE.date} (RTVE / Interior)</a> hasta las próximas elecciones de la partida.`;
  $('#parliament-panel').innerHTML = `<div class="panel-heading"><h2>El arte de la mayoría</h2><span class="panel-kicker">CONGRESO</span></div>${hemicycle(chamber)}<p class="seat-count">${state.ownSeats} <span>/ 350 escaños propios</span></p><p class="parliament-label">${state.ownSeats >= 176 ? 'Mayoría absoluta propia' : 'Sin mayoría propia'} · ${supportSummary}</p><ul class="party-legend">${legend}</ul><p class="parliament-source">${composition}</p><details class="parliament-explainer"><summary>¿Qué significa el apoyo político?</summary><p><strong>Escaños propios:</strong> los diputados marrones de tu partido. Cambian solo en elecciones.</p><p><strong>Apoyos parlamentarios:</strong> votos disponibles para aprobar reformas y Presupuestos. Pueden incluir otros partidos o ser menores que tus escaños si falla la disciplina de voto. El juego exige 176; conseguir apoyos no cambia la composición del Congreso.</p><p><strong>Investidura:</strong> puedes formar gobierno sin 176 si consigues más síes que noes en segunda votación; abstenerse no implica apoyar todas tus reformas.</p><p><strong>Aprobación:</strong> respaldo ciudadano, no diputados. El pronóstico electoral no cambia la cámara.</p><p>Un punto = un diputado. Los ${350 - state.ownSeats} escaños ajenos se reparten por restos mayores. Tras cada elección se usa la situación de los hogares, los sectores y los problemas nacionales; el reparto y los acuerdos no predicen resultados reales.</p></details><div class="forecast"><div>${counted ? 'Resultado electoral' : 'Si hoy hubiera elecciones'}<strong>${outlook} escaños propios</strong></div><span class="forecast-badge">${label}</span></div>`;
  if (!counted) {
    const debtPenalty = electoralDebtPenalty(state);
    if (debtPenalty) $('#parliament-panel').insertAdjacentHTML('beforeend',
      `<p class="debt-electoral bad">La previsión incluye ${pointFormat.format(-debtPenalty)} puntos electorales por la deuda.</p>`);
  }
  if (!counted && state.inOpposition) $('#parliament-panel').insertAdjacentHTML('beforeend',
    '<p class="chart-description">La previsión tiene en cuenta cómo reciben tus votos los hogares, según el peso de cada grupo. Puedes ver el saldo en <a href="#pais">La sociedad</a>.</p>');
  $('#parliament-panel').insertAdjacentHTML('beforeend', voterReference());
}

function renderCovertCampaign() {
  const panel = $('#covert-campaign');
  const offer = state.inOpposition ? null : covertCampaignOffer(state);
  panel.hidden = !offer;
  if (!offer) {
    panel.open = false;
    return;
  }
  const { activeFor, activeBonus, cost, bonus, chance, duration, blocked } = offer;
  const quarters = count => `${count} trimestre${count === 1 ? '' : 's'}`;
  $('#covert-campaign-details').innerHTML = `<p class="eyebrow">SOLO PARA PRESIDENCIA · FICCIÓN</p>
    ${activeFor ? `<p>La operación está en marcha. Aporta hasta <strong>+${number(activeBonus)} puntos</strong> a la estimación electoral durante ${quarters(activeFor)} más, si no sale a la luz. No se puede autorizar otra mientras siga activa.</p>` : `
    <p>Alguien deja una carpeta sin membrete en tu mesa. Una campaña sucia en redes haría daño a la oposición. La factura la pagaría el Estado.</p>
    <p><strong>Deuda: +${number(cost)} puntos de PIB.</strong> Hasta <strong>+${number(bonus)} puntos</strong> en la estimación electoral durante ${quarters(duration)}.</p>
    <p><strong>${number(chance * 100)} % de riesgo de filtración.</strong> Si sale a la luz, pierdes la ventaja y caen la aprobación, la confianza y la cohesión. En campaña el golpe es mayor.</p>
    <p>Con cada uso suben el coste y el riesgo y se reduce la ventaja.</p>
    ${blocked === 'debt' ? '<p>No queda margen de deuda para este gasto.</p>'
      : '<button type="button" class="danger-button" data-action="covert-campaign">Autorizar el gasto secreto</button>'}`}`;
}

function renderReforms() {
  $('.reforms-section').hidden = state.inOpposition;
  if (state.inOpposition) return;
  const playing = state.status === 'playing';
  const canPass = state.stats.seats >= LEGISLATIVE_MAJORITY;
  const badge = playing ? supportBadge(state.stats.seats) : '';
  $('#reforms').innerHTML = REFORMS.map(reform => {
    const approved = state.reforms.includes(reform.id);
    const reason = approved ? '✓ Reforma aprobada' : !playing ? 'Mandato finalizado' : state.reformUsed ? 'Siguiente trimestre' : !canPass ? `Necesitas ${LEGISLATIVE_MAJORITY} apoyos` : 'Llevar al Congreso →';
    const disabled = approved || !playing || state.reformUsed || !canPass;
    return `<article class="reform-card"><div class="reform-heading"><span class="reform-tag">${esc(reform.tag)}</span>${approved ? '' : badge}</div><h3>${esc(reform.name)}</h3><p>${esc(reform.description)}</p>${!approved ? previewPolicy(reform, state.elapsed) : ''}<button class="reform-button ${approved ? 'approved' : ''}" data-reform="${reform.id}" aria-label="${esc(reform.name)}: ${reason}" ${disabled ? 'disabled' : ''}>${reason}</button></article>`;
  }).join('');
}

function structuralPanel() {
  const { age65Share, affiliates, pensioners, ratio } = demographicOutlook(state.elapsed, state.stats.unemployment);
  const { readiness, risk, leverage } = foreignOutlook(state);
  const { irpfGDP, contributionsGDP } = currentGrowthImpact();
  const rows = IRPF_REFERENCE.groups.map(({ label, quota }) => `<tr><th scope="row">${esc(label)}</th><td>${number(quota)} %</td></tr>`).join('');
  return `<section class="panel structural-panel"><div class="panel-heading"><h2>Demografía, ingresos y capacidad del país</h2></div>
    <dl class="sector-grid">
      <div class="sector-item"><dt>Afiliados por pensionista</dt><dd><strong>${number(ratio)}</strong><small>${number(affiliates)} millones de afiliados · ${number(pensioners)} millones de pensionistas. Población de 65 o más años: ${number(age65Share)} % en el escenario.</small></dd></div>
      <div class="sector-item"><dt>Ingresos laborales simulados</dt><dd><strong>${number(irpfGDP)} % del PIB en IRPF</strong><small>Cotizaciones: ${number(contributionsGDP)} % del PIB. Más empleo eleva ambos ingresos, manteniendo el resto constante.</small></dd></div>
      <div class="sector-item"><dt>Posición exterior simulada</dt><dd><strong>${number(leverage)} / 100</strong><small>Capacidad de defensa: ${number(readiness)} / 100. Riesgo anual de escalada: ${number(risk)} %. La capacidad tarda en ajustarse al gasto disponible.</small></dd></div>
      <div class="sector-item"><dt>Interrupción de suministro eléctrico</dt><dd><strong>${number(gridRisk(state))} % anual</strong><small>Probabilidad del juego, vinculada a la capacidad energética. Las interrupciones afectan a fábricas, actividad y costes.</small></dd></div>
    </dl>
    <p class="chart-description">La jubilación del baby boom presiona el presupuesto con el paso de los años. Bases: ${source(DEMOGRAPHIC_REFERENCE.affiliatesUrl, 'Afiliación')}, ${source(DEMOGRAPHIC_REFERENCE.pensionersUrl, 'Pensionistas')} y ${source(DEMOGRAPHIC_REFERENCE.projectionUrl, 'Proyección de población del INE')}. ${esc(DEMOGRAPHIC_REFERENCE.period)}.</p>
    <details class="parliament-explainer"><summary>¿Quién aporta la cuota del IRPF?</summary>
      <p>${esc(IRPF_REFERENCE.period)}. Son porcentajes de la cuota total, no tipos impositivos ni grupos de toda la población. Base: ${number(IRPF_REFERENCE.declarations)} declaraciones.</p>
      <table class="reference-table"><thead><tr><th scope="col">Declaraciones ordenadas por ingresos</th><th scope="col">Parte de la cuota</th></tr></thead><tbody>${rows}</tbody></table>
      <p>${source(IRPF_REFERENCE.url, 'Datos de base de la Agencia Tributaria')}</p></details>
    <details class="parliament-explainer"><summary>Otras referencias de Ateneo del Dato</summary>
      ${ATENEO_REFERENCES.filter(item => item.url !== IRPF_REFERENCE.url && item.url !== VOTE_REFERENCE.url).map(item => `<p>${source(item.url, item.title)} · ${esc(item.period)}. ${esc(item.detail)}</p>`).join('')}</details>
  </section>`;
}

function renderCountryDetails(society) {
  $('#country-details').innerHTML = Object.entries(METRICS).map(([key, metric]) => {
    const delta = Math.round((state.stats[key] - metric.start) * 10) / 10;
    return `<article class="detail-card"><h2><button type="button" class="detail-trigger" data-explain="${key}" aria-haspopup="dialog">${esc(metric.label)}</button></h2><div class="detail-value">${key === 'growth' ? signed(state.stats[key]) : number(state.stats[key])} <small>${esc(metric.unit)}</small></div><p>${esc(metric.description)}</p><span class="delta ${tone(key, delta)}">${signed(delta)} ${['growth', 'unemployment', 'debt'].includes(key) ? 'pp' : key === 'seats' ? 'escaños' : 'puntos'} desde que llegaste al Gobierno</span><span class="detail-action" aria-hidden="true">Explicación e historial ↗</span></article>`;
  }).join('') + `<section class="panel national-map"><div class="panel-heading"><h2>Las obras que cambian el país</h2></div><p class="chart-description">Canarias en recuadro; las obras se sitúan por localidad. Los indicadores son nacionales.</p>${mapSvg('map-country', state.projects)}${mapKey}<details><summary>Obras y ubicaciones</summary>${state.projects.filter(p => p.infrastructure).map(p => `<p>${esc(p.name)} · ${p.infrastructure.locations.map(id => esc(LOCATIONS[id].label)).join(', ')} · ${p.status === 'completed' ? 'terminada' : 'en obra'}</p>`).join('') || '<p>Aún no has iniciado infraestructuras físicas.</p>'}</details><p class="chart-description">Cartografía: Natural Earth, dominio público.</p></section>` + sectorsPanel() + society + structuralPanel() + growthPanel();
}

function renderVictory() {
  const { years, quarters, legislatures, completedLegislatures, indicators, scandals } = getVictorySummary(state);
  const time = `${years} años${quarters ? ` y ${quarters} ${quarters === 1 ? 'trimestre' : 'trimestres'}` : ''}`;
  const termLabel = completedLegislatures === legislatures ? 'Legislaturas completas' : `Legislaturas · ${completedLegislatures} completas`;
  $('#view-victory').innerHTML = `<article class="election-card victory-card">
    <p class="eyebrow">PARTIDA COMPLETADA · MODO ${GAME_MODES[state.mode].label}</p>
    <h1 id="victory-title" tabindex="-1">${state.inOpposition ? 'Fin de la partida.' : 'Has ganado.'}</h1>
    <p>${state.inOpposition ? 'Han transcurrido 30 años y sigues en la oposición. Esta partida queda cerrada.' : 'Alcanzaste el objetivo de gobierno. Esta partida queda cerrada.'}</p>
    <dl class="victory-grid"><div><dt>Tiempo transcurrido</dt><dd>${time}</dd></div><div><dt>${termLabel}</dt><dd>${legislatures}</dd></div></dl>
    <div class="victory-actions"><button class="primary-button" data-action="restart">Empezar una nueva partida →</button><a class="country-link" href="#balance">Revisar el historial →</a></div>
    <h2>El país que dejas</h2>
    <dl class="victory-grid">${Object.entries(METRICS).map(([key, metric]) =>
      `<div><dt>${esc(metric.label)}</dt><dd>${valueLabel(key, indicators[key])}</dd></div>`).join('')}</dl>
    <h2>Escándalos que salieron a la luz</h2>
    ${scandals.length ? `<ul class="victory-scandals">${scandals.map(({ turn, text }) =>
      `<li><strong>${dateLabel(turn - 1)}</strong> · ${esc(text)}</li>`).join('')}</ul>` : '<p>No salió a la luz ningún escándalo durante el mandato.</p>'}
  </article>`;
}

function renderHistory() {
  const closed = state.status === 'victory';
  const forecast = closed || state.election ? null : electionForecast(state);
  const seats = closed ? state.ownSeats : state.election?.seats ?? `${forecast.low}–${forecast.high}`;
  const seatLabel = closed ? 'Escaños propios al cierre' : state.election ? 'Escaños en las urnas' : 'Previsión de escaños';
  $('#legacy-summary').innerHTML = `<div class="legacy-overview"><div><strong>${state.elapsed}</strong><span>Trimestres transcurridos</span></div><div><strong>${state.reforms.length}</strong><span>Reformas estructurales</span></div><div><strong>${number(state.stats.approval)}%</strong><span>Aprobación actual</span></div><div><strong>${seats}</strong><span>${seatLabel}</span></div></div>`;
  const completedTerms = Array.from({ length: completedLegislatures(state) }, (_, i) => i + 1);
  if (!state.inOpposition) $('#legacy-summary').innerHTML += `<div class="ideology-history">${completedTerms.map(term => governmentMap(state, term)).join('')}</div>`;
  $('#history').innerHTML = state.history.length ? [...state.history].reverse().map(item => {
    const date = period(item.turn - 1);
    const social = item.ballot?.reactions ? `<details><summary>Opinión y efectos de la votación</summary>${ballotHouseholds(item)}</details>` : '';
    return `<article class="history-item"><span class="history-period">${date.year} · TRIMESTRE ${date.quarter} / ${esc(item.category.toUpperCase())}</span><h2>${esc(item.title)}</h2>${item.ballot ? ballotOutcome(item) : `<p class="chosen-policy">${esc(item.choice)}</p>`}${social}<div class="effect-chips">${effectChips(item.changes)}</div>${item.events.length ? `<ul>${item.events.map(event => `<li>${esc(event)}</li>`).join('')}</ul>` : ''}${item.breakdown ? `<details><summary>Desglose de contribuciones</summary>${Object.entries({ policy: 'Medida', cabinet: 'Gabinete', delayed: 'Proyectos', economy: 'Economía', event: 'Acontecimientos', society: 'Sociedad', election: 'Coste del adelanto electoral' }).map(([key, label]) => item.breakdown[key] ? `<p>${label}</p><div class="effect-chips">${effectChips(item.breakdown[key]) || '<span>Sin cambios</span>'}</div>` : '').join('')}</details>` : ''}</article>`;
  }).join('') : `<div class="empty-history"><h2>Tu historia está por escribir.</h2><p>${state.inOpposition ? 'Tus votos, los resultados y sus consecuencias' : 'Las medidas que firmes y sus consecuencias'} quedarán registrados aquí. El primer capítulo te espera en el despacho.</p><a href="#despacho">Tomar mi primera decisión →</a></div>`;
}

function renderAll() {
  if (state.status === 'victory') {
    $('#header-term').textContent = 'PARTIDA COMPLETADA';
    renderVictory();
    renderHistory();
    return;
  }
  const date = period(state.elapsed);
  $('#header-term').textContent = `LEGISLATURA ${String(state.term).padStart(2, '0')}`;
  const { partyName, presidentName, partyInitials, partyLogo } = state.identity;
  $('#government-identity').innerHTML = `${partyBadge(partyLogo, partyInitials)}<span>${state.inOpposition ? 'Liderazgo de la oposición' : 'Presidencia'}: ${esc(presidentName)} · Partido: ${esc(partyName)} · Modo ${GAME_MODES[state.mode].label}</span>`;
  $('.breadcrumb').firstChild.nextSibling.textContent = state.inOpposition ? ' OPOSICIÓN ' : ' PRESIDENCIA DEL GOBIERNO ';
  $('#view-despacho .page-subtitle').textContent = state.inOpposition ? 'Tu partido vota en el Congreso mientras gobiernan otros.' : 'Gobernar es elegir. Y toda elección deja una huella.';
  const dateContext = state.status === 'playing' ? 'AÑO ' + (Math.floor(state.turn / 4) + 1) + (state.inOpposition ? ' DE LEGISLATURA' : ' DE MANDATO') :
    state.elapsed === 0 ? 'INVESTIDURA INICIAL' : 'RESULTADO ELECTORAL';
  $('#date-stamp').innerHTML = `<strong>${date.year}<span class="date-divider"></span>T${date.quarter}</strong><p>${dateContext}</p>`;
  const toVictory = VICTORY_QUARTERS - state.elapsed;
  const deadline = electionDeadline(state);
  const toElection = deadline - state.elapsed;
  const termLength = deadline - legislatureStart(state);
  const clock = state.status !== 'playing' ? 'La ciudadanía ha decidido' : state.earlyElection ? 'Urnas anticipadas en 1 trimestre' : toVictory <= toElection
    ? `${toVictory} ${toVictory === 1 ? 'trimestre' : 'trimestres'} para ${state.inOpposition ? 'el final' : 'la victoria'}`
    : `${toElection} ${toElection === 1 ? 'trimestre' : 'trimestres'} para las urnas`;
  $('#sidebar-term').innerHTML = `<p class="eyebrow">${state.inOpposition ? 'EL RELOJ DE LA LEGISLATURA' : 'EL RELOJ DE TU GOBIERNO'}</p><strong>Legislatura ${String(state.term).padStart(2, '0')}</strong><div class="term-progress" role="progressbar" aria-label="Progreso de la legislatura" aria-valuenow="${state.turn}" aria-valuemin="0" aria-valuemax="${termLength}"><span style="width:${state.turn / termLength * 100}%"></span></div><div class="term-meta"><span>${clock}</span><span>${state.turn}/${termLength}</span></div>`;
  const society = socialPanel();
  renderMetrics(); renderDecision(); renderCountryPanel(); renderChart(); renderParliament(); renderReforms(); renderCountryDetails(society); renderHistory();
  $('#budget-panel').innerHTML = budgetChart(state);
  $('#debt-panel').innerHTML = debtChart(state);
  $('#desk-social').innerHTML = society;
  $('#desk-projects').innerHTML = projectsPanel();
  renderCovertCampaign();
  renderCabinet();
}

function showView() {
  const route = location.hash.slice(1);
  const closed = state?.status === 'victory';
  const view = closed && route !== 'balance' ? 'victory' : ['despacho', 'pais', 'balance'].includes(route) ? route : 'despacho';
  const configuring = setupMode !== null;
  $('#government-setup').hidden = !configuring;
  $('#setup-game-mode').hidden = setupMode !== 'new';
  $('#setup-cabinet').hidden = setupMode !== 'new' || GAME_MODES[$('#game-mode').value].seats < LEGISLATIVE_MAJORITY;
  $('#new-button').hidden = configuring;
  $('.main-nav').hidden = configuring;
  $('.nav-caption').hidden = configuring;
  $('#sidebar-term').hidden = configuring || closed;
  $('#save-button').textContent = state ? 'Guardar partida' : 'Importar partida';
  $('#save-now').disabled = !state;
  $('#export-save').disabled = !state;
  if (configuring) {
    const replacing = setupMode === 'new' && state !== null;
    $('#header-term').textContent = 'IDENTIDAD DEL GOBIERNO';
    $('#setup-title').textContent = setupMode === 'resume' ? 'Completa tu identidad' : $('#game-mode').value === 'hard' ? 'Forma tu partido' : 'Forma tu gobierno';
    $('#setup-description').textContent = setupMode === 'resume'
      ? 'Completa la identidad de tu gobierno para continuar desde donde lo dejaste.'
      : replacing
        ? 'Al confirmar, la partida actual se sustituirá por una nueva.'
        : 'Elige los nombres, las siglas y el logo con los que entrarás en el despacho y en el Congreso.';
    $('#setup-submit').textContent = setupMode === 'resume' ? 'Continuar partida' : 'Empezar partida';
    $('#setup-cancel').hidden = !replacing;
  }
  document.querySelectorAll('.view').forEach(section => { section.hidden = configuring || section.id !== `view-${view}`; });
  document.querySelectorAll('[data-view]').forEach(link => {
    link.hidden = closed && link.dataset.view === 'pais';
    const active = link.dataset.view === (view === 'victory' ? 'despacho' : view);
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
  });
}

function commitAction(nextState, message, selection = null) {
  state = nextState;
  openingCabinetDraft = null;
  selected = selection;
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

function renderModeHint() {
  const mode = GAME_MODES[$('#game-mode').value];
  const opposition = $('#game-mode').value === 'hard';
  $('#game-mode-hint').textContent = `${mode.seats} escaños propios. ${mode.description}`;
  const cabinet = $('#setup-cabinet');
  const ownMajority = mode.seats >= LEGISLATIVE_MAJORITY;
  cabinet.hidden = setupMode !== 'new' || !ownMajority;
  cabinet.open = !cabinet.hidden;
  cabinet.querySelector('summary').textContent = 'Mayoría propia · Elige todos los ministerios';
  $('#setup-title').textContent = opposition ? 'Forma tu partido' : 'Forma tu gobierno';
  $('label[for="president-name"]').textContent = opposition ? 'Nombre del líder o la líder del partido' : 'Nombre del presidente o presidenta';
}

function resetGovernmentForm() {
  $('#setup-form').reset();
  if (setupMode === 'new') $('#setup-cabinet-fields').innerHTML = cabinetFields();
  if (setupMode === 'resume' && state.identity) {
    $('#party-name').value = state.identity.partyName;
    $('#president-name').value = state.identity.presidentName;
  }
  $('#setup-error').textContent = '';
  renderPartyPreview();
  renderModeHint();
}

function startNewGameSetup() {
  setupMode = 'new';
  resetGovernmentForm();
  showView();
  window.scrollTo({ top: 0 });
  $('#party-name').focus();
}

$('#game-mode').innerHTML = Object.entries(GAME_MODES).map(([id, mode]) => `<option value="${id}">${mode.label}</option>`).join('');
$('#game-mode').addEventListener('change', renderModeHint);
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
    const profiles = starting && !$('#setup-cabinet').hidden ? chosenCabinet($('#setup-cabinet-fields')) : undefined;
    named = nameGovernment(starting ? null : state, Object.fromEntries(new FormData(event.currentTarget)), profiles);
  } catch (error) {
    $('#setup-error').textContent = error.message;
    return;
  }
  if (starting) {
    storageProtected = false;
    chartScope = 'current';
  }
  setupMode = null;
  commitAction(named, !starting ? 'Puedes continuar tu mandato.' :
    named.status === 'investiture' ? 'Negocia los apoyos para formar gobierno.' : 'Ya puedes tomar tu primera decisión.');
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
  openingCabinetDraft = null;
  selected = null;
  chartScope = 'current';
  $('#import-save').value = '';
  $('#confirm-import').disabled = true;
  $('#import-message').textContent = '';
  setupMode = setupFor(state);
  const savedImported = persist();
  if (setupMode) resetGovernmentForm();
  else renderAll();
  if (state.status === 'victory') location.hash = 'despacho';
  showView();
  $('#save-dialog').close();
  if (setupMode) $(state.identity ? '#party-initials' : '#party-name').focus();
  else if (state.status === 'victory') $('#victory-title').focus();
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
  const id = event.target.dataset.ministerProfile;
  if (id) {
    const ministry = event.target.closest('.cabinet-ministry');
    const button = ministry.querySelector('[data-action="reshuffle"]');
    const profile = event.target.value;
    if (event.target.closest('#opening-cabinet')) (openingCabinetDraft ??= {})[id] = profile;
    if (button) button.disabled = profile === button.dataset.current;
    ministry.querySelector('[data-minister-preview]').innerHTML = button?.disabled ? '' : ministerPreview(id, profile);
    return;
  }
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
$('#cabinet-panel').addEventListener('toggle', event => { if (event.currentTarget.open) renderCabinet(); });
$('#early-election-dialog form').addEventListener('submit', event => {
  if (event.submitter?.value !== 'call') return;
  event.preventDefault();
  $('#early-election-dialog').close();
  commitAction(callEarlyElection(state), 'Convocatoria firmada. Tras la próxima decisión, el país irá a las urnas.', selected);
  $('#decision-title').focus();
});
  $('#early-election-help').textContent = `La legislatura dura hasta ${TERMS} trimestres. Si gobiernas, tras ${MIN_EARLY_ELECTION_TURN} puedes adelantar las urnas desde el despacho. Si pierdes escaños propios, el adelanto te cuesta aprobación, confianza y cohesión.`;
$('#help-button').addEventListener('click', () => $('#help-dialog').showModal());
$('#new-button').addEventListener('click', startNewGameSetup);

$('#main').addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button || button.disabled) return;
  if (button.dataset.explain) {
    openMetric(button.dataset.explain);
  } else if (button.dataset.partyStance) {
    togglePartyStance(button);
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
    commitAction(passReform(state, reform.id), `El Congreso aprueba «${reform.name}». Sus efectos ya forman parte del país.`, selected);
  } else if (button.dataset.action === 'open-early-election') {
    const forecast = electionForecast(state);
    $('#early-election-forecast').textContent = `Tienes ${state.ownSeats} escaños propios. La previsión actual es de ${forecast.low}–${forecast.high}; no garantiza el resultado.`;
    $('#early-election-cost').innerHTML = effectChips(EARLY_ELECTION_BACKLASH);
    $('#early-election-dialog').showModal();
  } else if (button.dataset.action === 'reshuffle') {
    const select = button.closest('.cabinet-ministry').querySelector('[data-minister-profile]');
    const id = select.dataset.ministerProfile;
    commitAction(reshuffleMinister(state, id, select.value), `Has remodelado la cartera de ${PORTFOLIOS[id].label}.`, selected);
    $('#cabinet-panel summary').focus({ preventScroll: true });
  } else if (button.dataset.action === 'covert-campaign') {
    commitAction(authorizeCovertCampaign(state), 'Gasto autorizado. La operación queda fuera de acta por ahora.', selected);
    $('#covert-campaign summary').focus({ preventScroll: true });
  } else if (button.dataset.action === 'decide' && selected) {
    const result = decide(state, selected);
    if (result.status === 'victory') {
      commitAction(result, result.inOpposition ? 'Han transcurrido 30 años. La partida ha terminado.' : 'Has completado el objetivo de gobierno.');
      showView();
      $('#victory-title').focus();
      return;
    }
    const exposed = result.covertCampaign?.exposed && !state.covertCampaign?.exposed;
    const wasOpposition = state.inOpposition;
    commitAction(result, wasOpposition ? 'Votación celebrada. Consulta el resultado del trimestre.' : exposed ? 'La prensa destapa la operación. Consulta el impacto en Tu legado.'
      : result.election && state.earlyElection ? 'Las urnas anticipadas ya tienen resultado.'
        : result.cabinet !== state.cabinet ? 'Una filtración salpica al gabinete. Puedes revisar al titular en el despacho.'
          : 'Medida firmada. El país avanza un trimestre; consulta las consecuencias o sigue gobernando.');
    $('#decision-title').focus({ preventScroll: true });
    if (matchMedia('(max-width: 720px)').matches) $('#decision-panel').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  } else if (button.dataset.action === 'opening-investiture') {
    commitAction(resolveInvestiture(state, chosenCabinet($('#opening-cabinet'))), 'Pacto inicial aprobado. Ya puedes tomar tu primera decisión.');
    $('#decision-title').focus({ preventScroll: true });
  } else if (button.dataset.action === 'investiture') {
    const result = resolveInvestiture(state);
    commitAction(result, result.status === 'won' ? 'Investidura aprobada. Se aplican las concesiones pactadas.' : 'Investidura rechazada. No se pagan las concesiones.');
    $('#decision-title').focus({ preventScroll: true });
  } else if (button.dataset.action === 'next-term') {
    const continuing = state.status === 'lost' && state.inOpposition;
    commitAction(nextTerm(state, continuing ? undefined : chosenCabinet($('#term-cabinet'))), continuing ? 'Continúas en la oposición con los nuevos escaños.' : 'Nuevo gobierno formado. Las consecuencias de tu mandato siguen contigo.');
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
