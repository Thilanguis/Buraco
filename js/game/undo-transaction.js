export function cloneGameValue(value) {
  return value == null ? value : JSON.parse(JSON.stringify(value));
}

export function createUndoTransaction(gameState, uiState = {}, metadata = {}) {
  if (!gameState) return null;
  return {
    version: 1,
    state: cloneGameValue(gameState),
    ui: cloneGameValue(uiState),
    actorPlayerId: metadata.actorPlayerId ?? gameState.currentPlayer ?? null,
    actionType: metadata.actionType || 'gameAction',
    appliedActionId: metadata.appliedActionId ?? null,
    appliedBossRevision: metadata.appliedBossRevision ?? null,
    createdAt: metadata.createdAt || Date.now(),
  };
}

export function restoreUndoTransaction(transaction) {
  if (!transaction?.state) return null;
  return {
    state: cloneGameValue(transaction.state),
    ui: cloneGameValue(transaction.ui || {}),
    actorPlayerId: transaction.actorPlayerId ?? null,
    actionType: transaction.actionType || 'gameAction',
  };
}

export function canRestoreUndoTransaction(transaction, gameState, localPlayerId) {
  if (!transaction?.state || !gameState || gameState.finished) return false;
  if (gameState.pause?.paused || gameState.pause?.request || gameState.surrender?.active || gameState.debugPaused) return false;
  if (transaction.state.matchStartedAt !== gameState.matchStartedAt) return false;
  if (transaction.actorPlayerId !== localPlayerId) return false;
  if (gameState.boss?.result) return false;
  if (gameState.boss) {
    const turnsElapsed = (gameState.turnNumber || 0) - (transaction.state.turnNumber || 0);
    if (turnsElapsed < 0 || turnsElapsed > 1) return false;
    const currentAction = gameState.lastAction;
    const appliedId = currentAction?.type === 'undoMove' ? currentAction.restoredActionId : currentAction?.id;
    const previousAction = transaction.state.lastAction;
    const previousId = previousAction?.type === 'undoMove' ? previousAction.restoredActionId : previousAction?.id;
    if ((appliedId ?? null) === (previousId ?? null)) return false;
    if (transaction.appliedActionId) {
      if (turnsElapsed !== 0 || appliedId !== transaction.appliedActionId) return false;
      if (currentAction?.type !== 'undoMove' && transaction.appliedBossRevision != null
        && Number(gameState.bossStateRevision) !== transaction.appliedBossRevision) return false;
    }
  }
  const lastActor = gameState.lastAction?.playerId;
  return lastActor == null || lastActor === localPlayerId;
}
