import { DEMOGRAPHIC_REFERENCE, IRPF_REFERENCE, SECTOR_REFERENCES } from './spain-data.js';

// Hogares de la ECV: renta disponible equivalente de 2023, no salarios ni personas.
export const HOUSEHOLD_REFERENCE = 'https://www.caixabankresearch.com/sites/default/files/content/file/2025/09/03/34411/im09_25_07_ee_focus_8_es.pdf';
export const HOUSEHOLDS = {
  low: { label: 'Renta baja', weight: .304, income: 950, security: 38, participation: .65, exposure: 2 },
  middle: { label: 'Renta media', weight: .615, income: 1700, security: 62, participation: 1, exposure: 1.2 },
  high: { label: 'Renta alta', weight: .081, income: 3600, security: 85, participation: 1.4, exposure: .4 },
};

// Pesos de la simulación para trasladar cambios al crecimiento; no son cuotas reales del PIB.
export const SECTORS = {
  technology: { label: 'Tecnología', weight: .15 },
  defense: { label: 'Industria de defensa', weight: .03 },
  agriculture: { label: 'Agricultura', weight: .06 },
  industry: { label: 'Industria', weight: .24 },
  tourism: { label: 'Turismo', weight: .14 },
  energy: { label: 'Energía', weight: .08 },
  construction: { label: 'Construcción', weight: .14 },
  transport: { label: 'Transporte', weight: .16 },
};
const SECTOR_BASE = 100;
const neutralSectors = Object.fromEntries(Object.keys(SECTORS).map(id => [id, SECTOR_BASE]));
export const SECTOR_MIN = 50;
export const SECTOR_MAX = 150;
const round = value => Math.round(value * 10) / 10;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// Los indicadores no son comparables en nivel: se usa media variación interanual
// como impulso de partida sobre un índice simulado neutro de 100.
export const SECTOR_BASELINES = Object.fromEntries(Object.entries(SECTOR_REFERENCES)
  .map(([id, reference]) => [id, round(clamp(SECTOR_BASE + reference.annualChange / 2, SECTOR_MIN, SECTOR_MAX))]));
export const sectorBaselines = basis => basis === 'legacy' ? neutralSectors : SECTOR_BASELINES;

export const START_YEAR = 2028;
export const MODEL_INFLATION = 2;
export const BASE_UNEMPLOYMENT = 11.2;
export const BASE_DEBT = 105.2;
const INTEREST_RATE = .024;
const MODEL_SPENDING_GDP = 44;
const MODEL_PENSION_GDP = 12.9;
const MODEL_IRPF_GDP = 8.5;
const MODEL_CONTRIBUTIONS_GDP = 12.9;
// Hipótesis del juego: las rentas laborales de los grupos más bajos
// reaccionan más al empleo. Las cuotas de partida proceden de la estimación fiscal.
const IRPF_EXPOSURE = [.85, .55, .25, .10];
const irpfElasticity = IRPF_REFERENCE.groups.reduce((sum, group, index) => sum + group.quota / 100 * IRPF_EXPOSURE[index], 0);
const ages = Object.entries(DEMOGRAPHIC_REFERENCE.oldAgeShares).map(([year, share]) => [Number(year), share]);
const adults = Object.entries(DEMOGRAPHIC_REFERENCE.adultShares);
const adultAges = adults.map(([year, { older }]) => [Number(year), older]);
const adultGender = adults.map(([year, { women }]) => [Number(year), women]);

export function priceLevel(elapsed, since = 0) {
  return (1 + MODEL_INFLATION / 100) ** ((elapsed - since) / 4);
}

function interpolatedShare(elapsed, series) {
  const year = START_YEAR + elapsed / 4;
  let previous = series[0];
  for (const point of series) {
    if (year <= point[0]) {
      if (point === previous) return point[1];
      return previous[1] + (point[1] - previous[1]) * (year - previous[0]) / (point[0] - previous[0]);
    }
    previous = point;
  }
  return previous[1];
}

const oldAgeShare = elapsed => interpolatedShare(elapsed, ages);
const START_OLD_AGE_SHARE = oldAgeShare(0);
const initialAdultAge = interpolatedShare(0, adultAges);
const initialAdultGender = interpolatedShare(0, adultGender);

export function electorateChange(elapsed) {
  return {
    age: (interpolatedShare(elapsed, adultAges) - initialAdultAge) / 100,
    gender: (interpolatedShare(elapsed, adultGender) - initialAdultGender) / 100,
  };
}
const employmentChange = unemployment => (BASE_UNEMPLOYMENT - unemployment) / (100 - BASE_UNEMPLOYMENT);
const pensionChange = elapsed => oldAgeShare(elapsed) / START_OLD_AGE_SHARE - 1;
const interestGDP = debt => debt * INTEREST_RATE;

export function demographicOutlook(elapsed, unemployment) {
  const age65Share = oldAgeShare(elapsed);
  const pensioners = DEMOGRAPHIC_REFERENCE.pensioners * age65Share / START_OLD_AGE_SHARE;
  const affiliates = DEMOGRAPHIC_REFERENCE.affiliates * (1 + employmentChange(unemployment));
  return { age65Share, pensioners, affiliates, ratio: affiliates / pensioners };
}

export function fiscalImpact(debt, unemployment, elapsed, contributionPoints) {
  const employment = employmentChange(unemployment);
  const irpfGDP = MODEL_IRPF_GDP * (1 + irpfElasticity * employment);
  const contributionsGDP = (MODEL_CONTRIBUTIONS_GDP + contributionPoints) * (1 + employment);
  return {
    // Conserva el saldo estructural de partida: los intereses se separan
    // del antiguo coste base en lugar de volver a cargarlos por encima.
    debtBase: .35 - interestGDP(BASE_DEBT) / 4,
    debtInterest: interestGDP(debt) / 4,
    debtPensions: MODEL_PENSION_GDP * pensionChange(elapsed) / 4,
    debtEmployment: -(irpfGDP + contributionsGDP - MODEL_IRPF_GDP - MODEL_CONTRIBUTIONS_GDP) / 4,
    irpfGDP, contributionsGDP,
  };
}

export function discretionaryFraction(debt, elapsed) {
  return 1 - (interestGDP(debt) + MODEL_PENSION_GDP * pensionChange(elapsed)) / MODEL_SPENDING_GDP;
}

export function budgetWithInterest(priorities, debt, elapsed = 0) {
  const interest = Math.round(1000 * interestGDP(debt) / MODEL_SPENDING_GDP);
  const pensions = Math.round(1000 * MODEL_PENSION_GDP * pensionChange(elapsed) / MODEL_SPENDING_GDP);
  const available = 1000 - interest - pensions;
  const shares = Object.entries(priorities).map(([id, priority]) => {
    const exact = priority * available / 100;
    return { id, tenths: Math.floor(exact), remainder: exact - Math.floor(exact) };
  });
  const unassigned = available - shares.reduce((sum, share) => sum + share.tenths, 0);
  const ranked = [...shares].sort((a, b) => b.remainder - a.remainder);
  for (let i = 0; i < unassigned; i++) ranked[i].tenths++;
  return Object.fromEntries([
    ...shares.map(({ id, tenths }) => [id, (tenths + (id === 'social' ? pensions : 0)) / 10]),
    ['interest', interest / 10],
  ]);
}
