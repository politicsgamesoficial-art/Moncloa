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
export const SECTOR_BASE = 100;
export const SECTOR_MIN = 50;
export const SECTOR_MAX = 150;
