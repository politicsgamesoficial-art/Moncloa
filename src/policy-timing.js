const cache = new WeakMap();
const decimal = value => Math.sign(value) * Math.round(Math.abs(value) * 10) / 10;
const spans = [
  { phase: 'medium', turns: 4, title: 'Efectos a medio plazo' },
  { phase: 'long', turns: 8, title: 'Efectos a largo plazo' },
];

// Los votos y compromisos fiscales se producen al firmar. El resto del
// impacto se distribuye entre la entrada en vigor y los dos años siguientes.
function split(effects, immediate, medium, long, signedCommitments = false) {
  for (const [key, delta] of Object.entries(effects)) {
    if (!delta) continue;
    if (signedCommitments && (key === 'seats' || key === 'debt')) {
      immediate[key] = delta;
      continue;
    }
    const first = decimal(delta * .3);
    const second = decimal((delta - first) * .58);
    const third = decimal(delta - first - second);
    if (first) immediate[key] = first;
    if (second) medium[key] = second;
    if (third) long[key] = third;
  }
}

export function policyTiming(policy) {
  if (cache.has(policy)) return cache.get(policy);
  const immediate = { effects: {} };
  const planned = spans.map(({ title, ...span }) => ({ ...span, effects: {}, text: `${title} de «${policy.label ?? policy.name}».` }));
  const stages = [immediate, ...planned];
  split(policy.effects, ...stages.map(stage => stage.effects), true);
  if (policy.sectorEffects) {
    const parts = stages.map(() => ({}));
    split(policy.sectorEffects, ...parts);
    for (const [i, effects] of parts.entries()) if (Object.keys(effects).length) stages[i].sectorEffects = effects;
  }
  for (const [group, effects] of Object.entries(policy.groupEffects ?? {})) {
    const parts = stages.map(() => ({}));
    split(effects, ...parts);
    for (const [i, part] of parts.entries()) if (Object.keys(part).length) (stages[i].groupEffects ??= {})[group] = part;
  }
  if (policy.contributionPoints) {
    planned[0].contributionPoints = decimal(policy.contributionPoints * .6);
    planned[1].contributionPoints = decimal(policy.contributionPoints - planned[0].contributionPoints);
  }
  const scheduled = planned.filter(stage => Object.keys(stage.effects).length || stage.sectorEffects || stage.groupEffects || stage.contributionPoints);
  if (policy.delayed) scheduled.unshift(policy.delayed);
  const timing = { immediate, scheduled };
  cache.set(policy, timing);
  return timing;
}
