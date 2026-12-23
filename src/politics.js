import { HOUSEHOLDS, SECTOR_BASELINES, electorateChange } from './economy.js';
import { VOTE_REFERENCE } from './spain-data.js';
import { PROPOSAL_SUPPORT } from './party-proposals.js';

export const PLAYER_COLOR = '#ae7955';

// Últimos resultados consultados, 29-11-2026; fuente Ministerio del Interior vía RTVE.
export const ELECTION_REFERENCE = {
  date: '29 de noviembre de 2026',
  url: 'https://resultados-elecciones.rtve.es/generales/2026/congreso/',
};
export const PARTIES = [
  { id: 'pp', name: 'PP', seats: 132, color: '#4d9fea' },
  { id: 'psoe', name: 'PSOE', seats: 117, color: '#e65e68' },
  { id: 'vox', name: 'VOX', seats: 52, color: '#79b342' },
  { id: 'erc', name: 'ERC', seats: 11, color: '#edb83f' },
  { id: 'frente', name: 'Frente Amplio', seats: 10, color: '#d780b5' },
  { id: 'bildu', name: 'EH Bildu', seats: 7, color: '#a0bf78' },
  { id: 'junts', name: 'Junts', seats: 5, color: '#50c7ba' },
  { id: 'aa', name: 'Adelante Andalucía', seats: 4, color: '#36a18e' },
  { id: 'compromis', name: 'Compromís-FV', seats: 3, color: '#ed9759' },
  { id: 'bng', name: 'BNG', seats: 2, color: '#8ec8e1' },
  { id: 'pnv', name: 'PNV', seats: 3, color: '#368c69' },
  { id: 'cc', name: 'Coalición Canaria', seats: 2, color: '#e0cf69' },
  { id: 'upn', name: 'UPN-PP', seats: 2, color: '#c06878' },
];

export const PARTY_LOGOS = {
  sun: { label: 'Sol', path: 'M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z' },
  leaf: { label: 'Hoja', path: 'M20 4c-8 0-15 3-15 10a5 5 0 0 0 5 5c7 0 10-7 10-15ZM4 21l10-10' },
  mountain: { label: 'Montaña', path: 'M2 19 9 6l4 7 2-3 7 9ZM7 10l2 2 2-2' },
  bridge: { label: 'Puente', path: 'M2 17h20M5 7v13m14-13v13M2 12c1.4 0 2.3-1.1 3-3 2 4.5 4.3 6.5 7 6.5s5-2 7-6.5c.7 1.9 1.6 3 3 3' },
  compass: { label: 'Brújula', path: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM16 8l-2 6-6 2 2-6Z' },
  lighthouse: { label: 'Faro', path: 'M8 11V7l4-4 4 4v4M8 11h8l2 10H6l2-10Zm2 10v-4h4v4M3 9l2-1m14 0 2 1' },
  scales: { label: 'Balanza', path: 'M12 3v18m-5 0h10M4 7h16M6 7l-4 8a4.5 4.5 0 0 0 8 0L6 7Zm12 0-4 8a4.5 4.5 0 0 0 8 0l-4-8Z' },
  book: { label: 'Libro', path: 'M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1Zm0 0v14' },
  shield: { label: 'Escudo', path: 'M12 3 4 6v5c0 5 3 8 8 10 5-2 8-5 8-10V6l-8-3Zm-3 9 2 2 4-4' },
  waves: { label: 'Olas', path: 'M2 7q2.5-3 5 0t5 0 5 0 5 0M2 12q2.5-3 5 0t5 0 5 0 5 0M2 17q2.5-3 5 0t5 0 5 0 5 0' },
  torch: { label: 'Antorcha', path: 'M12 2c1 3-2.5 4.5-1 7 1.5-1 2-2 2-3 2 1.5 3 3 3 4.5a4 4 0 0 1-8 0c0-3 2-5 4-8.5ZM7 17h10m-8 0 2 5h2l2-5' },
  gear: { label: 'Engranaje', path: 'M9 3h6v3l2 1 2.6-1.5 2 3.5L19 10.5v3l2.6 1.5-2 3.5L17 17l-2 1v3H9v-3l-2-1-2.6 1.5-2-3.5L5 13.5v-3L2.4 9l2-3.5L7 7l2-1V3ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z' },
};

// Hamilton/restos mayores: la suma entera es exacta, también con un solo escaño libre.
export function allocateParliament(ownSeats, weights) {
  if (!Number.isInteger(ownSeats) || ownSeats < 0 || ownSeats > 350) throw new Error('Número de escaños inválido.');
  const remaining = 350 - ownSeats;
  const total = weights ? PARTIES.reduce((sum, party) => sum + weights[party.id], 0) : 350;
  const parties = PARTIES.map((party, index) => {
    const numerator = remaining * (weights ? weights[party.id] : party.seats);
    return { ...party, seats: Math.floor(numerator / total), remainder: numerator % total, index };
  });
  const extra = remaining - parties.reduce((sum, party) => sum + party.seats, 0);
  const ranked = [...parties].sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (let i = 0; i < extra; i++) ranked[i].seats++;
  return [...parties.map(({ remainder, index, ...party }) => party),
    { id: 'player', name: 'Tu partido', seats: ownSeats, color: PLAYER_COLOR }];
}

export function proposalSupportFor(chamber, optionId) {
  const evidence = PROPOSAL_SUPPORT[optionId];
  if (!evidence) return [];
  return chamber.filter(party => party.id !== 'player' && party.seats > 0)
    .sort((a, b) => b.seats - a.seats).slice(0, 6).flatMap(party => {
      const match = evidence.find(source => source.partyId === party.id);
      return match ? [{ id: party.id, name: party.name, color: party.color, url: match.url, title: match.title }] : [];
    });
}

// Coordenadas y acuerdos de juego: no representan votos ni compromisos reales.
const BALLOT_PROFILES = {
  pp: [35, -5], vox: [35, -55], psoe: [-25, 30], frente: [-65, 50],
  erc: [-45, 50], bildu: [-60, 45], junts: [15, 20], aa: [-65, 45],
  compromis: [-45, 45], bng: [-55, 45], pnv: [20, 15], cc: [10, 10], upn: [40, -20],
};

function rivalGovernment(rivals, opening) {
  const present = new Map(rivals.map(party => [party.id, party]));
  if (opening) return ['pp', 'vox'].filter(id => present.has(id));

  // Bloques compatibles simplificados; se prefiere una mayoría con pocos socios.
  const blocs = [
    ['pp', 'vox', 'upn', 'cc'],
    ['psoe', 'frente', 'erc', 'bildu', 'junts', 'aa', 'compromis', 'bng', 'pnv', 'cc'],
  ];
  let majority;
  for (const [id, ...partners] of blocs) {
    const leader = present.get(id);
    if (!leader) continue;
    const available = partners.map(partner => present.get(partner)).filter(Boolean).sort((a, b) => b.seats - a.seats);
    const ids = [id];
    let seats = leader.seats;
    for (const partner of available) {
      if (seats >= 176) break;
      seats += partner.seats;
      ids.push(partner.id);
    }
    if (seats >= 176 && (!majority || ids.length < majority.ids.length ||
        (ids.length === majority.ids.length && leader.seats > majority.leaderSeats))) {
      majority = { ids, leaderSeats: leader.seats };
    }
  }
  if (majority) return majority.ids;
  // Sin mayoría viable, gobierna en minoría el partido rival más votado.
  const largest = rivals.reduce((best, party) => !best || party.seats > best.seats ? party : best, null);
  return largest ? [largest.id] : [];
}

const rivalParties = chamber => chamber.filter(party => party.id !== 'player' && party.seats > 0);

function preferredOption(options, id, preferred) {
  const [economic, social] = BALLOT_PROFILES[id] ?? [0, 0];
  let best;
  let bestScore = -Infinity;
  for (const { id: optionId, ideology } of options) {
    const distance = (economic - (ideology?.economic ?? 0)) ** 2 + (social - (ideology?.social ?? 0)) ** 2;
    const overlap = PROPOSAL_SUPPORT[optionId]?.some(source => source.partyId === id);
    const score = -distance + (overlap ? 1200 : 0) + (optionId === preferred ? 800 : 0);
    if (score <= bestScore) continue;
    bestScore = score;
    best = optionId;
  }
  return best;
}

export function parliamentaryBallot(chamber, decision, opening) {
  const rivals = rivalParties(chamber);
  const government = rivalGovernment(rivals, opening);
  const support = Object.fromEntries(decision.options.map(option => [option.id, 0]));
  const leader = government[0];
  const governmentChoice = leader ? preferredOption(decision.options, leader) : null;
  const votes = rivals.map(({ id, name, color, seats }) => {
    const optionId = id === leader ? governmentChoice :
      preferredOption(decision.options, id, government.includes(id) ? governmentChoice : null);
    support[optionId] += seats;
    return { id, name, color, seats, optionId };
  });
  return { government, votes, support };
}

export function proposalStances(chamber, decision, ballot) {
  const options = decision.proposedOptions ?? decision.options;
  const votes = ballot?.votes ?? rivalParties(chamber).map(party => ({
    ...party, optionId: preferredOption(options, party.id),
  }));
  return Object.fromEntries(options.map(({ id }) =>
    [id, votes.map(vote => ({ ...vote, supports: vote.optionId === id }))]));
}

export const ELECTION_ISSUES = Object.freeze({
  households: 'Situación de los hogares',
  employment: 'Desempleo',
  debt: 'Deuda pública',
  services: 'Servicios públicos',
  cohesion: 'Cohesión social',
  climate: 'Transición ecológica',
  technology: 'Actividad tecnológica',
  defense: 'Industria de defensa',
  agriculture: 'Agricultura',
  industry: 'Industria',
  tourism: 'Turismo',
  energy: 'Energía',
  construction: 'Construcción',
  transport: 'Transporte',
});

// Afinidades ficticias para repartir la oposición simulada, no perfiles de votantes reales.
const OPPOSITION_PROFILES = {
  pp: { debt: .8, services: -.3, cohesion: -.2, technology: .5, construction: .4, tourism: .3 },
  psoe: { households: .4, employment: .5, debt: -.2, services: .7, cohesion: .4, climate: .3, energy: .4, transport: .4 },
  vox: { households: .5, debt: .2, services: -.3, cohesion: -.6, climate: -.5, defense: .8, agriculture: .7 },
  erc: { services: .3, cohesion: .7, climate: .4, technology: .5, transport: .6 },
  frente: { households: .8, employment: .6, debt: -.5, services: .9, cohesion: .5, climate: .8, energy: .6 },
  bildu: { households: .7, employment: .5, debt: -.4, services: .8, cohesion: .7, climate: .6, industry: .6 },
  junts: { debt: .5, cohesion: .5, technology: .7, industry: .6 },
  aa: { households: .9, employment: .7, debt: -.4, services: .7, cohesion: .5, agriculture: .7, tourism: .5 },
  compromis: { households: .5, services: .6, cohesion: .5, climate: .8, agriculture: .6, transport: .7 },
  bng: { households: .6, employment: .5, services: .6, cohesion: .6, agriculture: .7, industry: .5 },
  pnv: { debt: .5, cohesion: .4, industry: .9, technology: .5 },
  cc: { services: .3, cohesion: .4, tourism: .9, transport: .7 },
  upn: { debt: .5, climate: -.2, agriculture: .8, industry: .3 },
};

export function publicPressures(stats, groups, sectors, prices = 1, baselines = SECTOR_BASELINES) {
  const households = Object.entries(HOUSEHOLDS)
    .reduce((sum, [id, { weight, income }]) => {
      const group = groups[id];
      const incomePressure = Math.max(0, 100 - 50 * group.income / prices / income);
      return sum + weight * ((100 - group.approval) * .4 +
        (100 - group.security) * .4 + incomePressure * .2);
    }, 0);
  const pressures = {
    households,
    employment: stats.unemployment * 2.5,
    debt: (stats.debt - 20) / 2,
    services: 100 - stats.services,
    cohesion: 100 - stats.cohesion,
    climate: 100 - stats.climate,
  };
  for (const [id, activity] of Object.entries(sectors)) pressures[id] = Math.min(100, Math.max(0, baselines[id] - activity) * 2);
  return pressures;
}

export function simulateOpposition(stats, groups, sectors, { elapsed = 0, prices = 1, baselines = SECTOR_BASELINES } = {}) {
  const pressures = publicPressures(stats, groups, sectors, prices, baselines);
  const baseline = { households: 53, employment: 28, debt: 42, services: 42, cohesion: 45, climate: 50 };
  const composition = electorateChange(elapsed);
  const weights = Object.fromEntries(PARTIES.map(party => {
    const response = Object.entries(OPPOSITION_PROFILES[party.id]).reduce(
      (sum, [issue, affinity]) => sum + affinity * (pressures[issue] - (baseline[issue] ?? 0)) / 100, 0);
    // El reparto de referencia ya incluye la composición de partida. Solo
    // se ponderan los cambios proyectados, sin deducir tasas de participación.
    const gaps = VOTE_REFERENCE.groups[party.id];
    const demographicAdjustment = gaps ? (gaps.age * composition.age + gaps.gender * composition.gender) * 3.5 : 0;
    return [party.id, Math.max(1, Math.min(100000,
      Math.round((party.seats * Math.max(.25, 1 + response) + demographicAdjustment) * 100)))];
  }));
  const issues = Object.keys(ELECTION_ISSUES)
    .sort((a, b) => pressures[b] - pressures[a])
    .slice(0, 3);
  return { weights, issues };
}

// Prioridades ficticias para negociar en el juego, no compromisos reales.
const pactPriorities = {
  pp: 'infrastructure', psoe: 'social', vox: 'defense', erc: 'education', frente: 'housing',
  bildu: 'social', junts: 'infrastructure', aa: 'health', compromis: 'climate', bng: 'infrastructure',
  pnv: 'infrastructure', cc: 'infrastructure', upn: 'administration',
};

export function investitureOffer(party, vote) {
  if (!party.seats || (vote !== 'yes' && vote !== 'abstain')) return null;
  const cost = vote === 'yes' ? 2 + Math.ceil(party.seats / 20) : 1 + Math.ceil(party.seats / 35);
  return { cost, sector: pactPriorities[party.id] };
}

export function investiturePlan(chamber, votes, trust, budget) {
  const capacity = 2 + Math.floor(trust / 20) + Math.floor(chamber.find(party => party.id === 'player').seats / 70);
  const priorities = {};
  let cost = 0;
  for (const party of chamber) {
    const offer = investitureOffer(party, votes[party.id]);
    if (!offer) continue;
    cost += offer.cost;
    priorities[offer.sector] = (priorities[offer.sector] ?? 0) + offer.cost;
  }
  const budgetRoom = Object.entries(budget).reduce((sum, [id, share]) =>
    sum + (Object.hasOwn(priorities, id) ? 0 : share), 0);
  return { capacity, cost, budgetRoom, priorities };
}

export const investitureFits = (cost, capacity, budgetRoom) => cost <= capacity && cost <= budgetRoom + 1e-9;

export function fundInvestitureBudget(budget, { cost, budgetRoom, priorities }) {
  // Se aumenta cada partida pactada por separado. Solo las no pactadas
  // ceden una parte proporcional del margen necesario para cumplirlas.
  const remaining = Math.max(0, 1 - cost / budgetRoom);
  return Object.fromEntries(Object.entries(budget).map(([id, share]) =>
    [id, Object.hasOwn(priorities, id) ? share + priorities[id] : share * remaining]));
}

export function tallyInvestiture(chamber, votes) {
  let yes = 0, no = 0, abstain = 0;
  for (const party of chamber) {
    const vote = party.id === 'player' ? 'yes' : votes[party.id] || 'no';
    if (vote === 'yes') yes += party.seats;
    else if (vote === 'abstain') abstain += party.seats;
    else no += party.seats;
  }
  return { yes, no, abstain, won: yes >= 176 || yes > no, round: yes >= 176 ? 1 : 2 };
}

export const BUDGET_SECTORS = {
  health: { label: 'Sanidad', color: '#87bfa7' },
  education: { label: 'Educación y ciencia', color: '#79aad3' },
  social: { label: 'Pensiones y protección social', color: '#c99bbb' },
  housing: { label: 'Vivienda', color: '#dfc787' },
  infrastructure: { label: 'Infraestructuras y transportes', color: '#c88c6a' },
  defense: { label: 'Defensa y seguridad', color: '#b6ba83' },
  climate: { label: 'Energía y medioambiente', color: '#5fa79d' },
  administration: { label: 'Administración y otros gastos', color: '#94a0b0' },
};
export const INITIAL_BUDGET = Object.freeze({ health: 18, education: 12, social: 30, housing: 5, infrastructure: 10, defense: 5, climate: 8, administration: 12 });

export function redistributeBudget(budget, changes) {
  if (!changes) return budget;
  const sectors = Object.keys(BUDGET_SECTORS);
  const weights = sectors.map(key => Math.max(0, budget[key] + (changes[key] || 0)));
  const total = weights.reduce((sum, value) => sum + value, 0);
  if (!total) return budget;
  const exact = weights.map(value => value / total * 1000);
  const tenths = exact.map(Math.floor);
  const order = sectors.map((_, i) => i).sort((a, b) => (exact[b] - tenths[b]) - (exact[a] - tenths[a]) || a - b);
  const remaining = 1000 - tenths.reduce((a, b) => a + b, 0);
  for (let i = 0; i < remaining; i++) tenths[order[i]]++;
  return Object.fromEntries(sectors.map((key, i) => [key, tenths[i] / 10]));
}

export function governmentProfile(log, term) {
  let economic = 0, social = 0, count = 0;
  for (const entry of log) {
    if (entry.term !== term) continue;
    economic += entry.ideology.economic;
    social += entry.ideology.social;
    count++;
  }
  return count ? { economic: Math.round(economic / count), social: Math.round(social / count), count } : null;
}
