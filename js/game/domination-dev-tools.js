import { FRIEND_NAMES, activeDominationFriends, dominationFriends, grantDominationFriendExtraTurn, grantDominationFriendSharedBonus, drawDominadorSharedBonus, dominationFeatureEnabled, queueDominationFriendTurn, executeDominationFriendTurn, recordDominationLead } from './domination-friend.js';

import { encodeCard } from './domination-moments.js';

// Local end-of-turn snapshot. Never touch the room, its timers or its history.
export function previewFriendRewards(count, rules, score, owner = 'Dominador') {
  if (!['full', 1, 2, 3, 4].includes(count)) throw new RangeError('Escolha de 1 a 4 cartas.');
  const cards = (ranks, suit) => ranks.map(rank => ({ id: 'preview_' + rank + suit, rank, suit, joker: false }));
  const demo = {
    mode: '1x1_dominacao', variant: 'fechado', turnNumber: 1, currentPlayer: 1,
    dominationOptions: { friendCapacity: 2, plus: true },
    players: [
      { id: 0, teamId: 0, name: 'Escravo', hand: cards(['3','6','9','Q'].slice(0, count), '♥') },
      { id: 1, teamId: 1, name: owner, hand: cards(['K'], '♠') },
    ],
    teams: [{ id: 0, melds: [] }, { id: 1, melds: [] }],
    stock: [], discard: [], deadPiles: [[], []], deadChunksTaken: [1, 1],
    dominationFriends: [], dominationFriendShared: { stock: [], discard: [], rewardedMeldTiers: {}, bonusIds: [] },
    domRecap: { steals: 0, perfect: 0, combos: 0, peak: 0, recovery: 0 },
  };
  const names = FRIEND_NAMES.filter(name => name !== owner);
  setDebugFriends(demo, 2, { id: 'preview', name: names[0], companionName: names[1], stock: [], hand: [] }, rules);
  const [author, partner] = demo.dominationFriends;
  if (count === 'full') {
    // Illustrative final board, isolated from the live room and the scarcity scenarios.
    const ranks = ['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
    const examples = [
      [8, owner, '♥', ['3','4','5','6','7','8','9'], 6],
      [12, author.name, '♠', ['8','9','10','J','Q','K','A'], null],
      [14, author.name, '♣', ranks, 12],
      [19, partner.name, '♦', [...ranks,'A'], 13],
      [23, owner, '♠', ['3','4','5','Joker','7','8','9'], 2],
    ];
    const stats = demo.domRecap;
    stats.thefts = [];
    for (const [turn, actor, suit, values, stolenIndex] of examples) {
      const meld = cards(values, suit);
      meld.forEach((c, i) => {
        c.id += '_' + turn + '_' + i;
        c.joker = c.rank === 'Joker';
        const contributor = turn === 14 && i >= 2 && i <= 8 ? owner :
          turn === 14 ? (i === 1 ? partner.name : actor) : i === 0 ? (actor === owner ? author.name : owner) : actor;
        if (contributor !== owner) c.domAlly = contributor;
      });
      const guest = demo.dominationFriends.find(f => f.name === actor);
      if (stolenIndex !== null) {
        const stolen = meld[stolenIndex];
        stolen.domStolen = true;
        stolen.domStealSource = guest ? 'friend' : 'vision';
        stats.thefts.push({ card: stolen.rank + suit, ...(guest
          ? { source: 'friend', recipient: actor, trigger: author.name, kind: 'limpa', turn: 12, meldIndex:1, anchor:stats.closed[1].anchor }
          : { source: 'vision', turn: 6 }) });
      }
      const index = demo.teams[1].melds.length;
      let oldKind = 'simple';
      function play(at, player, cards, added) {
        demo.turnNumber = at;
        const prepared = rules.prepare(cards);
        demo.teams[1].melds[index] = prepared;
        const kind = rules.classify(prepared);
        grantDominationFriendExtraTurn(demo, player ? 'friend' : 1, oldKind, kind, index, player?.id, added);
        oldKind = kind;
      }
      if (turn === 14) play(13,null,meld.slice(2,9),meld.slice(2,9));
      if (turn === 19) {
        play(turn,guest,meld.slice(2,9),meld.slice(2,9));
        play(turn,guest,meld.slice(0,13),[...meld.slice(0,2),...meld.slice(9,13)]);
      }
      play(turn,guest,meld,[meld.at(-1)]);
    }
    stats.thefts.push({ source: 'bonus', trigger: partner.name, kind: 'asas', turn: 19, card: 'K♠', meldIndex:3, anchor:stats.closed[3].anchor });
    stats.thefts.sort((a,b) => a.turn - b.turn);
    stats.steals = stats.thefts.length;
    stats.timeline = [[1,0,'',0,0],[3,-165,'',165,0],[6,-165,'Roubo',165,0],[8,80,'',165,245],
      [10,45,'',200,245],[10,45,'Entrada · '+author.name+' e '+partner.name,200,245,'arrival'],
      [12,315,author.name+' +270 pts · Roubo',200,515,'assist'],[13,560,'',200,760],[14,930,author.name+' +370 pts',200,1130,'assist'],
      [16,810,'Lixo bloqueado',320,1130],[19,1935,partner.name+' +1125 pts · Ás-a-Ás · Roubo',320,2255,'assist'],
      [21,1560,'',695,2255],[23,1700,'',695,2395]];
    for (const [,lead] of stats.timeline) recordDominationLead(demo, team => ({ total:team.id ? lead : 0 }));
    const diamonds = [...ranks,'A'].map(rank=>rank+'♦');
    diamonds[13] += '!c';
    stats.bestTurn = { actor:partner.name, turn:19, gain:1125, piles:{stock:18,discard:6,top:'7♣',dead:[1,1]}, scores:[320,1130], side:1, cardPoints:125,
      board:[[['3♣','4♣','5♣','6♣','7♣','8♣','9♣'],['8♥','9♥','10♥','J♥'],['5♠','6♠','7♠','8♠','9♠']],
        demo.teams[1].melds.slice(0,3).map(m=>m.map(encodeCard))],
      categories:[['limpa','simple','simple'],['limpa','limpa','real']],
      moves:[
        {gain:245,cardPoints:45,rows:[{index:3,kind:'limpa',faces:diamonds.slice(2,9),added:[0,1,2,3,4,5,6]}]},
        {gain:365,cardPoints:65,rows:[{index:3,kind:'real',faces:diamonds.slice(0,13),added:[0,1,9,10,11,12]}]},
        {gain:515,cardPoints:15,rows:[{index:3,kind:'asas',faces:diamonds,added:[13]}]}
      ] };
    for (const f of demo.dominationFriends) f.turnsRemaining = 0;
    return demo;
  }
  author.hand = cards(['3','4','5','6','7','8','9'], '♣');
  partner.hand = cards(['4'], '♦');
  queueDominationFriendTurn(demo, 1);
  const turn = executeDominationFriendTurn(demo, author.pendingTurnId, rules);
  if (!turn?.plays.some(play => play.newKind === 'limpa')) throw new Error('A prévia não formou a Limpa.');
  recordDominationLead(demo, score);
  return demo;
}

// Called only by the explicit Dev UI. Never changes the selected game capacity.
export function setDebugFriends(state, count, invitation, rules) {
  if (![1, 2].includes(count)) return false;
  const friends = dominationFriends(state);
  const shared = state.dominationFriendShared;
  if (!friends.length && !shared.stock.length && !shared.discard.length) {
    shared.stock = structuredClone([...invitation.stock, ...invitation.hand]);
  }
  const wanted = ['left', 'right'].slice(0, count);
  for (const friend of friends) {
    if (friend.active && !wanted.includes(friend.seat)) {
      shared.stock.push(...friend.hand);
      friend.hand = [];
      friend.active = false;
      friend.pendingTurnId = null;
    }
  }
  for (const [index, seat] of wanted.entries()) {
    if (friends.some(f => f.active && f.seat === seat)) continue;
    const friend = {
      id: `${invitation.id}:${seat}`, callId: invitation.id, seat,
      name: index ? invitation.companionName : invitation.name,
      active: true, hand: shared.stock.splice(-11), initialTurns: 5, turnsRemaining: 5,
      extraTurns: 0, farewell: false, pendingTurnId: null, lastExecutedTurnId: null,
      presentationUntil: 0, events: [],
    };
    if (friends.some(f => f.active && f.name === friend.name)) friend.name = FRIEND_NAMES.find(name => !friends.some(f => f.active && f.name === name));
    const existing = friends.findIndex(f => f.seat === seat);
    if (existing >= 0) friends[existing] = friend;
    else friends.push(friend);
  }
  state.dominationOptions = { ...state.dominationOptions, friend: true };
  state.friendUsed = true;
  const weights = { simple: 0, suja: 1, limpa: 2, real: 3, asas: 4 };
  const team = state.teams.find(t => t.id === state.players[1].teamId);
  team.melds.forEach((meld, i) => {
    const key = `${team.id}:${i}`;
    shared.rewardedMeldTiers[key] = Math.max(shared.rewardedMeldTiers[key] || 0, weights[rules.classify(rules.prepare(meld))] || 0);
  });
  return true;
}

export function debugFriendMeld(state, friendId, meld, rules, scenario = 'solo') {
  const active = activeDominationFriends(state);
  if (scenario.startsWith('team') && !active.length) return null;
  const friend = active.find(f => f.id === friendId);
  if (friendId && !friend) return null;
  const team = state.teams.find(t => t.id === state.players[1].teamId);
  // Credit only the synthetic cards. The selected actor plays the final card.
  const cards = structuredClone(meld);
  const contributors = [friend];
  if (scenario === 'team' || scenario === 'team-stolen') {
    contributors.unshift(...active.filter(f => f !== friend));
    if (friend) contributors.unshift(null); // Dominador
  }
  cards.forEach((card, i) => {
    const actor = contributors[Math.floor(i * contributors.length / cards.length)];
    if (actor) card.domAlly = actor.name;
  });
  if (scenario.endsWith('-stolen') && cards.length) {
    cards[0].domStolen = true;
    cards[0].domStealSource = cards[0].domAlly ? 'friend' : 'vision';
  }
  const meldIndex = team.melds.push(cards) - 1;
  const kind = rules.classify(meld);
  grantDominationFriendExtraTurn(state, friendId ? 'friend' : 1, 'simple', kind, meldIndex, friendId);
  const steps = [];
  let friendBonus = null;
  if (dominationFeatureEnabled(state, 'plus') && ['limpa', 'real', 'asas'].includes(kind)) {
    if (!friend) drawDominadorSharedBonus(state, 1, kind, steps, rules, undefined, meldIndex);
    friendBonus = grantDominationFriendSharedBonus(state, 1, kind, 1, meldIndex, rules, friend);
    if (friend) drawDominadorSharedBonus(state, 1, kind, steps, rules, friend.name, meldIndex);
    // The live reward handler must see the bonus already granted by DevTools.
    // Persist the same-turn guard with the match so reload cannot draw twice.
    (state.dominationTurnTracking ||= {})[`${team.id}:${meldIndex}`] = {
      turnNumber: state.turnNumber || 0,
      highestWeight: 1,
    };
  }
  return { type: 'dominatorBonus', playerId: 1, friendBonus,
    drawnCards: steps.flatMap(step => step.cards), autoRecycledIndex: steps.find(step => step.recycledIndex != null)?.recycledIndex ?? null };
}
