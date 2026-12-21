import {
  COALITION_PORTFOLIOS, MINISTER_PROFILES, PORTFOLIOS, RESHUFFLE_COST, formCabinet, implicateMinister,
  mediaLeakPortfolio, newMinister, quarterlyCabinetImpact, validCabinet, validProfile,
} from './cabinet.js';
import { DECISIONS, METRICS, REFORMS, EVENTS, GAME_MODES } from './content.js';
import { COVERT_CAMPAIGN_SCANDAL } from './scandals.js';
import { SCANDALS } from './scandals.js';
import { allocateParliament, simulateOpposition, tallyInvestiture, ELECTION_ISSUES, INITIAL_BUDGET, BUDGET_SECTORS, PARTIES, PARTY_LOGOS, redistributeBudget } from './politics.js';
import { LOCATIONS } from './geography.js';
import { HOUSEHOLDS, SECTORS, SECTOR_BASE, SECTOR_MIN, SECTOR_MAX } from './economy.js';

const TERMS = 16;
export const VICTORY_QUARTERS = 30 * 4;
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const round = n => Math.round(n * 10) / 10;
const decisionById = new Map(DECISIONS.map(item => [item.id, item]));
const reformById = new Map(REFORMS.map(item => [item.id, item]));
const scandalById = new Map(SCANDALS.map(item => [item.id, item]));
const SCANDAL_CHANCE = .7;
const SCANDAL_TRUST_THRESHOLD = 40;
const SCANDAL_LEAK_PREFIX = 'Filtración: ';
const LOW_TRUST_SCANDAL_FACTOR = 1.5;
const LEAK_DELAYS = [3, 4];
const createSectors = () => Object.fromEntries(Object.keys(SECTORS).map(id => [id, SECTOR_BASE]));
const STAGES = ['policy', 'delayed', 'economy', 'event', 'society'];

function random(seed) {
  let value = seed >>> 0;
  value ^= value << 13;
  value ^= value >>> 17;
  value ^= value << 5;
  return { seed: value >>> 0, value: (value >>> 0) / 4294967296 };
}

function makeDeck(seed, firstTerm, history = [], elapsed = 0) {
  const lastAsked = new Map();
  for (const item of history) {
    const id = item.decisionId || DECISIONS.find(decision => decision.title === item.title)?.id;
    if (id) lastAsked.set(id, item.turn);
  }
  const eligible = DECISIONS.filter(item => !firstTerm || item.id !== 'housing');
  const ids = eligible.map(item => item.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const roll = random(seed);
    seed = roll.seed;
    const j = Math.floor(roll.value * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  // Prioritize long-cycle questions as soon as they are due, rather than starving them randomly.
  ids.sort((a, b) => {
    const priority = id => decisionById.get(id).repeatYears && lastAsked.has(id) ? lastAsked.get(id) : Infinity;
    return priority(a) - priority(b);
  });
  const deck = firstTerm ? ['housing'] : [];
  while (deck.length < TERMS) {
    const index = ids.findIndex(id => {
      const decision = decisionById.get(id);
      return !decision.repeatYears || !lastAsked.has(id) ||
        elapsed + deck.length + 1 - lastAsked.get(id) >= decision.repeatYears * 4;
    });
    if (index < 0) throw new Error('No hay suficientes preguntas disponibles para esta legislatura.');
    deck.push(ids.splice(index, 1)[0]);
  }
  return { deck, seed };
}

function apply(stats, effects, factor = 1) {
  for (const [key, delta] of Object.entries(effects)) {
    const metric = METRICS[key];
    const value = clamp(stats[key] + delta * factor, metric.min, metric.max);
    stats[key] = key === 'seats' ? Math.round(value) : round(value);
  }
}

function applySectorEffects(stats, sectors, effects, factor = 1) {
  if (!effects) return sectors;
  const next = { ...sectors };
  let weightedChange = 0;
  for (const [id, delta] of Object.entries(effects)) {
    next[id] = round(clamp(sectors[id] + delta * factor, SECTOR_MIN, SECTOR_MAX));
    weightedChange += (next[id] - sectors[id]) * SECTORS[id].weight;
  }
  // Solo cuenta el cambio de actividad, una vez; el nivel no se vuelve a sumar cada trimestre.
  if (weightedChange !== 0) apply(stats, { growth: weightedChange * .12 });
  return next;
}

function difference(before, after) {
  const result = {};
  for (const key of Object.keys(METRICS)) {
    const delta = round(after[key] - before[key]);
    if (delta !== 0) result[key] = delta;
  }
  return result;
}

function requirePlaying(state) {
  if (state.status !== 'playing') throw new Error('El mandato ha terminado.');
}

function createGroups(stats) {
  return Object.fromEntries(Object.entries(HOUSEHOLDS).map(([key, group]) => [key, {
    approval: stats.approval,
    income: group.income,
    security: round(clamp(group.security + (stats.services - 58) * .3 - (stats.unemployment - 11.2) * group.exposure, 0, 100)),
  }]));
}

export function growthImpact(stats) {
  const debtGrowth = -stats.growth * .18;
  const debtBase = .35;
  const debtServices = (stats.services - 60) * .015;
  return {
    growth: stats.growth,
    unemployment: -stats.growth * .06,
    debtGrowth, debtBase, debtServices,
    debtTotal: debtGrowth + debtBase + debtServices,
    incomeRates: Object.fromEntries(Object.entries(HOUSEHOLDS).map(([key, group]) => [key, stats.growth / 4 * group.participation])),
  };
}

function mergeGroupEffects(target, additions) {
  if (!additions) return;
  for (const [key, effects] of Object.entries(additions)) {
    const group = target[key] ||= {};
    for (const [metric, amount] of Object.entries(effects)) group[metric] = (group[metric] || 0) + amount;
  }
}

function updateGroups(previous, before, stats, effects, incomeRates = null) {
  let approval = 0;
  const groups = {};
  for (const [key, config] of Object.entries(HOUSEHOLDS)) {
    const extra = effects?.[key] || {};
    const old = previous[key];
    groups[key] = {
      approval: round(clamp(old.approval + stats.approval - before.approval + (extra.approval || 0), 0, 100)),
      income: round(clamp(old.income * (1 + (incomeRates?.[key] || 0) / 100) + (extra.income || 0), 0, 50000)),
      security: round(clamp(old.security - (stats.unemployment - before.unemployment) * config.exposure + (stats.services - before.services) * config.exposure * .3 + (extra.security || 0), 0, 100)),
    };
    approval += groups[key].approval * config.weight;
  }
  stats.approval = round(approval);
  return groups;
}

function schedule(name, id, started, delayed, infrastructure) {
  return {
    id: `${id}-${started}`, name, started, due: started + delayed.turns,
    effects: delayed.effects, text: delayed.text,
    ...(delayed.groupEffects ? { groupEffects: delayed.groupEffects } : {}),
    ...(delayed.sectorEffects ? { sectorEffects: delayed.sectorEffects } : {}),
    ...(infrastructure ? { infrastructure } : {}),
    status: 'pending', completedAt: null,
  };
}

const validGameMode = mode => typeof mode === 'string' && Object.hasOwn(GAME_MODES, mode);

export function createGame(seed = Date.now(), mode = 'easy', profiles) {
  if (!validGameMode(mode)) throw new Error('Modo de juego desconocido.');
  const normalizedSeed = (Number(seed) >>> 0) || 2028;
  const { deck, seed: nextSeed } = makeDeck(normalizedSeed, true);
  const stats = Object.fromEntries(Object.entries(METRICS).map(([key, metric]) => [key, metric.start]));
  stats.seats = GAME_MODES[mode].seats;
  const election = mode === 'medium' ? { seats: stats.seats, vote: round(stats.seats / 3.5), term: 1, won: null, votes: {} } : null;
  const groups = createGroups(stats);
  return {
    version: 3, seed: nextSeed, term: 1, turn: 0, elapsed: 0,
    mode, ownSeats: stats.seats, opposition: null, budget: { ...INITIAL_BUDGET }, budgetSince: 0, policyLog: [],
    sectors: createSectors(), sectorsSince: 0,
    status: election ? 'investiture' : 'playing', stats, groups, societySince: 0, deck, projects: [], reforms: [], reformUsed: false,
    quarterNotes: [], history: [], timeline: [{ turn: 0, stats: { ...stats }, groups }], election,
    cabinet: formCabinet({ profiles }),
  };
}

function validGovernmentName(name) {
  return typeof name === 'string' && name.length > 0 && name.length <= 60 &&
    name === name.trim() && !/\p{Cc}/u.test(name);
}

function validPartyInitials(initials) {
  return typeof initials === 'string' && initials.length <= 10 && /^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u.test(initials) &&
    initials === initials.toUpperCase().normalize('NFC');
}

function validPartyLogo(logo) {
  return typeof logo === 'string' && Object.hasOwn(PARTY_LOGOS, logo);
}

export function nameGovernment(state, { partyName, presidentName, partyInitials, partyLogo, mode }, profiles) {
  const identity = {
    partyName: typeof partyName === 'string' ? partyName.trim() : partyName,
    presidentName: typeof presidentName === 'string' ? presidentName.trim() : presidentName,
    partyInitials: typeof partyInitials === 'string' ? partyInitials.trim().toUpperCase().normalize('NFC') : partyInitials,
    partyLogo,
  };
  if (!validGovernmentName(identity.partyName)) throw new Error('Escribe un nombre de partido válido (de 1 a 60 caracteres).');
  if (!validGovernmentName(identity.presidentName)) throw new Error('Escribe un nombre válido para la presidencia (de 1 a 60 caracteres).');
  if (!validPartyInitials(identity.partyInitials)) throw new Error('Escribe siglas de 1 a 10 caracteres: letras y números, con guiones entre ellos.');
  if (!validPartyLogo(identity.partyLogo)) throw new Error('Elige un logo del catálogo.');
  return { ...(state ?? createGame(undefined, mode, profiles)), identity };
}

function amplifyScandalLosses(effects) {
  const amplified = {};
  for (const [metric, delta] of Object.entries(effects)) amplified[metric] = delta < 0 ? delta * LOW_TRUST_SCANDAL_FACTOR : delta;
  return amplified;
}

function scandalForQuarter(state, decision) {
  const turn = state.elapsed + 1;
  if (turn % 4 !== 3 || decision.repeatYears || decision.debtRelief || decision.id === 'budget' || decision.id === 'electric-grid') return null;
  // Solo hay una oportunidad en T3. Una filtración del T3 anterior ocupa el cupo de este año.
  if (state.history[turn - 4 - 1]?.scandalLeakDue !== undefined) return null;
  // El sorteo del caso no consume la semilla de los acontecimientos ordinarios.
  const roll = random(state.seed + Math.imul(turn, 0x9e3779b9)).value;
  if (roll >= SCANDAL_CHANCE) return null;
  const seen = new Set();
  for (const { decisionId } of state.history) {
    if (!scandalById.has(decisionId)) continue;
    seen.add(decisionId);
    if (seen.size === SCANDALS.length) return null;
  }
  const available = SCANDALS.filter(item => !seen.has(item.id));
  const scandal = available[Math.floor(roll * available.length / SCANDAL_CHANCE)];
  if (state.stats.trust >= SCANDAL_TRUST_THRESHOLD) return scandal;
  return { ...scandal, options: scandal.options.map(option => ({ ...option, effects: amplifyScandalLosses(option.effects) })) };
}

function leakDueFrom(turn) {
  const campaign = Math.ceil(turn / TERMS) * TERMS - 1;
  return LEAK_DELAYS.includes(campaign - turn) ? campaign : turn + LEAK_DELAYS[0];
}

function scandalLeakingAt(history, turn) {
  for (const delay of LEAK_DELAYS) {
    const origin = history[turn - delay - 1];
    if (origin?.scandalLeakDue === turn) return origin;
  }
  return null;
}

function publishScandal(stats, events, { title, leak }, duringCampaign = false) {
  const trustFactor = stats.trust < SCANDAL_TRUST_THRESHOLD ? LOW_TRUST_SCANDAL_FACTOR : 1;
  apply(stats, leak.effects, trustFactor * (duringCampaign ? 1.5 : 1));
  events.push(`${SCANDAL_LEAK_PREFIX}«${title}». ${leak.text}${duringCampaign ? ' En plena campaña, el impacto es mayor.' : ''}`);
}

const isPublicLeak = text => text.startsWith(SCANDAL_LEAK_PREFIX);

function hadScandalThisYear(history, elapsed) {
  for (let index = elapsed - 4; index < elapsed - 1; index++) {
    const { decisionId, events } = history[index];
    if (scandalById.has(decisionId) || events.some(isPublicLeak)) return true;
  }
  return false;
}

export function getDecision(state) {
  if (state.status !== 'playing') return null;
  const decision = decisionById.get(state.deck[state.turn]);
  const scandal = scandalForQuarter(state, decision);
  if (scandal) return scandal;
  if (decision.id !== 'budget') return decision;

  const { ownSeats, stats: { seats } } = state;
  const ownMajority = ownSeats >= 176;
  const canPass = seats >= 176;
  const context = canPass ? 'Puedes aprobar las cuentas sin buscar más votos. Pactar una propuesta más amplia o contener el gasto sigue siendo una elección política.'
    : 'La partida exige 176 apoyos para aprobar unas cuentas nuevas. Puedes buscar más apoyos o mantener las cuentas vigentes.';
  const brief = canPass
    ? ownMajority
      ? `Tu partido tiene mayoría absoluta con ${ownSeats} escaños propios y cuentas con ${seats} apoyos efectivos para los Presupuestos.`
      : `Con ${ownSeats} escaños propios y ${seats} apoyos efectivos, ya tienes los votos necesarios para aprobar los Presupuestos.`
    : `Tu partido tiene ${ownSeats} escaños propios, pero solo ${seats} apoyos efectivos para los Presupuestos.`;
  return {
    ...decision, brief, context,
    title: canPass ? '¿Qué Presupuestos quieres aprobar?' : decision.title,
    options: canPass ? decision.options : decision.options.filter(option => !option.requiresMajority),
  };
}

export function getParliament(state) {
  return allocateParliament(state.ownSeats, state.opposition?.weights);
}

export function getCabinetDemand(state, chamber) {
  if (state.mode !== 'medium' || state.ownSeats >= 176 || !state.election?.votes) return null;
  let partner;
  for (const party of chamber ?? getParliament(state)) {
    const vote = state.election.votes[party.id];
    if (party.seats > (partner?.seats ?? 0) && (vote === 'yes' || vote === 'abstain') && party.id !== 'player') partner = party;
  }
  return partner ? { partyId: partner.id, portfolio: COALITION_PORTFOLIOS[partner.id] } : null;
}

function cabinetConcession({ partyId, portfolio }) {
  return `El socio ${PARTIES.find(party => party.id === partyId).name} asume la cartera de ${PORTFOLIOS[portfolio].label}.`;
}

export function reshuffleMinister(state, portfolio, profile) {
  requirePlaying(state);
  if (typeof portfolio !== 'string' || !Object.hasOwn(PORTFOLIOS, portfolio) || !validProfile(profile)) {
    throw new Error('Elige una cartera y un perfil válidos.');
  }
  const { cabinet, elapsed } = state;
  if (cabinet.coalition?.portfolio === portfolio) throw new Error('El socio de gobierno controla esta cartera.');
  if (cabinet.reshuffleTurn === elapsed) throw new Error('Solo puedes cesar a un ministro por trimestre.');
  const incumbent = cabinet.ministers[portfolio];
  if (incumbent.profile === profile) throw new Error('Elige otro perfil para sustituir al titular.');
  const stats = { ...state.stats };
  apply(stats, { cohesion: -RESHUFFLE_COST });
  const loss = round(state.stats.cohesion - stats.cohesion);
  const timeline = state.timeline.slice();
  timeline[timeline.length - 1] = { ...timeline.at(-1), stats };
  return {
    ...state, stats, timeline,
    cabinet: { ...cabinet, reshuffleTurn: elapsed, ministers: { ...cabinet.ministers, [portfolio]: newMinister(profile, elapsed) } },
    quarterNotes: [...state.quarterNotes,
      `Cesas al titular de ${PORTFOLIOS[portfolio].label} y nombras un perfil ${MINISTER_PROFILES[profile].label.toLowerCase()}. Cohesión: −${loss.toLocaleString('es-ES')}.`],
  };
}

function campaignEndLimit(elapsed) {
  const election = elapsed - elapsed % TERMS + TERMS;
  return elapsed < VICTORY_QUARTERS ? Math.min(election, VICTORY_QUARTERS) : election;
}

const campaignDuration = elapsed => Math.min(4, campaignEndLimit(elapsed) - elapsed);
const campaignReviewAt = started => Math.min(started + 2, campaignEndLimit(started));
const campaignBonus = uses => 3 / uses;
const campaignLeakChance = uses => uses / (uses + 3);

function activeCampaignQuarters(campaign, elapsed) {
  return campaign && !campaign.exposed ? Math.max(0, campaign.started + campaignDuration(campaign.started) - elapsed) : 0;
}

export function covertCampaignOffer(state) {
  if (state.status !== 'playing') return null;
  const campaign = state.covertCampaign;
  const uses = (campaign?.uses ?? 0) + 1;
  const cost = (uses + 1) * 6 / 10;
  const activeFor = activeCampaignQuarters(campaign, state.elapsed);
  const blocked = activeFor ? 'active' : round(state.stats.debt + cost) > METRICS.debt.max ? 'debt' : null;
  return {
    uses, cost, blocked, activeFor, activeBonus: activeFor ? campaignBonus(campaign.uses) : 0,
    bonus: campaignBonus(uses), chance: campaignLeakChance(uses), duration: campaignDuration(state.elapsed),
  };
}

export function authorizeCovertCampaign(state) {
  requirePlaying(state);
  const { uses, cost, blocked } = covertCampaignOffer(state);
  if (blocked === 'active') throw new Error('Ya hay una operación en marcha.');
  if (blocked === 'debt') throw new Error('No hay margen en la deuda pública para autorizar el gasto.');
  const stats = { ...state.stats };
  apply(stats, { debt: cost });
  const timeline = state.timeline.slice();
  timeline[timeline.length - 1] = { ...timeline.at(-1), stats };
  return { ...state, stats, timeline, covertCampaign: { uses, started: state.elapsed, exposed: false } };
}

export function electionForecast(state) {
  const { approval, trust, cohesion } = state.stats;
  const campaign = state.covertCampaign;
  const bonus = activeCampaignQuarters(campaign, state.elapsed) ? campaignBonus(campaign.uses) : 0;
  const vote = round(clamp(approval * .6 + trust * .2 + cohesion * .2 + bonus, 0, 100));
  const seats = clamp(Math.round(vote * 3.5), 0, 350);
  return { vote, seats, low: Math.max(0, seats - 16), high: Math.min(350, seats + 16) };
}

export function passReform(state, reformId) {
  requirePlaying(state);
  const reform = reformById.get(reformId);
  if (!reform) throw new Error('Reforma desconocida.');
  if (state.reforms.includes(reformId)) throw new Error('Esta reforma ya está aprobada.');
  if (state.reformUsed) throw new Error('Solo puedes aprobar una reforma por trimestre.');
  if (state.stats.seats < 176) throw new Error('Necesitas una mayoría de 176 escaños.');
  const stats = { ...state.stats };
  apply(stats, reform.effects);
  const sectors = applySectorEffects(stats, state.sectors, reform.sectorEffects);
  const groups = updateGroups(state.groups, state.stats, stats, reform.groupEffects);
  const projects = reform.delayed ? [...state.projects, schedule(reform.name, reform.id, state.elapsed, reform.delayed, reform.infrastructure)] : state.projects;
  return {
    ...state, stats, groups, sectors, projects, reformUsed: true, reforms: [...state.reforms, reformId],
    budget: redistributeBudget(state.budget, reform.budget),
    policyLog: [...state.policyLog, { id: reform.id, type: 'reform', term: state.term, turn: state.elapsed, ideology: reform.ideology }],
    quarterNotes: [...state.quarterNotes, `El Congreso aprueba «${reform.name}».`],
    timeline: [...state.timeline.slice(0, -1), { turn: state.elapsed, stats: { ...stats }, groups }],
  };
}

export function decide(state, optionId) {
  requirePlaying(state);
  const decision = getDecision(state);
  const option = decision.options.find(item => item.id === optionId);
  if (!option) throw new Error('Esta opción no pertenece a la decisión actual.');
  const stats = { ...state.stats };
  const elapsed = state.elapsed + 1;
  const turn = state.turn + 1;
  const scandalLeakDue = option.risksLeak && random(state.seed + Math.imul(elapsed, 0x85ebca6b)).value < decision.leak.chance
    ? leakDueFrom(elapsed) : undefined;
  const events = [...state.quarterNotes];
  const breakdown = {};
  const groupEffects = {};
  let seed = state.seed;
  let before = { ...stats };
  apply(stats, option.effects);
  let sectors = applySectorEffects(stats, state.sectors, option.sectorEffects);
  mergeGroupEffects(groupEffects, option.groupEffects);
  breakdown.policy = difference(before, stats);
  before = { ...stats };
  const applyQuarterImpact = project => {
    apply(stats, project.effects);
    sectors = applySectorEffects(stats, sectors, project.sectorEffects);
    mergeGroupEffects(groupEffects, project.groupEffects);
  };
  let cabinet = state.cabinet;
  const cabinetImpact = quarterlyCabinetImpact(cabinet);
  if (cabinetImpact) {
    applyQuarterImpact(cabinetImpact);
    breakdown.cabinet = difference(before, stats);
    before = { ...stats };
  }
  const projects = state.projects.map(project => {
    if (project.status !== 'pending' || project.due > elapsed) return project;
    applyQuarterImpact(project);
    events.push(project.text);
    return { ...project, status: 'completed', completedAt: elapsed };
  });
  breakdown.delayed = difference(before, stats);
  if (option.delayed) projects.push(schedule(option.label, option.id, elapsed, option.delayed, option.infrastructure));
  before = { ...stats };
  const growthReport = growthImpact(stats);
  apply(stats, { unemployment: growthReport.unemployment, debt: growthReport.debtTotal });
  if (stats.unemployment > 15 || stats.growth < 0) apply(stats, { approval: -1.2 });
  if (stats.services >= 70) apply(stats, { approval: .4 });
  if (stats.debt > 130) apply(stats, { trust: -1, growth: -.1 });
  breakdown.economy = difference(before, stats);
  before = { ...stats };
  if (turn % 4 === 0) {
    const roll = random(seed);
    seed = roll.seed;
    const event = EVENTS[Math.floor(roll.value * EVENTS.length)];
    const mitigated = event.mitigator && stats[event.mitigator] >= 65;
    const factor = mitigated ? .5 : 1;
    apply(stats, event.effects, factor);
    sectors = applySectorEffects(stats, sectors, event.sectorEffects, factor);
    events.push(event.title + (mitigated ? ' La preparación del país amortigua el impacto.' : ''));
    if (event.delayed) projects.push(schedule(event.title, event.id || event.title, elapsed, event.delayed));
  }
  const exposed = scandalLeakingAt(state.history, elapsed);
  if (exposed) {
    const incident = scandalById.get(exposed.decisionId);
    publishScandal(stats, events, incident);
    const implicated = implicateMinister(cabinet, incident.portfolio, exposed.turn, incident.title);
    if (implicated !== cabinet) {
      events.push(`El titular de ${PORTFOLIOS[incident.portfolio].label} queda salpicado y desgastará al Gobierno mientras siga en el cargo.`);
      cabinet = implicated;
    }
  }
  let covertCampaign = state.covertCampaign;
  // La revisión es determinista y se hace antes del recuento, incluso si se autoriza en T16.
  if (covertCampaign && elapsed === campaignReviewAt(covertCampaign.started) &&
      random(state.seed + Math.imul(elapsed, 0x27d4eb2d)).value < campaignLeakChance(covertCampaign.uses)) {
    publishScandal(stats, events, COVERT_CAMPAIGN_SCANDAL, turn >= TERMS - 1);
    covertCampaign = { ...covertCampaign, exposed: true };
  }
  if (turn % 4 === 0) {
    const portfolio = mediaLeakPortfolio(cabinet, random(state.seed + Math.imul(elapsed, 0x165667b1)).value);
    if (portfolio && !events.some(isPublicLeak) && !hadScandalThisYear(state.history, elapsed)) {
      const area = PORTFOLIOS[portfolio].label;
      const title = `Contratos de imagen en ${area}`;
      publishScandal(stats, events, {
        title,
        leak: {
          text: `Una auditoría revela pagos sin justificar en la campaña de imagen del ministerio. El titular de ${area} queda salpicado.`,
          effects: { approval: -3, trust: -2, cohesion: -1 },
        },
      });
      cabinet = implicateMinister(cabinet, portfolio, elapsed, title);
    }
  }
  breakdown.event = difference(before, stats);
  before = { ...stats };
  const groups = updateGroups(state.groups, state.stats, stats, groupEffects, growthReport.incomeRates);
  breakdown.society = difference(before, stats);
  const changes = difference(state.stats, stats);
  let election = null;
  let opposition = state.opposition;
  let status = elapsed === VICTORY_QUARTERS ? 'victory' : 'playing';
  if (turn === TERMS) {
    const roll = random(seed);
    seed = roll.seed;
    const forecast = electionForecast({ stats, elapsed: state.elapsed, covertCampaign });
    const seats = clamp(forecast.seats + Math.floor(roll.value * 17) - 8, 0, 350);
    election = { seats, vote: forecast.vote, won: seats >= 176 ? true : null, term: state.term, votes: {} };
    status = seats >= 176 ? 'won' : 'investiture';
    opposition = simulateOpposition(stats, groups, sectors);
    if (seats >= 176) election.investiture = tallyInvestiture(allocateParliament(seats, opposition.weights), {});
    events.push(`Elecciones: tu partido obtiene ${seats} escaños. ${seats >= 176 ? 'Consigues la reelección por mayoría absoluta.' : 'Se abre la negociación de investidura; puedes gobernar con apoyos o abstenciones.'}`);
  }
  return {
    ...state, seed, turn, elapsed, stats, groups, sectors, projects, status, election, opposition, reformUsed: false, quarterNotes: [],
    ownSeats: election ? election.seats : state.ownSeats,
    budget: redistributeBudget(state.budget, option.budget),
    cabinet,
    ...(covertCampaign && { covertCampaign }),
    policyLog: decision.leak ? state.policyLog : [...state.policyLog, { id: option.id, type: 'decision', term: state.term, turn: elapsed, ideology: option.ideology }],
    history: [...state.history, {
      turn: elapsed, decisionId: decision.id, optionId: option.id, title: decision.title, category: decision.category,
      choice: option.label, changes, events, breakdown, growthReport,
      ...(scandalLeakDue === undefined ? {} : { scandalLeakDue }),
    }],
    timeline: [...state.timeline, { turn: elapsed, stats: { ...stats }, groups }],
  };
}

export function setInvestitureVote(state, partyId, vote) {
  if (state.status !== 'investiture') throw new Error('No hay una investidura pendiente.');
  if (state.elapsed === 0) {
    if (!PARTIES.some(party => party.id === partyId) || !['yes', 'no'].includes(vote)) throw new Error('Acuerdo de investidura inválido.');
    const votes = { ...state.election.votes };
    if (vote === 'yes') votes[partyId] = vote;
    else delete votes[partyId];
    if (Object.keys(votes).length > GAME_MODES.medium.partners) throw new Error('El pacto inicial admite hasta dos socios.');
    return { ...state, election: { ...state.election, votes } };
  }
  if (!PARTIES.some(party => party.id === partyId) || !['yes', 'no', 'abstain'].includes(vote)) throw new Error('Acuerdo de investidura inválido.');
  return { ...state, election: { ...state.election, votes: { ...state.election.votes, [partyId]: vote } } };
}

export function resolveInvestiture(state) {
  if (state.status !== 'investiture') throw new Error('No hay una investidura pendiente.');
  if (state.elapsed === 0) {
    const { yes } = tallyInvestiture(getParliament(state), state.election.votes);
    if (yes < 176) throw new Error('El pacto inicial requiere 176 votos afirmativos.');
    // El pacto compromete una mayoría para las cuentas, no un cheque en blanco de los socios.
    const stats = { ...state.stats, seats: 176 };
    const coalition = getCabinetDemand(state);
    return {
      ...state, status: 'playing', election: null, stats, timeline: [{ ...state.timeline[0], stats }],
      cabinet: formCabinet({ previous: state.cabinet, coalition }),
      quarterNotes: [`Investidura inicial: ${yes} diputados la respaldan. El pacto compromete 176 apoyos para las cuentas.`, cabinetConcession(coalition)],
    };
  }
  const investiture = tallyInvestiture(getParliament(state), state.election.votes);
  return { ...state, status: investiture.won ? 'won' : 'lost', election: { ...state.election, won: investiture.won, investiture } };
}

export function nextTerm(state, profiles) {
  if (state.status !== 'won') throw new Error('Necesitas ganar la reelección para continuar.');
  const { deck, seed } = makeDeck(state.seed, false, state.history, state.elapsed);
  const stats = { ...state.stats, seats: state.election.investiture?.yes ?? state.election.seats };
  const last = state.timeline.at(-1);
  let timeline = state.timeline;
  if (last.stats.seats !== stats.seats) {
    timeline = timeline.slice();
    timeline[timeline.length - 1] = { ...last, stats };
  }
  const coalition = getCabinetDemand(state);
  const cabinet = formCabinet({ profiles, elapsed: state.elapsed, previous: state.cabinet, coalition });
  return { ...state, seed, deck, stats, timeline, cabinet, term: state.term + 1, turn: 0, status: 'playing',
    election: null, reformUsed: false, quarterNotes: coalition ? [cabinetConcession(coalition)] : [] };
}

export function debtProjection(state) {
  const stats = { ...state.stats };
  let sectors = state.sectors;
  const currentEnd = state.term * TERMS;
  const nextEnd = currentEnd + TERMS;
  const points = [{ turn: state.elapsed, debt: stats.debt }];
  const cabinetImpact = quarterlyCabinetImpact(state.cabinet);
  for (let turn = state.elapsed + 1; turn <= nextEnd; turn++) {
    // El gabinete en funciones pesa antes de los proyectos que vencen en el trimestre.
    for (let index = cabinetImpact ? -1 : 0; index < state.projects.length; index++) {
      const project = index === -1 ? cabinetImpact : state.projects[index];
      if (index >= 0 && (project.status !== 'pending' || project.due !== turn)) continue;
      apply(stats, project.effects);
      sectors = applySectorEffects(stats, sectors, project.sectorEffects);
    }
    apply(stats, { debt: growthImpact(stats).debtTotal });
    if (stats.debt > 130) apply(stats, { growth: -.1 });
    points.push({ turn, debt: stats.debt });
  }
  return { points, currentEnd, nextEnd };
}

export function getChartData(state, metric, scope = 'current') {
  if (!Object.hasOwn(METRICS, metric)) throw new Error('Indicador histórico desconocido.');
  let start = 0;
  let label = 'Toda la historia';
  if (scope === 'current') {
    start = (state.term - 1) * TERMS;
    label = `Legislatura ${state.term}`;
  } else if (scope !== 'all') {
    const count = Number(scope);
    if (!Number.isInteger(count) || count < 1) throw new Error('Alcance histórico inválido.');
    start = Math.max(0, state.term - count) * TERMS;
    label = `Últimas ${Math.min(count, state.term)} legislaturas`;
  }
  const points = state.timeline.slice(start);
  const last = points.at(-1);
  // Los guardados anteriores no registraban los nuevos apoyos hasta el primer turno.
  if (metric === 'seats' && state.term > 1 && state.turn === 0 && last.stats.seats !== state.stats.seats) {
    points[points.length - 1] = { ...last, stats: { ...last.stats, seats: state.stats.seats } };
  }
  return { start, end: state.elapsed, label, points };
}

export function getVictorySummary(state) {
  const scandals = [];
  for (const { turn, decisionId, choice, events } of state.history) {
    const incident = scandalById.get(decisionId);
    if (incident) scandals.push({ turn, text: `Caso: «${incident.title}». ${choice}` });
    for (const text of events) if (isPublicLeak(text)) scandals.push({ turn, text });
  }
  return {
    years: Math.floor(state.elapsed / 4), quarters: state.elapsed % 4,
    legislatures: Math.ceil(state.elapsed / TERMS), completedLegislatures: Math.floor(state.elapsed / TERMS),
    indicators: state.stats, scandals,
  };
}

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = value => typeof value === 'string' && value.length <= 800;
const int = value => Number.isSafeInteger(value) && value >= 0;
const finite = value => typeof value === 'number' && Number.isFinite(value);
function validStats(stats) {
  return record(stats) && Object.entries(METRICS).every(([key, metric]) =>
    finite(stats[key]) && stats[key] >= metric.min && stats[key] <= metric.max && (key !== 'seats' || Number.isInteger(stats[key])));
}
function validEffects(effects) {
  return record(effects) && Object.entries(effects).every(([key, value]) => Object.hasOwn(METRICS, key) && finite(value) && Math.abs(value) <= 400);
}
function validGroups(groups) {
  return record(groups) && Object.keys(HOUSEHOLDS).every(key => {
    const item = groups[key];
    return record(item) && finite(item.approval) && item.approval >= 0 && item.approval <= 100 && finite(item.income) && item.income >= 0 && item.income <= 50000 && finite(item.security) && item.security >= 0 && item.security <= 100;
  });
}
function validGroupEffects(effects) {
  return effects === undefined || (record(effects) && Object.entries(effects).every(([key, group]) =>
    Object.hasOwn(HOUSEHOLDS, key) && record(group) && Object.entries(group).every(([metric, value]) =>
      ['approval', 'income', 'security'].includes(metric) && finite(value) && Math.abs(value) <= (metric === 'income' ? 10000 : 100))));
}
function validGrowth(report) {
  return record(report) && ['growth', 'unemployment', 'debtGrowth', 'debtBase', 'debtServices', 'debtTotal'].every(key => finite(report[key]) && Math.abs(report[key]) <= 1000) && record(report.incomeRates) && Object.keys(HOUSEHOLDS).every(key => finite(report.incomeRates[key]) && Math.abs(report.incomeRates[key]) <= 100);
}
function validOpeningInvestiture(state) {
  const result = state.election;
  return state.mode === 'medium' && state.ownSeats === GAME_MODES.medium.seats && state.stats.seats === state.ownSeats &&
    record(result) && result.term === 1 && result.seats === state.ownSeats && result.vote === round(result.seats / 3.5) &&
    result.won === null && result.investiture === undefined && record(result.votes) &&
    Object.keys(result.votes).length <= GAME_MODES.medium.partners &&
    Object.entries(result.votes).every(([id, vote]) => vote === 'yes' && PARTIES.some(party => party.id === id));
}

function validCovertCampaign(state) {
  const campaign = state.covertCampaign;
  return campaign === undefined || (record(campaign) &&
    int(campaign.started) && campaign.started <= state.elapsed &&
    (campaign.started < state.elapsed || state.status === 'playing' || state.status === 'victory') &&
    int(campaign.uses) && campaign.uses >= 1 && campaign.uses - 1 <= campaign.started &&
    typeof campaign.exposed === 'boolean' && (!campaign.exposed || campaignReviewAt(campaign.started) <= state.elapsed));
}

function validHistory(item, index) {
  if (!record(item) || item.turn !== index + 1 || !text(item.title) || !text(item.category) || !text(item.choice) || !validEffects(item.changes) || !Array.isArray(item.events) || !item.events.every(text)) return false;
  if (item.scandalLeakDue !== undefined && (item.turn % 4 !== 3 || item.scandalLeakDue !== leakDueFrom(item.turn) ||
      !scandalById.get(item.decisionId)?.options.some(option => option.id === item.optionId && option.risksLeak))) return false;
  if (item.growthReport !== undefined && !validGrowth(item.growthReport)) return false;
  if (item.breakdown !== undefined) {
    if (!record(item.breakdown) || !STAGES.every(key => validEffects(item.breakdown[key])) ||
        (item.breakdown.cabinet !== undefined && !validEffects(item.breakdown.cabinet))) return false;
    for (const key of Object.keys(METRICS)) {
      const total = STAGES.reduce((sum, stage) => sum + (item.breakdown[stage][key] || 0), item.breakdown.cabinet?.[key] ?? 0);
      if (round(total - (item.changes[key] || 0)) !== 0) return false;
    }
  }
  return true;
}
function validSectorEffects(effects) {
  return effects === undefined || (record(effects) && Object.entries(effects).every(([id, value]) =>
    Object.hasOwn(SECTORS, id) && finite(value) && Math.abs(value) <= SECTOR_MAX - SECTOR_MIN));
}

function validProject(project, elapsed) {
  return record(project) && validInfrastructure(project.infrastructure) && text(project.id) && project.id.length > 0 && text(project.name) && text(project.text) && int(project.started) && project.started <= elapsed && int(project.due) && project.due > project.started && project.due <= project.started + TERMS && validEffects(project.effects) && validGroupEffects(project.groupEffects) && validSectorEffects(project.sectorEffects) &&
    ((project.status === 'pending' && project.due > elapsed && project.completedAt === null) || (project.status === 'completed' && project.completedAt === project.due && project.due <= elapsed));
}

function validInfrastructure(value) {
  return value === undefined || (record(value) && text(value.kind) && value.kind.length > 0 &&
    Array.isArray(value.locations) && value.locations.length > 0 && value.locations.every(id => Object.hasOwn(LOCATIONS, id)) &&
    new Set(value.locations).size === value.locations.length);
}

function legacyOwnSeats(state) {
  if (state.election) return state.election.seats;
  for (let i = state.history.length - 1; i >= 0; i--) {
    if (state.history[i].turn % TERMS !== 0) continue;
    for (const event of state.history[i].events) {
      const match = /^Elecciones: tu (?:bloque|partido) obtiene (\d+) escaños\./.exec(event);
      if (match && Number(match[1]) <= 350) return Number(match[1]);
    }
  }
  // Antes de la primera elección solo conocemos la composición inicial, no los pactos.
  return METRICS.seats.start;
}

function upgrade(state) {
  return {
    ...state, version: 3, ownSeats: legacyOwnSeats(state),
    budget: { ...INITIAL_BUDGET }, budgetSince: state.elapsed, policyLog: [],
  };
}

function validOpposition(opposition, elapsed) {
  if (opposition == null) return true;
  return elapsed >= TERMS && record(opposition) && record(opposition.weights) &&
    Object.keys(opposition.weights).length === PARTIES.length && PARTIES.every(({ id }) => {
      const weight = opposition.weights[id];
      return int(weight) && weight > 0 && weight <= 100000;
    }) && Array.isArray(opposition.issues) && opposition.issues.length === 3 &&
    new Set(opposition.issues).size === 3 && opposition.issues.every(id => typeof id === 'string' && Object.hasOwn(ELECTION_ISSUES, id));
}

function validSectors(state) {
  if (state.sectors === undefined && state.sectorsSince === undefined) return true;
  return record(state.sectors) && int(state.sectorsSince) && state.sectorsSince <= state.elapsed &&
    Object.keys(state.sectors).length === Object.keys(SECTORS).length &&
    Object.keys(SECTORS).every(id => finite(state.sectors[id]) && state.sectors[id] >= SECTOR_MIN && state.sectors[id] <= SECTOR_MAX);
}

function initializeEconomy(state) {
  if (state.sectors !== undefined) return state;
  return { ...state, sectors: createSectors(), sectorsSince: state.elapsed, opposition: state.opposition ?? null };
}

function validPolitics(state) {
  if (!int(state.ownSeats) || state.ownSeats > 350 || (state.election && state.ownSeats !== state.election.seats) ||
      !record(state.budget) || Object.keys(state.budget).length !== Object.keys(BUDGET_SECTORS).length ||
      !Object.keys(BUDGET_SECTORS).every(key => finite(state.budget[key]) && state.budget[key] >= 0 && state.budget[key] <= 100) ||
      Math.abs(Object.values(state.budget).reduce((a, b) => a + b, 0) - 100) > .001 ||
      !int(state.budgetSince) || state.budgetSince > state.elapsed || !Array.isArray(state.policyLog)) return false;
  return state.policyLog.every(entry => record(entry) && int(entry.term) && entry.term >= 1 && entry.term <= state.term &&
    int(entry.turn) && entry.turn >= (entry.term - 1) * TERMS && entry.turn <= Math.min(entry.term * TERMS, state.elapsed) &&
    ['decision', 'reform'].includes(entry.type) && text(entry.id) &&
    (entry.type === 'reform' ? reformById.has(entry.id) : DECISIONS.some(d => d.options.some(o => o.id === entry.id))) &&
    record(entry.ideology) && ['economic', 'social'].every(key => finite(entry.ideology[key]) && Math.abs(entry.ideology[key]) <= 100) &&
    text(entry.ideology.label));
}

function migrateLegacy(state) {
  const { pending, ...rest } = state;
  const groups = createGroups(state.stats);
  const delayedPolicies = [...DECISIONS.flatMap(item => item.options), ...REFORMS];
  const projects = pending.map((item, index) => {
    const policy = delayedPolicies.find(policy => policy.delayed?.text === item.text);
    const started = Math.max(0, item.due - (policy?.delayed.turns || item.due - state.elapsed + 1));
    return { id: `legacy-${index}-${item.due}`, name: policy?.label || policy?.name || 'Inversión del mandato anterior', started, due: item.due, effects: item.effects, text: item.text, status: 'pending', completedAt: null };
  });
  return { ...rest, version: 2, groups, societySince: state.elapsed, projects };
}

export function loadGame(raw) {
  const state = readGame(raw);
  return state && state.elapsed >= VICTORY_QUARTERS && state.status !== 'victory'
    ? { ...state, status: 'victory', election: null }
    : state;
}

function readGame(raw) {
  if (typeof raw !== 'string' || raw.length > 5000000) return null;
  let state;
  try { state = JSON.parse(raw); } catch { return null; }
  if (!record(state) || ![1, 2, 3].includes(state.version) || !int(state.seed) || state.seed > 4294967295 || state.seed === 0 || !int(state.term) || state.term < 1 || !int(state.turn) || state.turn > TERMS || !int(state.elapsed) || state.elapsed !== (state.term - 1) * TERMS + state.turn || !validStats(state.stats)) return null;
  if (state.identity !== undefined) {
    if (!record(state.identity)) return null;
    const { partyName, presidentName, partyInitials, partyLogo } = state.identity;
    if (!validGovernmentName(partyName) || !validGovernmentName(presidentName)) return null;
    // Los guardados anteriores solo incluían los nombres.
    if ((partyInitials !== undefined || partyLogo !== undefined) &&
        (!validPartyInitials(partyInitials) || !validPartyLogo(partyLogo))) return null;
  }
  if (!Array.isArray(state.deck) || state.deck.length !== TERMS || new Set(state.deck).size !== TERMS ||
      !state.deck.every((id, index) => decisionById.has(id) || (index < state.turn && scandalById.has(id)))) return null;
  if (!Array.isArray(state.reforms) || !state.reforms.every(id => reformById.has(id)) || new Set(state.reforms).size !== state.reforms.length || typeof state.reformUsed !== 'boolean') return null;
  if (!Array.isArray(state.quarterNotes) || !state.quarterNotes.every(text)) return null;
  if (!validCovertCampaign(state)) return null;
  if (state.mode === undefined) state.mode = 'easy';
  if (!validGameMode(state.mode)) return null;
  if (state.cabinet === undefined) state.cabinet = formCabinet();
  if (!validCabinet(state.cabinet, state.elapsed, state.mode, state.status)) return null;
  if (!Array.isArray(state.history) || state.history.length !== state.elapsed || !state.history.every(validHistory)) return null;
  if (!Array.isArray(state.timeline) || state.timeline.length !== state.elapsed + 1 || !state.timeline.every((item, index) => record(item) && item.turn === index && validStats(item.stats) && (item.groups === undefined || validGroups(item.groups)))) return null;
  if (!validOpposition(state.opposition, state.elapsed) || !validSectors(state)) return null;
  if (state.status === 'victory') {
    if (state.elapsed < VICTORY_QUARTERS || state.election !== null) return null;
  } else if (state.elapsed === 0 && state.status === 'investiture') {
    if (!validOpeningInvestiture(state)) return null;
  } else if (state.turn < TERMS) {
    if (state.status !== 'playing' || state.election !== null) return null;
  } else {
    const result = state.election;
    if (!record(result) || !int(result.seats) || result.seats > 350 || !finite(result.vote) || result.vote < 0 || result.vote > 100 || result.term !== state.term) return null;
    if (state.version < 3 || result.votes === undefined) {
      if (result.won !== (result.seats >= 176) || state.status !== (result.won ? 'won' : 'lost')) return null;
    } else {
      if (!record(result.votes) || !Object.entries(result.votes).every(([id, vote]) => PARTIES.some(p => p.id === id) && ['yes', 'no', 'abstain'].includes(vote))) return null;
      const tally = tallyInvestiture(allocateParliament(result.seats, state.opposition?.weights), result.votes);
      if (state.status === 'investiture') {
        if (result.won !== null || result.seats >= 176 || result.investiture !== undefined) return null;
      } else {
        if (result.won !== tally.won || state.status !== (tally.won ? 'won' : 'lost') || !record(result.investiture) ||
            !Object.keys(tally).every(key => result.investiture[key] === tally[key])) return null;
      }
    }
  }
  if (state.version === 1) {
    if (!Array.isArray(state.pending) || !state.pending.every(item => record(item) && int(item.due) && item.due > state.elapsed && item.due <= state.elapsed + TERMS && validEffects(item.effects) && text(item.text))) return null;
    return initializeEconomy(upgrade(migrateLegacy(state)));
  }
  if (!validGroups(state.groups) || !int(state.societySince) || state.societySince > state.elapsed || Object.hasOwn(state, 'pending')) return null;
  if (!Array.isArray(state.projects) || !state.projects.every(project => validProject(project, state.elapsed)) || new Set(state.projects.map(project => project.id)).size !== state.projects.length) return null;
  if (state.version === 2) return initializeEconomy(upgrade(state));
  return validPolitics(state) ? initializeEconomy(state) : null;
}
