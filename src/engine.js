import {
  COALITION_PORTFOLIOS, MINISTER_PROFILES, PORTFOLIOS, RESHUFFLE_COST, formCabinet, implicateMinister,
  mediaLeakPortfolio, newMinister, quarterlyCabinetImpact, validCabinet, validProfile,
} from './cabinet.js';
import { DECISIONS, METRICS, REFORMS, EVENTS, GAME_MODES } from './content.js';
import { COVERT_CAMPAIGN_SCANDAL } from './scandals.js';
import { SCANDALS } from './scandals.js';
import { allocateParliament, simulateOpposition, tallyInvestiture, investiturePlan, investitureFits, fundInvestitureBudget, parliamentaryBallot, ELECTION_ISSUES, INITIAL_BUDGET, BUDGET_SECTORS, PARTIES, PARTY_LOGOS, redistributeBudget, publicPressures } from './politics.js';
import { LOCATIONS } from './geography.js';
import { HOUSEHOLDS, SECTORS, SECTOR_BASELINES, SECTOR_MIN, SECTOR_MAX, BASE_UNEMPLOYMENT, BASE_DEBT, fiscalImpact, priceLevel, discretionaryFraction, sectorBaselines } from './economy.js';
import { policyTiming } from './policy-timing.js';

export const TERMS = 16;
export const LEGISLATIVE_MAJORITY = 176;
export const ELECTORAL_DEBT_THRESHOLD = 110;
export const MIN_EARLY_ELECTION_TURN = 4;
export const EARLY_ELECTION_BACKLASH = Object.freeze({ approval: -4, trust: -6, cohesion: -5 });
export const VICTORY_QUARTERS = 30 * 4;
const SAVE_VERSION = 5;
const NEUTRAL_PARTY_OPINION = 50;
const HOUSEHOLD_KEYS = Object.keys(HOUSEHOLDS);
const VOTE_STANCE_LIMIT = 2;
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
const regularAgenda = DECISIONS.filter(item => !item.debtRelief && item.id !== 'budget');
const debtAgenda = DECISIONS.filter(item => item.debtRelief);
const STAGES = ['policy', 'delayed', 'economy', 'event', 'society'];
const MAX_CONTRIBUTION_POINTS = 3;
const BASE_DEFENSE_SPENDING = INITIAL_BUDGET.defense * discretionaryFraction(BASE_DEBT, 0);
const servicePriorities = budget => budget.health + budget.education + budget.social;
const BASE_SERVICES_FUNDING = servicePriorities(INITIAL_BUDGET) * discretionaryFraction(BASE_DEBT, 0);
const weightedSectors = Object.entries(SECTORS);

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
  const mandatory = new Map([[3, 'budget']]);
  if (firstTerm) {
    mandatory.set(0, 'housing');
    mandatory.set(7, 'electric-grid');
  }
  const reserved = new Set(mandatory.values());
  const candidates = regularAgenda.filter(item => !reserved.has(item.id));
  for (let i = candidates.length - 1; i > 0; i--) {
    const roll = random(seed);
    seed = roll.seed;
    const j = Math.floor(roll.value * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  // Las preguntas con ciclo largo tienen prioridad cuando vuelven a estar
  // disponibles. Después, primero las inéditas y por último las menos recientes.
  const priority = item => (lastAsked.get(item.id) ?? 0) - (item.repeatYears ? elapsed + TERMS : 0);
  candidates.sort((a, b) => priority(a) - priority(b));
  const deck = [];
  for (let slot = 0; slot < TERMS; slot++) {
    if (mandatory.has(slot)) {
      deck.push(mandatory.get(slot));
      continue;
    }
    const index = candidates.findIndex(({ id, repeatYears }) => !repeatYears || !lastAsked.has(id) ||
      elapsed + slot + 1 - lastAsked.get(id) >= repeatYears * 4);
    if (index < 0) throw new Error('No hay suficientes preguntas disponibles para esta legislatura.');
    deck.push(candidates.splice(index, 1)[0].id);
  }
  return { deck, seed };
}

function apply(stats, effects, factor = 1, inOpposition = false) {
  for (const [key, delta] of Object.entries(effects)) {
    if (inOpposition && key === 'seats') continue;
    const metric = METRICS[key];
    const value = clamp(stats[key] + delta * factor, metric.min, metric.max);
    stats[key] = key === 'seats' ? Math.round(value) : round(value);
  }
}

function applySectorEffects(stats, sectors, baselines, effects, factor = 1) {
  if (!effects) return sectors;
  const next = { ...sectors };
  let weightedChange = 0;
  for (const [id, delta] of Object.entries(effects)) {
    next[id] = round(clamp(sectors[id] + delta * factor, SECTOR_MIN, SECTOR_MAX));
    weightedChange += (next[id] - sectors[id]) * SECTORS[id].weight;
  }
  // Restar índices ya redondeados conserva el impulso total aunque los
  // cambios lleguen por fases pequeñas; nunca se vuelve a sumar el nivel.
  if (weightedChange !== 0) {
    let previousIndex = 0;
    for (const [id, { weight }] of weightedSectors) previousIndex += (sectors[id] - baselines[id]) * weight;
    apply(stats, { growth: round((previousIndex + weightedChange) * .12) - round(previousIndex * .12) });
  }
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

function requireGovernment(state) {
  requirePlaying(state);
  if (state.inOpposition) throw new Error('No puedes tomar decisiones del Gobierno desde la oposición.');
}

function createGroups(stats) {
  return Object.fromEntries(Object.entries(HOUSEHOLDS).map(([key, group]) => [key, {
    approval: stats.approval,
    income: group.income,
    security: round(clamp(group.security + (stats.services - 58) * .3 - (stats.unemployment - BASE_UNEMPLOYMENT) * group.exposure, 0, 100)),
  }]));
}

export function growthImpact(stats, elapsed = 0, contributionPoints = 0, budget = INITIAL_BUDGET) {
  const unemployment = -stats.growth * .06;
  const projectedUnemployment = round(clamp(stats.unemployment + unemployment, METRICS.unemployment.min, METRICS.unemployment.max));
  const fiscal = fiscalImpact(stats.debt, projectedUnemployment, elapsed, contributionPoints);
  const debtGrowth = -stats.growth * .18;
  const debtServices = (stats.services - 60) * .015;
  // Los intereses y las pensiones adicionales se reservan antes de asignar
  // sanidad, educación y protección social; no se vuelven a sumar a la deuda.
  const fundedServices = servicePriorities(budget) * discretionaryFraction(stats.debt, elapsed);
  const servicesFunding = round(-Math.min(1.5, Math.max(0, BASE_SERVICES_FUNDING - fundedServices) * .3)) || 0;
  return {
    growth: stats.growth, unemployment,
    ...fiscal, debtGrowth, debtServices, fundedServices, servicesFunding,
    debtTotal: debtGrowth + debtServices + fiscal.debtBase + fiscal.debtInterest + fiscal.debtPensions + fiscal.debtEmployment,
    incomeRates: Object.fromEntries(Object.entries(HOUSEHOLDS).map(([key, group]) => [key, stats.growth / 4 * group.participation])),
  };
}

function advanceEconomy(stats, elapsed, contributionPoints, budget) {
  const report = growthImpact(stats, elapsed, contributionPoints, budget);
  apply(stats, { unemployment: report.unemployment, debt: report.debtTotal, services: report.servicesFunding });
  if (stats.unemployment > 15 || stats.growth < 0) apply(stats, { approval: -1.2 });
  if (stats.services >= 70) apply(stats, { approval: .4 });
  if (stats.debt > 130) apply(stats, { trust: -1, growth: -.1 });
  return report;
}

export function foreignOutlook(state) {
  const readiness = state.defenseReadiness;
  return { readiness, risk: round(3 + (100 - readiness) * .22), leverage: round(readiness * .75 + state.stats.trust * .25) };
}

function advanceReadiness(previous, stats, budget, sectorGap, elapsed) {
  const spending = budget.defense * discretionaryFraction(stats.debt, elapsed);
  const target = clamp(50 + (spending - BASE_DEFENSE_SPENDING) * 9 + sectorGap * .5, 0, 100);
  return round(previous * .8 + target * .2);
}

const gridRiskFromGap = gap => round(clamp(14 - gap * .7, 1, 35));

export function gridRisk(state) {
  return gridRiskFromGap(state.sectors.energy - sectorBaselines(state.sectorBasis).energy);
}

function adjustContributions(points, project) {
  return project.contributionPoints ? round(clamp(points + project.contributionPoints, 0, MAX_CONTRIBUTION_POINTS)) : points;
}

function mergeGroupEffects(target, additions) {
  if (!additions) return;
  for (const [key, effects] of Object.entries(additions)) {
    const group = target[key] ||= {};
    for (const [metric, amount] of Object.entries(effects)) group[metric] = (group[metric] || 0) + amount;
  }
}

function updateGroups(previous, before, stats, effects, oldPrices, prices, incomeRates) {
  const partialIndexation = (prices / oldPrices - 1) * .65;
  let approval = 0;
  const groups = {};
  for (const [key, config] of Object.entries(HOUSEHOLDS)) {
    const extra = effects?.[key] || {};
    const old = previous[key];
    const income = round(clamp(old.income * (1 + partialIndexation + (incomeRates?.[key] || 0) / 100) +
      (extra.income || 0) * prices, 0, 50000));
    const purchasingPowerChange = 60 * (income / prices - old.income / oldPrices) / config.income;
    groups[key] = {
      approval: round(clamp(old.approval + stats.approval - before.approval + (extra.approval || 0), 0, 100)),
      income,
      security: round(clamp(old.security + purchasingPowerChange - (stats.unemployment - before.unemployment) * config.exposure +
        (stats.services - before.services) * config.exposure * .3 + (extra.security || 0), 0, 100)),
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
    ...(delayed.phase ? { phase: delayed.phase } : {}),
    ...(delayed.contributionPoints ? { contributionPoints: delayed.contributionPoints } : {}),
    status: 'pending', completedAt: null,
  };
}

function addMilestones(projects, policy, scheduled, started) {
  for (const stage of scheduled) {
    const name = policy.label ?? policy.name;
    const id = stage.phase ? `${policy.id}-${stage.phase}` : policy.id;
    projects.push(schedule(name, id, started, stage, stage === policy.delayed ? policy.infrastructure : undefined));
  }
}

const validGameMode = mode => typeof mode === 'string' && Object.hasOwn(GAME_MODES, mode);

function neutralPartyOpinion() {
  return Object.fromEntries(HOUSEHOLD_KEYS.map(key => [key, NEUTRAL_PARTY_OPINION]));
}

export function createGame(seed = Date.now(), mode = 'easy', profiles) {
  if (!validGameMode(mode)) throw new Error('Modo de juego desconocido.');
  const normalizedSeed = (Number(seed) >>> 0) || 2028;
  const { deck, seed: nextSeed } = makeDeck(normalizedSeed, true);
  const stats = Object.fromEntries(Object.entries(METRICS).map(([key, metric]) => [key, metric.start]));
  stats.seats = GAME_MODES[mode].seats;
  const election = mode === 'medium' ? { seats: stats.seats, vote: round(stats.seats / 3.5), term: 1, won: null, votes: {} } : null;
  const groups = createGroups(stats);
  return {
    version: SAVE_VERSION, seed: nextSeed, term: 1, turn: 0, elapsed: 0,
    mode, inOpposition: mode === 'hard', ownSeats: stats.seats, opposition: null, budget: { ...INITIAL_BUDGET }, budgetSince: 0, policyLog: [],
    sectors: { ...SECTOR_BASELINES }, sectorsSince: 0, sectorBasis: 'spain',
    simulationSince: 0, defenseReadiness: 50, lastProtest: 0, contributionPoints: 0,
    status: election ? 'investiture' : 'playing', stats, groups, partyOpinion: neutralPartyOpinion(), societySince: 0, deck, projects: [], reforms: [], reformUsed: false,
    quarterNotes: [], history: [], timeline: [{ turn: 0, stats: { ...stats }, groups }], election,
    cabinet: formCabinet({ profiles: mode === 'hard' ? undefined : profiles }),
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

function leakDueFrom(turn, election) {
  const campaign = election - 1;
  return LEAK_DELAYS.includes(campaign - turn) ? campaign : turn + LEAK_DELAYS[0];
}

function scandalLeakingAt(history, turn) {
  for (const delay of LEAK_DELAYS) {
    const origin = history[turn - delay - 1];
    if (origin?.scandalLeakDue === turn) return origin;
  }
  return null;
}

function publishScandal(stats, events, { title, leak }, duringCampaign) {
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
  let decision = decisionById.get(state.deck[state.turn]);
  const scandal = !state.inOpposition && scandalForQuarter(state, decision);
  if (scandal) return scandal;
  // Hasta dos ocasiones adicionales por mandato, solo mientras la deuda
  // rebasa el umbral. Ni cuentas ni preguntas largas pierden su turno.
  if (decision.id !== 'budget' && state.stats.debt > 120 && (state.turn === 5 || state.turn === 12) && !decision.repeatYears) {
    const recent = state.history.slice(legislatureStart(state, Math.max(1, state.term - 1)));
    const extra = debtAgenda.find(item => !state.deck.includes(item.id) && !recent.some(entry => entry.decisionId === item.id));
    if (extra) decision = extra;
  }
  if (state.inOpposition) return { ...decision, ballot: parliamentaryBallot(getParliament(state), decision, state.term === 1) };
  if (decision.id !== 'budget') return decision;

  const { ownSeats, stats: { seats } } = state;
  const ownMajority = ownSeats >= LEGISLATIVE_MAJORITY;
  const canPass = seats >= LEGISLATIVE_MAJORITY;
  const context = canPass ? 'Puedes aprobar las cuentas sin buscar más votos. Pactar una propuesta más amplia o contener el gasto sigue siendo una elección política.'
    : `La partida exige ${LEGISLATIVE_MAJORITY} apoyos para aprobar unas cuentas nuevas. Puedes buscar más apoyos o mantener las cuentas vigentes.`;
  const brief = canPass
    ? ownMajority
      ? `Tu partido tiene mayoría absoluta con ${ownSeats} escaños propios y cuentas con ${seats} apoyos efectivos para los Presupuestos.`
      : `Con ${ownSeats} escaños propios y ${seats} apoyos efectivos, ya tienes los votos necesarios para aprobar los Presupuestos.`
    : `Tu partido tiene ${ownSeats} escaños propios, pero solo ${seats} apoyos efectivos para los Presupuestos.`;
  return {
    ...decision, brief, context,
    title: canPass ? '¿Qué Presupuestos quieres aprobar?' : decision.title,
    proposedOptions: decision.options,
    options: canPass ? decision.options : decision.options.filter(option => !option.requiresMajority),
  };
}

export function getParliament(state) {
  return allocateParliament(state.ownSeats, state.opposition?.weights);
}

export function getCabinetDemand(state, chamber = getParliament(state)) {
  const votes = state.election?.votes;
  if (state.ownSeats >= LEGISLATIVE_MAJORITY || !votes) return null;
  const partners = chamber.filter(party => party.id !== 'player' && party.seats && votes[party.id] === 'yes')
    .sort((a, b) => b.seats - a.seats);
  if (!partners.length) return null;

  const portfolios = Object.keys(PORTFOLIOS);
  const { yes, no } = tallyInvestiture(chamber, votes);
  const player = { seats: state.ownSeats, count: 1 };
  let remaining = portfolios.length - 1;
  const members = [player, ...partners.map(({ id, seats }) => {
    // Si este socio votara no, ¿se perdería la investidura?
    const otherYes = yes - seats;
    const pivotal = otherYes < LEGISLATIVE_MAJORITY && (state.elapsed === 0 || otherYes <= no + seats);
    const count = pivotal && remaining > 0 ? 1 : 0;
    remaining -= count;
    return { id, seats, count };
  })];
  // Sainte-Laguë: los escaños de cada socio se dividen por 2n+1 al asignarle n carteras.
  for (; remaining > 0; remaining--) {
    let best = player;
    for (const member of members) {
      if (member.seats * (2 * best.count + 1) > best.seats * (2 * member.count + 1)) best = member;
    }
    best.count++;
  }

  const coalition = {};
  const ranked = members.slice(1).filter(member => member.count > 0);
  for (const member of ranked) {
    const preferred = COALITION_PORTFOLIOS[member.id];
    if (!Object.hasOwn(coalition, preferred)) {
      coalition[preferred] = member.id;
      member.count--;
    }
  }
  for (const { id, count } of ranked) {
    for (let i = 0; i < count; i++) coalition[portfolios.find(portfolio => !Object.hasOwn(coalition, portfolio))] = id;
  }
  return ranked.length ? coalition : null;
}

function cabinetConcessions(coalition) {
  return Object.entries(coalition ?? {}).map(([portfolio, partyId]) =>
    `El socio ${PARTIES.find(party => party.id === partyId).name} asume la cartera de ${PORTFOLIOS[portfolio].label}.`);
}

export function reshuffleMinister(state, portfolio, profile) {
  requireGovernment(state);
  if (typeof portfolio !== 'string' || !Object.hasOwn(PORTFOLIOS, portfolio) || !validProfile(profile)) {
    throw new Error('Elige una cartera y un perfil válidos.');
  }
  const { cabinet, elapsed } = state;
  if (cabinet.coalition?.[portfolio]) throw new Error('El socio de gobierno controla esta cartera.');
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

export function legislatureStart(state, term = state.term) {
  return state.termStarts?.[term - 1] ?? (term - 1) * TERMS;
}

export function electionDeadline(state) {
  return state.earlyElection?.due ?? legislatureStart(state) + TERMS;
}

export function completedLegislatures(state) {
  return state.term - Number(state.elapsed !== electionDeadline(state));
}

function withinEarlyElectionWindow(state) {
  return state.turn >= MIN_EARLY_ELECTION_TURN && state.turn < TERMS - 1 && state.elapsed < VICTORY_QUARTERS - 1;
}

export function canCallEarlyElection(state) {
  return state.status === 'playing' && !state.inOpposition && !state.earlyElection && withinEarlyElectionWindow(state);
}

export function callEarlyElection(state) {
  requireGovernment(state);
  if (state.earlyElection) throw new Error('Las elecciones anticipadas ya están convocadas.');
  if (!withinEarlyElectionWindow(state)) throw new Error('Todavía no puedes convocar elecciones aquí, o el mandato vence en el próximo trimestre.');
  const due = state.elapsed + 1;
  const campaign = state.covertCampaign;
  return {
    ...state,
    earlyElection: { due, previousSeats: state.ownSeats },
    ...(campaign && !campaign.exposed && campaignEnd(campaign) > due
      ? { covertCampaign: { ...campaign, ends: due } } : {}),
  };
}

// Las operaciones de guardados anteriores no incluían la fecha de término.
function campaignEnd({ started, ends }) {
  if (ends !== undefined) return ends;
  const election = started - started % TERMS + TERMS;
  return Math.min(started + 4, election, started < VICTORY_QUARTERS ? VICTORY_QUARTERS : Infinity);
}

const campaignReviewAt = campaign => Math.min(campaign.started + 2, campaignEnd(campaign));
const campaignBonus = uses => 3 / uses;
const campaignLeakChance = uses => uses / (uses + 3);

function activeCampaignQuarters(campaign, elapsed) {
  return campaign && !campaign.exposed ? Math.max(0, campaignEnd(campaign) - elapsed) : 0;
}

export function covertCampaignOffer(state) {
  if (state.status !== 'playing' || state.inOpposition) return null;
  const campaign = state.covertCampaign;
  const uses = (campaign?.uses ?? 0) + 1;
  const cost = (uses + 1) * 6 / 10;
  const activeFor = activeCampaignQuarters(campaign, state.elapsed);
  const blocked = activeFor ? 'active' : round(state.stats.debt + cost) > METRICS.debt.max ? 'debt' : null;
  return {
    uses, cost, blocked, activeFor, activeBonus: activeFor ? campaignBonus(campaign.uses) : 0,
    bonus: campaignBonus(uses), chance: campaignLeakChance(uses),
    duration: Math.min(4, electionDeadline(state) - state.elapsed, VICTORY_QUARTERS - state.elapsed),
  };
}

export function authorizeCovertCampaign(state) {
  requireGovernment(state);
  const { uses, cost, blocked, duration } = covertCampaignOffer(state);
  if (blocked === 'active') throw new Error('Ya hay una operación en marcha.');
  if (blocked === 'debt') throw new Error('No hay margen en la deuda pública para autorizar el gasto.');
  const stats = { ...state.stats };
  apply(stats, { debt: cost });
  const timeline = state.timeline.slice();
  timeline[timeline.length - 1] = { ...timeline.at(-1), stats };
  return { ...state, stats, timeline, covertCampaign: { uses, started: state.elapsed, ends: state.elapsed + duration, exposed: false } };
}

function voteStance(option, key) {
  return round(clamp(option.groupEffects?.[key]?.approval ?? option.effects.approval ?? 0, -VOTE_STANCE_LIMIT, VOTE_STANCE_LIMIT));
}

function oppositionVote(state, decision, selected) {
  const { support } = decision.ballot;
  const { ownSeats } = state;
  const chosenSupport = support[selected.id] ?? 0;
  const chosenYes = chosenSupport + ownSeats;
  let option, alternative;
  let yes = 0;
  let alternativeYes = LEGISLATIVE_MAJORITY - 1;
  for (const candidate of decision.options) {
    const rivalVotes = support[candidate.id] ?? 0;
    const votes = candidate === selected ? chosenYes : rivalVotes;
    if (votes >= LEGISLATIVE_MAJORITY) {
      option = candidate;
      yes = votes;
      break;
    }
    yes = Math.max(yes, votes);
    const withPlayer = rivalVotes + ownSeats;
    if (withPlayer > alternativeYes) {
      alternative = candidate;
      alternativeYes = withPlayer;
    }
  }

  // Los votos rivales se mantienen fijos: solo cuenta el resultado que podían cambiar tus escaños.
  const decisiveOption = option ? (option === selected && chosenSupport < LEGISLATIVE_MAJORITY ? option : null) : alternative;
  const partyOpinion = {};
  const reactions = {};
  for (const key of HOUSEHOLD_KEYS) {
    const before = state.partyOpinion[key];
    const stance = voteStance(selected, key);
    const decisiveStance = decisiveOption ? voteStance(decisiveOption, key) : 0;
    const result = round(decisiveStance * (option ? .5 : -.5)) || 0;
    const after = round(clamp(before + stance + result, 0, 100));
    partyOpinion[key] = after;
    reactions[key] = { stance, result, change: round(after - before) || 0 };
  }
  return {
    option, partyOpinion,
    ballot: {
      optionId: selected.id, yes, chosenYes, reactions,
      ...(decisiveOption && { swing: { optionId: decisiveOption.id, yes: option ? yes : alternativeYes } }),
    },
  };
}

function voteHouseholdEffects(specific, commonApproval) {
  if (!specific && !commonApproval) return undefined;
  const effects = {};
  for (const key of HOUSEHOLD_KEYS) {
    const group = specific?.[key];
    if (!group && !commonApproval) continue;
    effects[key] = { ...group };
    if (commonApproval) effects[key].approval = round(commonApproval + (group?.approval ?? 0));
  }
  return effects;
}

function oppositionForecast(state, stats, elapsed, partyOpinion = state.partyOpinion) {
  const quarters = elapsed - legislatureStart(state);
  let popularity = 0;
  for (const key of HOUSEHOLD_KEYS) popularity += (partyOpinion[key] - NEUTRAL_PARTY_OPINION) * HOUSEHOLDS[key].weight;
  // El saldo sustituye al atractivo global de los votos; no se suma a él.
  const incumbentSupport = stats.approval * .6 + stats.trust * .2 + stats.cohesion * .2;
  const trend = clamp(2 + (50 - incumbentSupport) / 12 + popularity / 30, -3, 5);
  const seats = clamp(state.ownSeats + Math.round(quarters * trend), 0, 350);
  const margin = Math.min(quarters, 8);
  return { vote: round(seats / 3.5), seats, low: Math.max(0, seats - margin), high: Math.min(350, seats + margin) };
}

export function electoralDebtPenalty(state) {
  if (state.inOpposition) return 0;
  // Cada punto de deuda por encima del umbral resta 0,2 puntos de índice electoral.
  return Math.round(Math.max(0, state.stats.debt - ELECTORAL_DEBT_THRESHOLD) * 20) / 100;
}

export function electionForecast(state) {
  if (state.inOpposition) {
    if (state.election) {
      const { vote, seats } = state.election;
      return { vote, seats, low: seats, high: seats };
    }
    return oppositionForecast(state, state.stats, state.elapsed);
  }
  const { approval, trust, cohesion } = state.stats;
  const campaign = state.covertCampaign;
  const bonus = activeCampaignQuarters(campaign, state.elapsed) ? campaignBonus(campaign.uses) : 0;
  const vote = round(clamp(approval * .6 + trust * .2 + cohesion * .2 + bonus - electoralDebtPenalty(state), 0, 100));
  const seats = clamp(Math.round(vote * 3.5), 0, 350);
  return { vote, seats, low: Math.max(0, seats - 16), high: Math.min(350, seats + 16) };
}

export function passReform(state, reformId) {
  requireGovernment(state);
  const reform = reformById.get(reformId);
  if (!reform) throw new Error('Reforma desconocida.');
  if (state.reforms.includes(reformId)) throw new Error('Esta reforma ya está aprobada.');
  if (state.reformUsed) throw new Error('Solo puedes aprobar una reforma por trimestre.');
  if (state.stats.seats < LEGISLATIVE_MAJORITY) throw new Error(`Necesitas una mayoría de ${LEGISLATIVE_MAJORITY} escaños.`);
  const stats = { ...state.stats };
  const { immediate, scheduled } = policyTiming(reform);
  apply(stats, immediate.effects);
  const sectors = applySectorEffects(stats, state.sectors, sectorBaselines(state.sectorBasis), immediate.sectorEffects);
  const prices = priceLevel(state.elapsed, state.simulationSince);
  const groups = updateGroups(state.groups, state.stats, stats, immediate.groupEffects, prices, prices);
  const projects = scheduled.length ? state.projects.slice() : state.projects;
  addMilestones(projects, reform, scheduled, state.elapsed);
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
  const selected = decision.options.find(item => item.id === optionId);
  if (!selected) throw new Error('Esta opción no pertenece a la decisión actual.');
  const { inOpposition } = state;
  const vote = inOpposition ? oppositionVote(state, decision, selected) : null;
  const option = vote ? vote.option : selected;
  const partyOpinion = vote?.partyOpinion ?? state.partyOpinion;

  const stats = { ...state.stats };
  const elapsed = state.elapsed + 1;
  const turn = state.turn + 1;
  const electionAt = electionDeadline(state);
  const early = state.earlyElection;
  const scandalLeakDue = !inOpposition && option?.risksLeak && random(state.seed + Math.imul(elapsed, 0x85ebca6b)).value < decision.leak.chance
    ? leakDueFrom(elapsed, electionAt) : undefined;
  const oldPrices = priceLevel(state.elapsed, state.simulationSince);
  const prices = priceLevel(elapsed, state.simulationSince);
  const budget = redistributeBudget(state.budget, option?.budget);
  const timing = option ? policyTiming(option) : null;
  const events = [...state.quarterNotes];
  if (vote) {
    const { yes } = vote.ballot;
    events.push(option ? `El Congreso aprueba «${option.label}» con ${yes} apoyos.`
      : `No se aprueba ninguna propuesta. La más votada obtiene ${yes} de los ${LEGISLATIVE_MAJORITY} apoyos necesarios.`);
  }
  const breakdown = {};
  const groupEffects = {};
  let seed = state.seed;
  let before = { ...stats };
  const baselines = sectorBaselines(state.sectorBasis);
  let sectors = state.sectors;
  let contributionPoints = state.contributionPoints;
  if (timing) {
    const { immediate } = timing;
    apply(stats, immediate.effects, 1, inOpposition);
    sectors = applySectorEffects(stats, sectors, baselines, immediate.sectorEffects);
    mergeGroupEffects(groupEffects, immediate.groupEffects);
  }
  breakdown.policy = difference(before, stats);
  if (vote) {
    const effects = voteHouseholdEffects(timing?.immediate.groupEffects, breakdown.policy.approval);
    if (effects) vote.ballot.householdEffects = effects;
  }
  before = { ...stats };
  const applyQuarterImpact = project => {
    apply(stats, project.effects, 1, inOpposition);
    sectors = applySectorEffects(stats, sectors, baselines, project.sectorEffects);
    contributionPoints = adjustContributions(contributionPoints, project);
    mergeGroupEffects(groupEffects, project.groupEffects);
  };
  let cabinet = state.cabinet;
  const cabinetImpact = !inOpposition && quarterlyCabinetImpact(cabinet);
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
  if (timing) addMilestones(projects, option, timing.scheduled, elapsed);
  before = { ...stats };
  const growthReport = advanceEconomy(stats, elapsed, contributionPoints, budget);
  breakdown.economy = difference(before, stats);
  before = { ...stats };
  const defenseReadiness = advanceReadiness(state.defenseReadiness, stats, budget, sectors.defense - baselines.defense, elapsed);
  if (elapsed % 4 === 0) {
    const roll = random(seed);
    seed = roll.seed;
    const event = EVENTS[Math.floor(roll.value * EVENTS.length)];
    const mitigated = event.mitigator && stats[event.mitigator] >= 65;
    const factor = mitigated ? .5 : 1;
    apply(stats, event.effects, factor, inOpposition);
    sectors = applySectorEffects(stats, sectors, baselines, event.sectorEffects, factor);
    events.push(event.title + (mitigated ? ' La preparación del país amortigua el impacto.' : ''));
    if (event.delayed) projects.push(schedule(event.title, event.id || event.title, elapsed, event.delayed));

    const outlook = foreignOutlook({ stats, defenseReadiness });
    const crisisRoll = random(seed);
    seed = crisisRoll.seed;
    if (crisisRoll.value * 100 < outlook.risk) {
      apply(stats, { trust: -2, growth: -.3, debt: .6 });
      events.push('Una disputa internacional escala y encarece los intercambios. La tensión resta confianza y actividad.');
    }
    if (elapsed % 8 === 0) {
      const talks = random(seed);
      seed = talks.seed;
      const agreement = talks.value * 100 < outlook.leverage;
      apply(stats, agreement ? { trust: 1.5, growth: .2 } : { trust: -1, debt: .4 });
      events.push(agreement ? 'La posición negociadora permite cerrar un acuerdo exterior con mejores condiciones.'
        : 'En la negociación exterior España acepta condiciones menos favorables y asume costes adicionales.');
    }

    const gridRoll = random(seed);
    seed = gridRoll.seed;
    if (gridRoll.value * 100 < gridRiskFromGap(sectors.energy - baselines.energy)) {
      apply(stats, { approval: -1.5, growth: -.2, debt: .3 });
      sectors = applySectorEffects(stats, sectors, baselines, { industry: -2 });
      events.push('Una interrupción de la red eléctrica obliga a parar líneas de producción. Caen la actividad industrial y la aprobación.');
    }
  }
  let covertCampaign = state.covertCampaign;
  if (!inOpposition) {
    const exposed = scandalLeakingAt(state.history, elapsed);
    if (exposed) {
      const incident = scandalById.get(exposed.decisionId);
      publishScandal(stats, events, incident, Boolean(early));
      const implicated = implicateMinister(cabinet, incident.portfolio, exposed.turn, incident.title);
      if (implicated !== cabinet) {
        events.push(`El titular de ${PORTFOLIOS[incident.portfolio].label} queda salpicado y desgastará al Gobierno mientras siga en el cargo.`);
        cabinet = implicated;
      }
    }
    // La revisión es determinista y se hace antes del recuento, incluso si se autoriza en T16.
    if (covertCampaign && elapsed === campaignReviewAt(covertCampaign) &&
        random(state.seed + Math.imul(elapsed, 0x27d4eb2d)).value < campaignLeakChance(covertCampaign.uses)) {
      publishScandal(stats, events, COVERT_CAMPAIGN_SCANDAL, elapsed >= electionAt - 1);
      covertCampaign = { ...covertCampaign, exposed: true };
    }
    if (elapsed % 4 === 0 && !events.some(isPublicLeak) && !hadScandalThisYear(state.history, elapsed)) {
      const portfolio = mediaLeakPortfolio(cabinet, random(state.seed + Math.imul(elapsed, 0x165667b1)).value);
      if (portfolio) {
        const area = PORTFOLIOS[portfolio].label;
        const title = `Contratos de imagen en ${area}`;
        publishScandal(stats, events, {
          title,
          leak: {
            text: `Una auditoría revela pagos sin justificar en la campaña de imagen del ministerio. El titular de ${area} queda salpicado.`,
            effects: { approval: -3, trust: -2, cohesion: -1 },
          },
        }, Boolean(early));
        cabinet = implicateMinister(cabinet, portfolio, elapsed, title);
      }
    }
  }
  breakdown.event = difference(before, stats);
  before = { ...stats };
  let groups = updateGroups(state.groups, state.stats, stats, groupEffects, oldPrices, prices, growthReport.incomeRates);
  let lastProtest = state.lastProtest;
  const timeWithoutProtest = elapsed - lastProtest;
  if (timeWithoutProtest >= 12) {
    const roll = random(seed);
    seed = roll.seed;
    let issue, pressure = -Infinity;
    for (const [id, value] of Object.entries(publicPressures(stats, groups, sectors, prices, baselines))) {
      if (value > pressure) { issue = id; pressure = value; }
    }
    if (timeWithoutProtest >= 2 * TERMS || roll.value < .035 + pressure * .0007) {
      lastProtest = elapsed;
      const beforeProtest = { ...stats };
      apply(stats, { approval: -2, trust: -1, cohesion: -.5 });
      groups = updateGroups(groups, beforeProtest, stats, null, prices, prices);
      events.push(`Manifestación por ${ELECTION_ISSUES[issue].toLowerCase()}: la protesta exige respuestas al problema más grave del trimestre.`);
    }
  }
  breakdown.society = difference(before, stats);
  let election = null;
  let opposition = state.opposition;
  let status = elapsed === VICTORY_QUARTERS ? 'victory' : 'playing';
  if (status !== 'victory' && elapsed === electionAt) {
    const roll = random(seed);
    seed = roll.seed;
    const forecast = inOpposition ? oppositionForecast(state, stats, elapsed, partyOpinion)
      : electionForecast({ stats, elapsed: state.elapsed, covertCampaign });
    const margin = inOpposition ? Math.min(turn, 8) : 8;
    const seats = clamp(forecast.seats + Math.floor(roll.value * (2 * margin + 1)) - margin, 0, 350);
    const majority = seats >= LEGISLATIVE_MAJORITY;
    election = { seats, vote: inOpposition ? round(seats / 3.5) : forecast.vote, won: majority ? true : null, term: state.term, votes: {} };
    status = majority ? 'won' : 'investiture';
    opposition = simulateOpposition(stats, groups, sectors, { elapsed, prices, baselines });
    if (majority) election.investiture = tallyInvestiture(allocateParliament(seats, opposition.weights), {});
    const result = majority ? (inOpposition ? 'Puedes formar gobierno por mayoría absoluta.' : 'Consigues la reelección por mayoría absoluta.')
      : 'Se abre la negociación de investidura; puedes gobernar con apoyos o abstenciones.';
    events.push(`${early ? 'Elecciones anticipadas' : 'Elecciones'}: tu partido obtiene ${seats} escaños. ${result}`);
    if (early && seats < early.previousSeats) {
      before = { ...stats };
      apply(stats, EARLY_ELECTION_BACKLASH);
      groups = updateGroups(groups, before, stats, null, prices, prices);
      breakdown.election = difference(before, stats);
      events.push(`El adelanto sale mal: el partido pierde escaños (${early.previousSeats} → ${seats}). Se resienten la aprobación, la confianza y la cohesión.`);
    }
  }
  const changes = difference(state.stats, stats);
  let deck = state.deck;
  if (deck[state.turn] !== decision.id) {
    deck = deck.slice();
    deck[state.turn] = decision.id;
  }
  return {
    ...state, seed, turn, elapsed, deck, stats, groups, partyOpinion, sectors, projects, status, election, opposition, budget,
    defenseReadiness, lastProtest, contributionPoints, reformUsed: false, quarterNotes: [],
    ownSeats: election ? election.seats : state.ownSeats,
    cabinet,
    ...(covertCampaign && { covertCampaign }),
    policyLog: inOpposition || decision.leak ? state.policyLog : [...state.policyLog, { id: option.id, type: 'decision', term: state.term, turn: elapsed, ideology: option.ideology }],
    history: [...state.history, {
      turn: elapsed, decisionId: decision.id, optionId: option?.id ?? null, title: decision.title, category: decision.category,
      choice: option?.label ?? 'Ninguna medida aprobada', changes, events, breakdown, growthReport,
      ...(vote && { ballot: vote.ballot }),
      ...(scandalLeakDue === undefined ? {} : { scandalLeakDue }),
    }],
    timeline: [...state.timeline, { turn: elapsed, stats: { ...stats }, groups }],
  };
}

export function getInvestiturePlan(state, chamber = getParliament(state)) {
  const plan = investiturePlan(chamber, state.election.votes, state.stats.trust, state.budget);
  const debt = round(Math.min(plan.cost * .2, METRICS.debt.max - state.stats.debt));
  return { ...plan, debt };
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
  const chamber = getParliament(state);
  if (partyId === 'player' || !chamber.some(party => party.id === partyId && party.seats > 0) ||
      !['yes', 'no', 'abstain'].includes(vote)) throw new Error('Acuerdo de investidura inválido.');
  if ((state.election.votes[partyId] ?? 'no') === vote) return state;
  const votes = { ...state.election.votes };
  if (vote === 'no') delete votes[partyId];
  else votes[partyId] = vote;
  const { cost, capacity, budgetRoom } = investiturePlan(chamber, votes, state.stats.trust, state.budget);
  if (!investitureFits(cost, capacity, budgetRoom)) throw new Error('No queda margen político o presupuestario para este pacto de investidura.');
  return { ...state, election: { ...state.election, votes } };
}

export function resolveInvestiture(state, profiles) {
  if (state.status !== 'investiture') throw new Error('No hay una investidura pendiente.');
  if (state.elapsed === 0) {
    const { yes } = tallyInvestiture(getParliament(state), state.election.votes);
    if (yes < 176) throw new Error('El pacto inicial requiere 176 votos afirmativos.');
    // El pacto compromete una mayoría para las cuentas, no un cheque en blanco de los socios.
    const stats = { ...state.stats, seats: 176 };
    const coalition = getCabinetDemand(state);
    return {
      ...state, status: 'playing', election: null, stats, timeline: [{ ...state.timeline[0], stats }],
      cabinet: formCabinet({ profiles, previous: state.cabinet, coalition }),
      quarterNotes: [`Investidura inicial: ${yes} diputados la respaldan. El pacto compromete 176 apoyos para las cuentas.`, ...cabinetConcessions(coalition)],
    };
  }
  const chamber = getParliament(state);
  const investiture = tallyInvestiture(chamber, state.election.votes);
  const election = { ...state.election, won: investiture.won, investiture };
  if (!investiture.won) return { ...state, status: 'lost', election };

  const plan = getInvestiturePlan(state, chamber);
  const stats = { ...state.stats };
  apply(stats, { debt: plan.debt });
  const debt = round(stats.debt - state.stats.debt);
  const timeline = state.timeline.slice();
  timeline[timeline.length - 1] = { ...timeline.at(-1), stats };
  const priorities = Object.keys(plan.priorities).map(id => BUDGET_SECTORS[id].label).join(', ');
  const history = state.history.slice();
  const last = { ...history.at(-1) };
  last.events = [...last.events, `Concesiones de investidura: sube la prioridad de ${priorities}. Coste en deuda: ${debt.toLocaleString('es-ES')} puntos de PIB.`];
  if (debt) {
    last.changes = { ...last.changes, debt: round((last.changes.debt ?? 0) + debt) };
    if (last.breakdown) {
      const events = last.breakdown.event;
      last.breakdown = { ...last.breakdown, event: { ...events, debt: round((events.debt ?? 0) + debt) } };
    }
  }
  history[history.length - 1] = last;
  return { ...state, status: 'won', election, stats, history, timeline, budget: fundInvestitureBudget(state.budget, plan) };
}

export function nextTerm(state, profiles) {
  const inOpposition = state.status === 'lost' && state.inOpposition;
  if (!inOpposition && state.status !== 'won') throw new Error('Necesitas ganar la reelección para continuar.');
  const { deck, seed } = makeDeck(state.seed, false, state.history, state.elapsed);
  const seats = inOpposition ? state.election.seats : state.election.investiture?.yes ?? state.election.seats;
  const stats = { ...state.stats, seats };
  const last = state.timeline.at(-1);
  let timeline = state.timeline;
  if (last.stats.seats !== stats.seats) {
    timeline = timeline.slice();
    timeline[timeline.length - 1] = { ...last, stats };
  }
  const coalition = inOpposition ? null : getCabinetDemand(state);
  const cabinet = formCabinet({ profiles: inOpposition ? undefined : profiles, elapsed: state.elapsed, previous: state.cabinet, coalition });
  const starts = state.termStarts ?? (state.earlyElection
    ? Array.from({ length: state.term }, (_, index) => index * TERMS) : null);
  return { ...state, seed, deck, stats, timeline, cabinet, inOpposition, term: state.term + 1, turn: 0, status: 'playing',
    election: null, reformUsed: false, quarterNotes: cabinetConcessions(coalition),
    ...(starts && { termStarts: [...starts, state.elapsed] }),
    ...(state.earlyElection && { earlyElection: null }) };
}

export function debtProjection(state) {
  const stats = { ...state.stats };
  let sectors = state.sectors;
  let contributionPoints = state.contributionPoints;
  const baselines = sectorBaselines(state.sectorBasis);
  const currentEnd = electionDeadline(state);
  const nextEnd = currentEnd + TERMS;
  const points = [{ turn: state.elapsed, debt: stats.debt }];
  const cabinetImpact = !state.inOpposition && quarterlyCabinetImpact(state.cabinet);
  for (let turn = state.elapsed + 1; turn <= nextEnd; turn++) {
    // El gabinete en funciones pesa antes de los proyectos que vencen en el trimestre.
    for (let index = cabinetImpact ? -1 : 0; index < state.projects.length; index++) {
      const project = index === -1 ? cabinetImpact : state.projects[index];
      if (index >= 0 && (project.status !== 'pending' || project.due !== turn)) continue;
      apply(stats, project.effects);
      sectors = applySectorEffects(stats, sectors, baselines, project.sectorEffects);
      contributionPoints = adjustContributions(contributionPoints, project);
    }
    advanceEconomy(stats, turn, contributionPoints, state.budget);
    points.push({ turn, debt: stats.debt });
  }
  return { points, currentEnd, nextEnd };
}

export function getChartData(state, metric, scope = 'current') {
  if (!Object.hasOwn(METRICS, metric)) throw new Error('Indicador histórico desconocido.');
  let firstTerm = 1;
  let label = 'Toda la historia';
  if (scope === 'current') {
    firstTerm = state.term;
    label = `Legislatura ${state.term}`;
  } else if (scope !== 'all') {
    const count = Number(scope);
    if (!Number.isInteger(count) || count < 1) throw new Error('Alcance histórico inválido.');
    firstTerm = Math.max(1, state.term - count + 1);
    label = `Últimas ${Math.min(count, state.term)} legislaturas`;
  }
  const start = legislatureStart(state, firstTerm);
  const points = state.timeline.slice(start);
  const last = points.at(-1);
  // Los guardados anteriores no registraban los nuevos apoyos hasta el primer turno.
  if (metric === 'seats' && state.term > 1 && state.turn === 0 && last.stats.seats !== state.stats.seats) {
    points[points.length - 1] = { ...last, stats: { ...last.stats, seats: state.stats.seats } };
  }
  return { firstTerm, start, end: state.elapsed, label, points };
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
    legislatures: state.term - Number(state.turn === 0), completedLegislatures: completedLegislatures(state),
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
function validPartyOpinion(opinion) {
  return record(opinion) && Object.keys(opinion).length === HOUSEHOLD_KEYS.length && HOUSEHOLD_KEYS.every(key => {
    const value = opinion[key];
    return finite(value) && value >= 0 && value <= 100 && round(value) === value;
  });
}

function validGroupEffects(effects) {
  return effects === undefined || (record(effects) && Object.entries(effects).every(([key, group]) =>
    Object.hasOwn(HOUSEHOLDS, key) && record(group) && Object.entries(group).every(([metric, value]) =>
      ['approval', 'income', 'security'].includes(metric) && finite(value) && Math.abs(value) <= (metric === 'income' ? 10000 : 100))));
}
function validGrowth(report) {
  if (!record(report) || !record(report.incomeRates)) return false;
  const valid = key => finite(report[key]) && Math.abs(report[key]) <= 1000;
  return ['growth', 'unemployment', 'debtGrowth', 'debtBase', 'debtServices', 'debtTotal'].every(valid) &&
    ['debtInterest', 'debtPensions', 'debtEmployment', 'irpfGDP', 'contributionsGDP', 'fundedServices', 'servicesFunding'].every(key => report[key] === undefined || valid(key)) &&
    Object.keys(HOUSEHOLDS).every(key => finite(report.incomeRates[key]) && Math.abs(report.incomeRates[key]) <= 100);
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
    (campaign.ends === undefined || (int(campaign.ends) && campaign.ends > campaign.started && campaign.ends <= campaign.started + 4)) &&
    typeof campaign.exposed === 'boolean' && (!campaign.exposed || campaignReviewAt(campaign) <= state.elapsed));
}

function validVoteFeedback(ballot, options, enactedId) {
  const { chosenYes, swing, reactions, householdEffects } = ballot;
  if (chosenYes === undefined) return swing === undefined && reactions === undefined && householdEffects === undefined;
  if (!int(chosenYes) || chosenYes > ballot.yes || (enactedId === ballot.optionId && chosenYes !== ballot.yes) ||
      (enactedId === null && householdEffects !== undefined) || !validGroupEffects(householdEffects)) return false;
  if (swing !== undefined && (!record(swing) || !int(swing.yes) || swing.yes < LEGISLATIVE_MAJORITY || swing.yes > 350 ||
      (enactedId === null ? swing.optionId === ballot.optionId || !options.some(option => option.id === swing.optionId)
        : swing.optionId !== enactedId || swing.optionId !== ballot.optionId || swing.yes !== ballot.yes))) return false;

  const inRange = (value, limit) => finite(value) && Math.abs(value) <= limit && round(value) === value;
  return record(reactions) && Object.keys(reactions).length === HOUSEHOLD_KEYS.length && HOUSEHOLD_KEYS.every(key => {
    const reaction = reactions[key];
    if (!record(reaction) || !inRange(reaction.stance, VOTE_STANCE_LIMIT) ||
        (swing ? !inRange(reaction.result, VOTE_STANCE_LIMIT / 2) : reaction.result !== 0)) return false;
    const total = round(reaction.stance + reaction.result);
    return inRange(reaction.change, Math.abs(total)) && (total < 0 ? reaction.change <= 0 : reaction.change >= 0);
  });
}

function validHistory(item, index) {
  if (!record(item) || item.turn !== index + 1 || !text(item.title) || !text(item.category) || !text(item.choice) || !validEffects(item.changes) || !Array.isArray(item.events) || !item.events.every(text)) return false;
  if (item.ballot !== undefined) {
    const options = decisionById.get(item.decisionId)?.options;
    const { ballot } = item;
    if (!record(ballot) || !options?.some(option => option.id === ballot.optionId) || !int(ballot.yes) || ballot.yes > 350 ||
        (item.optionId === null ? ballot.yes >= LEGISLATIVE_MAJORITY
          : ballot.yes < LEGISLATIVE_MAJORITY || !options.some(option => option.id === item.optionId)) ||
        !validVoteFeedback(ballot, options, item.optionId)) return false;
  }
  if (item.scandalLeakDue !== undefined && (item.turn % 4 !== 3 || !int(item.scandalLeakDue) || !LEAK_DELAYS.includes(item.scandalLeakDue - item.turn) ||
      !scandalById.get(item.decisionId)?.options.some(option => option.id === item.optionId && option.risksLeak))) return false;
  if (item.growthReport !== undefined && !validGrowth(item.growthReport)) return false;
  if (item.breakdown !== undefined) {
    if (!record(item.breakdown) || !STAGES.every(key => validEffects(item.breakdown[key])) ||
        (item.breakdown.cabinet !== undefined && !validEffects(item.breakdown.cabinet)) ||
        (item.breakdown.election !== undefined && !validEffects(item.breakdown.election))) return false;
    for (const key of Object.keys(METRICS)) {
      const optional = (item.breakdown.cabinet?.[key] ?? 0) + (item.breakdown.election?.[key] ?? 0);
      const total = STAGES.reduce((sum, stage) => sum + (item.breakdown[stage][key] || 0), optional);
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
    (project.phase === undefined || ['medium', 'long'].includes(project.phase)) &&
    (project.contributionPoints === undefined || (finite(project.contributionPoints) && project.contributionPoints > 0 && project.contributionPoints <= MAX_CONTRIBUTION_POINTS)) &&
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

function validOpposition(opposition, completedTerms) {
  if (opposition == null) return true;
  return completedTerms > 0 && record(opposition) && record(opposition.weights) &&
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
  const sectors = { ...sectorBaselines('legacy') };
  return { ...state, sectors, sectorsSince: state.elapsed, opposition: state.opposition ?? null };
}

function initializeSimulation(state) {
  const economy = initializeEconomy(state);
  return { ...economy, version: 4, sectorBasis: 'legacy', simulationSince: state.elapsed,
    defenseReadiness: 50, lastProtest: state.elapsed, contributionPoints: 0 };
}

function upgradeInvestiture(state) {
  // Las asignaciones antiguas no eran pactos pagados. No cobrarlas ni
  // tratarlas como acuerdos firmados al recuperar una negociación abierta.
  const election = state.status === 'investiture' ? { ...state.election, votes: {} } : state.election;
  return { ...state, version: SAVE_VERSION, election };
}

function validSimulation(state) {
  return int(state.simulationSince) && state.simulationSince <= state.elapsed &&
    int(state.lastProtest) && state.lastProtest >= state.simulationSince && state.lastProtest <= state.elapsed &&
    finite(state.defenseReadiness) && state.defenseReadiness >= 0 && state.defenseReadiness <= 100 &&
    ['legacy', 'spain'].includes(state.sectorBasis) &&
    finite(state.contributionPoints) && state.contributionPoints >= 0 && state.contributionPoints <= MAX_CONTRIBUTION_POINTS;
}

function validPolitics(state) {
  if (!int(state.ownSeats) || state.ownSeats > 350 || (state.election && state.ownSeats !== state.election.seats) ||
      !record(state.budget) || Object.keys(state.budget).length !== Object.keys(BUDGET_SECTORS).length ||
      !Object.keys(BUDGET_SECTORS).every(key => finite(state.budget[key]) && state.budget[key] >= 0 && state.budget[key] <= 100) ||
      Math.abs(Object.values(state.budget).reduce((a, b) => a + b, 0) - 100) > .001 ||
      !int(state.budgetSince) || state.budgetSince > state.elapsed || !Array.isArray(state.policyLog)) return false;
  return state.policyLog.every(entry => record(entry) && int(entry.term) && entry.term >= 1 && entry.term <= state.term &&
    int(entry.turn) && entry.turn >= legislatureStart(state, entry.term) &&
    entry.turn <= (entry.term === state.term ? state.elapsed : legislatureStart(state, entry.term + 1)) &&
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

function validElectionCalendar(state) {
  const { termStarts, term, turn, elapsed, earlyElection } = state;
  if (termStarts !== undefined && (!Array.isArray(termStarts) || termStarts.length !== term ||
      !termStarts.every((start, index) => {
        if (index === 0) return start === 0;
        const length = start - termStarts[index - 1];
        return int(start) && length > MIN_EARLY_ELECTION_TURN && length <= TERMS;
      }))) return false;
  if (elapsed !== legislatureStart(state) + turn) return false;
  if (earlyElection == null) return true;

  const pending = state.status === 'playing';
  const closingTurn = turn + Number(pending);
  return record(earlyElection) && earlyElection.due === elapsed + Number(pending) && earlyElection.due < VICTORY_QUARTERS &&
    closingTurn > MIN_EARLY_ELECTION_TURN && closingTurn < TERMS &&
    int(earlyElection.previousSeats) && earlyElection.previousSeats <= 350 &&
    (pending ? earlyElection.previousSeats === state.ownSeats : ['investiture', 'won', 'lost'].includes(state.status));
}

export function loadGame(raw) {
  const state = readGame(raw);
  if (!state) return null;
  if (state.partyOpinion === undefined) state.partyOpinion = neutralPartyOpinion();
  if (!validPartyOpinion(state.partyOpinion)) return null;
  return state.elapsed >= VICTORY_QUARTERS && state.status !== 'victory'
    ? { ...state, status: 'victory', election: null }
    : state;
}

function readGame(raw) {
  if (typeof raw !== 'string' || raw.length > 5000000) return null;
  let state;
  try { state = JSON.parse(raw); } catch { return null; }
  if (!record(state) || ![1, 2, 3, 4, SAVE_VERSION].includes(state.version) || !int(state.seed) || state.seed > 4294967295 || state.seed === 0 || !int(state.term) || state.term < 1 || !int(state.turn) || state.turn > TERMS || !int(state.elapsed) || !validElectionCalendar(state) || !validStats(state.stats)) return null;
  if (state.identity !== undefined) {
    if (!record(state.identity)) return null;
    // La estrella ya no se ofrece, pero las partidas que la usaban siguen siendo válidas.
    if (state.identity.partyLogo === 'star') state.identity.partyLogo = 'sun';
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
  if (state.inOpposition === undefined) state.inOpposition = false;
  if (typeof state.inOpposition !== 'boolean' || (state.inOpposition && state.mode !== 'hard')) return null;
  if (state.cabinet === undefined) state.cabinet = formCabinet();
  const savedCoalition = state.cabinet?.coalition;
  if (savedCoalition && state.term === 1 && state.mode !== 'medium') return null;
  if (record(savedCoalition) && Object.hasOwn(savedCoalition, 'partyId')) {
    const { partyId, portfolio } = savedCoalition;
    if (typeof partyId !== 'string' || typeof portfolio !== 'string' || !Object.hasOwn(COALITION_PORTFOLIOS, partyId) ||
        COALITION_PORTFOLIOS[partyId] !== portfolio || Object.keys(savedCoalition).length !== 2) return null;
    state.cabinet.coalition = { [portfolio]: partyId };
  }
  if (!validCabinet(state.cabinet, state.elapsed, state.inOpposition, state.status)) return null;
  if (!Array.isArray(state.history) || state.history.length !== state.elapsed || !state.history.every(validHistory)) return null;
  if (!Array.isArray(state.timeline) || state.timeline.length !== state.elapsed + 1 || !state.timeline.every((item, index) => record(item) && item.turn === index && validStats(item.stats) && (item.groups === undefined || validGroups(item.groups)))) return null;
  if (!validOpposition(state.opposition, completedLegislatures(state)) || !validSectors(state) ||
      (state.version >= 3 && !validPolitics(state))) return null;
  if (state.status === 'victory') {
    if (state.elapsed < VICTORY_QUARTERS || state.election !== null) return null;
  } else if (state.elapsed === 0 && state.status === 'investiture') {
    if (!validOpeningInvestiture(state)) return null;
  } else if (state.turn < TERMS && (!state.earlyElection || state.earlyElection.due > state.elapsed)) {
    if (state.status !== 'playing' || state.election !== null) return null;
  } else {
    const result = state.election;
    if (!record(result) || !int(result.seats) || result.seats > 350 || !finite(result.vote) || result.vote < 0 || result.vote > 100 || result.term !== state.term) return null;
    if (state.version < 3 || result.votes === undefined) {
      if (result.won !== (result.seats >= 176) || state.status !== (result.won ? 'won' : 'lost')) return null;
    } else {
      if (!record(result.votes) || !Object.entries(result.votes).every(([id, vote]) => PARTIES.some(p => p.id === id) && ['yes', 'no', 'abstain'].includes(vote))) return null;
      const chamber = allocateParliament(result.seats, state.opposition?.weights);
      if (state.status === 'investiture') {
        if (result.won !== null || result.seats >= 176 || result.investiture !== undefined) return null;
        if (state.version === SAVE_VERSION) {
          if (chamber.some(party => !party.seats && Object.hasOwn(result.votes, party.id))) return null;
          const { cost, capacity, budgetRoom } = investiturePlan(chamber, result.votes, state.stats.trust, state.budget);
          if (!investitureFits(cost, capacity, budgetRoom)) return null;
        }
      } else {
        const tally = tallyInvestiture(chamber, result.votes);
        if (result.won !== tally.won || state.status !== (tally.won ? 'won' : 'lost') || !record(result.investiture) ||
            !Object.keys(tally).every(key => result.investiture[key] === tally[key])) return null;
      }
    }
  }
  if (state.version === 1) {
    if (!Array.isArray(state.pending) || !state.pending.every(item => record(item) && int(item.due) && item.due > state.elapsed && item.due <= state.elapsed + TERMS && validEffects(item.effects) && text(item.text))) return null;
    return upgradeInvestiture(initializeSimulation(upgrade(migrateLegacy(state))));
  }
  if (!validGroups(state.groups) || !int(state.societySince) || state.societySince > state.elapsed || Object.hasOwn(state, 'pending')) return null;
  if (!Array.isArray(state.projects) || !state.projects.every(project => validProject(project, state.elapsed)) || new Set(state.projects.map(project => project.id)).size !== state.projects.length) return null;
  if (state.version === 2) return upgradeInvestiture(initializeSimulation(upgrade(state)));
  if (state.version === 3) return upgradeInvestiture(initializeSimulation(state));
  if (!state.sectors || !validSimulation(state)) return null;
  return state.version === SAVE_VERSION ? state : upgradeInvestiture(state);
}
