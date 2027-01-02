// Somente resumos já autorizados do próprio histórico. Identidade por UID, nunca nome.
export function comparisonMatches(matches, uid) {
  const seen = new Set();
  return matches.filter(m => {
    if (seen.has(m.matchId) || m.category !== 'players' || m.mode?.startsWith('boss_')
      || m.participants.some(p => p.bot || /bot/i.test(p.name))
      || !m.participants.some(p => p.uid === uid)) return false;
    seen.add(m.matchId);
    return true;
  }).sort((a,b) => b.finishedAt - a.finishedAt);
}

export function comparisonPlayers(matches, uid) {
  const people = new Map();
  for (const m of comparisonMatches(matches, uid)) for (const p of m.participants) {
    if (p.uid && p.uid !== uid && !people.has(p.uid)) people.set(p.uid, { uid:p.uid, name:p.name });
  }
  return [...people.values()].sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
}

export function comparePlayers(matches, uid, otherUid, relation = 'opponents', mode = 'all') {
  const selected = comparisonMatches(matches, uid).filter(m => {
    const me=m.participants.find(p=>p.uid===uid), other=m.participants.find(p=>p.uid===otherUid);
    return other && uid !== otherUid && (mode==='all'||m.mode===mode)
      && (relation==='partners' ? me.teamId===other.teamId : me.teamId!==other.teamId);
  });
  return comparisonStats(selected,uid,m=>m.participants.find(p=>p.uid===otherUid));
}

// Each scope supplies its own opponent lookup. Bots have no account ID,
// and a cooperative boss has no player seat or competitive point total.
export function comparisonStats(selected,uid,opponent) {
  const outcomes=selected.map(m=>m.winnerTeamId===null?'draw':m.winnerTeamId===m.participants.find(p=>p.uid===uid).teamId?'win':'loss');
  function scores(find) {
    const values=selected.map(m=>{
      const side=find?.(m)?.teamId;
      return m.teams.find(t=>t.id===side)?.score;
    }).filter(Number.isFinite);
    return { best:values.length?Math.max(...values):null, average:values.length?Math.round(values.reduce((a,b)=>a+b,0)/values.length):null };
  }
  let streak=0;
  for (const outcome of outcomes) { if(outcome!==outcomes[0])break; streak++; }
  return { matches:selected, played:selected.length, wins:outcomes.filter(x=>x==='win').length,
    losses:outcomes.filter(x=>x==='loss').length, draws:outcomes.filter(x=>x==='draw').length,
    mine:scores(m=>m.participants.find(p=>p.uid===uid)), theirs:scores(opponent), streak:{ outcome:outcomes[0]||null,count:streak } };
}

export function rivalryRecords(matches,uid) {
  const stats = {win:{run:0,margin:null},loss:{run:0,margin:null}};
  let last, run=0;
  for(const m of matches) {
    const team=m.participants.find(p=>p.uid===uid)?.teamId;
    if(m.winnerTeamId==null || team==null) { last=null; continue; }
    const outcome=m.winnerTeamId===team?'win':'loss';
    const side=stats[outcome];
    run=last===outcome?run+1:1;
    last=outcome;
    side.run=Math.max(side.run,run);
    if(m.category==='boss') continue;
    const winner=m.teams.find(t=>t.id===m.winnerTeamId)?.score;
    const loser=m.teams.find(t=>t.id!==m.winnerTeamId)?.score;
    if(Number.isFinite(winner) && Number.isFinite(loser) && winner>loser)
      side.margin=Math.max(side.margin||0,winner-loser);
  }
  return stats;
}
