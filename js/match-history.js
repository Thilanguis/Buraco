export function historyIdentity(gameId, state) {
  return `${gameId}_${state.matchStartedAt}`;
}

// Não aplicar defaults atuais a registros antigos: ausente não significa ativado.
export function recordedDominationOptions(state) {
  if (state?.mode !== '1x1_dominacao') return null;
  const source = state.dominationOptions;
  return {
    plus: typeof source?.plus === 'boolean' ? source.plus : null,
    ...(typeof source?.decree === 'boolean' ? { decree: source.decree } : {}),
    search: typeof source?.search === 'boolean' ? source.search : null,
    vision: typeof source?.vision === 'boolean' ? source.vision : null,
    friend: typeof source?.friend === 'boolean' ? source.friend : null,
    friendCapacity: [0,1,2].includes(source?.friendCapacity) ? source.friendCapacity : null,
  };
}

export function buildMatchSummary(gameId, state, scores) {
  if (!state?.finished || !state.matchStartedAt || !state.matchFinishedAt) return null;
  const participants = state.players.map(p => ({ seat: p.id, uid: p.accountUid || null, name: p.name, teamId: p.teamId, bot: /bot/i.test(p.name) }));
  const participantIds = [...new Set(participants.map(p => p.uid).filter(Boolean))];
  if (!participantIds.length) return null;
  const boss = state.mode.startsWith('boss_');
  const test = !!(state.historyTest || state.debugScenario?.active);
  const reinforcements = boss ? Object.entries(state.boss?.reinforcement?.used || {})
    .filter(([, entry]) => Number.isInteger(entry?.count) && ['direct', 'indirect'].includes(entry.kind))
    .map(([seat, entry]) => ({ seat: Number(seat), count: entry.count, kind: entry.kind })) : [];
  const best = Math.max(...scores.map(s => s.score));
  const leaders = scores.filter(s => s.score === best);
  // Quem bateu (winnerTeamId no motor) e quem venceu por pontos podem ser diferentes.
  const winnerTeamId = boss ? (state.boss?.result?.victory ? 0 : 1) : leaders.length === 1 ? leaders[0].team.id : null;
  return {
    ...(state.domRecap || state.tableMoments ? { career: careerSummary(state,boss) } : {}),
    version: 1, matchId: historyIdentity(gameId, state), gameId,
    startedAt: state.matchStartedAt, finishedAt: state.matchFinishedAt,
    durationSeconds: Math.max(0, Math.round((state.matchFinishedAt - state.matchStartedAt) / 1000)),
    mode: state.mode, variant: state.variant || '',
    ...(state.mode === '1x1_dominacao' ? { dominationOptions: recordedDominationOptions(state) } : {}),
    category: test ? 'test' : boss ? 'boss' : participants.some(p => p.bot) ? 'bots' : 'players',
    participants, participantIds, winnerTeamId, finisherTeamId: state.winnerTeamId ?? null,
    reason: boss ? state.boss?.result?.reason || 'boss_result' : state.winnerTeamId == null ? 'stock_exhausted' : 'finished',
    ...(reinforcements.length ? { cooperativeReinforcements: reinforcements } : {}),
    teams: scores.map(s => ({ id: s.team.id, name: s.team.name, score: s.score,
      meldPoints: s.meldPoints || 0, handPenalty: s.handPenalty || 0,
      deadPenalty: s.penaltyMorto || 0, finishBonus: s.bonusBatida || 0,
      canastras: { suja: (s.sujaBonus || 0) / 100, limpa: (s.limpaBonus || 0) / 200, real: (s.realBonus || 0) / 500, asas: (s.asasBonus || 0) / 1000 } })),
  };
}

// Aggregate only public milestones. A replay, hands and turn snapshots stay out of history.
function careerSummary(state,boss) {
  const stats = state.domRecap || state.tableMoments;
  const result = {};
  if (stats.careerGains) result.gains = stats.careerGains;
  if (!boss) {
    const leads = (stats.timeline || []).map(entry=>entry[1]).filter(Number.isFinite);
    result.peaks = [Math.max(0,...leads.map(n=>-n)),Math.max(0,...leads,stats.peak || 0)];
    if (stats.careerPeaks) result.peaks = result.peaks.map((n,i)=>Math.max(n,stats.careerPeaks[i]));
    if (state.domRecap) {
      result.perfect = stats.perfect || 0;
      result.sixCrowns = !!stats.sixCrowns;
    }
  }
  return result;
}

export function resultFor(summary, uid) {
  const player = summary.participants.find(p => p.uid === uid);
  if (!player) return 'unknown';
  if (summary.winnerTeamId === null) return 'draw';
  return player.teamId === summary.winnerTeamId ? 'win' : 'loss';
}

export function historyStats(matches, uid) {
  let played = 0, wins = 0, draws = 0, bestScore = null;
  for (const match of matches) {
    if (match.category === 'test') continue;
    const player = match.participants.find(p => p.uid === uid);
    if (!player) continue;
    played++;
    if (match.winnerTeamId === null) draws++;
    else if (match.winnerTeamId === player.teamId) wins++;
    const score = match.teams.find(team => team.id === player.teamId)?.score || 0;
    bestScore = bestScore === null ? score : Math.max(bestScore, score);
  }
  return { played, wins, draws, losses: played - wins - draws,
    winRate: played ? Math.round(wins * 100 / played) : 0, bestScore };
}

// O ID estável evita duplicação; regras permitem repetir apenas o mesmo resumo imutável.
export async function prepareHistoryWrites(transaction, { db, doc, gameRef, summary, uid }) {
  if (!summary || !summary.participantIds.includes(uid)) return () => {};
  const refs = summary.participantIds.map(id => doc(db, 'userProfiles', id, 'matches', summary.matchId));
  return () => {
    transaction.update(gameRef, { historySummary: summary, matchParticipantIds: summary.participantIds });
    refs.forEach(ref => transaction.set(ref, summary));
  };
}
