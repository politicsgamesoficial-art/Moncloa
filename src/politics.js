import { HOUSEHOLDS, SECTOR_BASE } from './economy.js';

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
  star: { label: 'Estrella', path: 'M12 3 14.8 8.6 21 9.5 16.5 13.8 17.6 20 12 17.1 6.4 20 7.5 13.8 3 9.5 9.2 8.6Z' },
  sun: { label: 'Sol', path: 'M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z' },
  leaf: { label: 'Hoja', path: 'M20 4c-8 0-15 3-15 10a5 5 0 0 0 5 5c7 0 10-7 10-15ZM4 21l10-10' },
  mountain: { label: 'Montaña', path: 'M2 19 9 6l4 7 2-3 7 9ZM7 10l2 2 2-2' },
  bridge: { label: 'Puente', path: 'M2 17h20M5 7v13m14-13v13M2 12c1.4 0 2.3-1.1 3-3 2 4.5 4.3 6.5 7 6.5s5-2 7-6.5c.7 1.9 1.6 3 3 3' },
  compass: { label: 'Brújula', path: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM16 8l-2 6-6 2 2-6Z' },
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

export function simulateOpposition(stats, groups, sectors) {
  const households = Object.entries(HOUSEHOLDS)
    .reduce((sum, [id, { weight }]) => {
      const group = groups[id];
      return sum + weight * ((100 - group.approval) * 0.4 +
        (100 - group.security) * 0.4 + (100 - group.income / 500) * 0.2);
    }, 0);
  const pressures = {
    households,
    employment: stats.unemployment * 2.5,
    debt: (stats.debt - 20) / 2,
    services: 100 - stats.services,
    cohesion: 100 - stats.cohesion,
    climate: 100 - stats.climate,
  };
  const baseline = { households: 53, employment: 28, debt: 42, services: 42, cohesion: 45, climate: 50 };
  for (const [id, activity] of Object.entries(sectors)) pressures[id] = Math.max(0, SECTOR_BASE - activity) * 2;
  const weights = Object.fromEntries(PARTIES.map(party => {
    const response = Object.entries(OPPOSITION_PROFILES[party.id]).reduce(
      (sum, [issue, affinity]) => sum + affinity * (pressures[issue] - (baseline[issue] ?? 0)) / 100, 0);
    return [party.id, Math.max(1, Math.min(100000,
      Math.round(party.seats * 100 * Math.max(0.25, 1 + response))))];
  }));
  const issues = Object.keys(ELECTION_ISSUES)
    .sort((a, b) => pressures[b] - pressures[a])
    .slice(0, 3);
  return { weights, issues };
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
