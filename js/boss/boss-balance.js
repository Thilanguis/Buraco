export const MATRIARCH_GRAFT_PARTIAL_HEAL = 50;
export const MATRIARCH_MAX_FLOWERS = 10;
const LEGACY_MATRIARCH_GARDEN = Object.freeze({
  graftPartialHeal: MATRIARCH_GRAFT_PARTIAL_HEAL, propagationGap: 1, reachableTargets: false, firstCleanRelief: 0,
});
export const MATRIARCH_GARDEN = Object.freeze({
  graftPartialHeal: 20, propagationGap: 2, reachableTargets: true, firstCleanRelief: 1,
});
export function getMatriarchGarden(boss) {
  return boss?.natureBalanceVersion === 1 ? MATRIARCH_GARDEN : LEGACY_MATRIARCH_GARDEN;
}
export const COOPERATIVE_BALANCE_VERSION = 2;
export const NEHELENIA_FAILURE_POINTS = Object.freeze({
  mirrored_meld: 14, follow_reflection: 12, discard_mirror: 12, eternal_nightmare: 20,
});
export function neheleniaFailurePoints(source, abilityId) {
  return (source?.payload || source)?.failureMirrorPoints ?? NEHELENIA_FAILURE_POINTS[abilityId];
}

export function getRestorativeDewHealing(phase, cardsPlayed) {
  const count = Math.max(0, Number(cardsPlayed) || 0);
  const currentPhase = Math.max(1, Math.min(3, Number(phase) || 1));
  const values = currentPhase === 1
    ? [100, 65, 30]
    : currentPhase === 2
      ? [120, 80, 40]
      : [150, 100, 50];
  if (count <= 1) return values[0];
  if (count <= 3) return values[1];
  if (count <= 5) return values[2];
  return 0;
}
