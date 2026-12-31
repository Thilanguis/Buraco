import { isValidBossSequence as isValidSequenceMeld } from '../boss/boss-engine.js';

const RANKS_SEQ = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const RANKS_SEQ_LOW = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const IDX_HIGH = Object.fromEntries(RANKS_SEQ.map((rank, index) => [rank, index]));
const IDX_LOW = Object.fromEntries(RANKS_SEQ_LOW.map((rank, index) => [rank, index]));

export function classifyMeldForUi(meld) {
  if (!meld) return { kind: 'simple', base: 'Jogo', tag: null };
  meld = meld.filter((c) => c != null); // Limpa a sujeira do Firebase
  if (meld.length < 7) return { kind: 'simple', base: 'Jogo', tag: null };

  const hasWild = meld.some((c) => c.joker || isWildcard(c, meld));
  const realCards = meld.filter((c) => !c.joker && !isWildcard(c, meld));
  if (!realCards.length) return { kind: 'simple', base: 'Jogo', tag: null };

  const sameSuit = realCards.every((c) => c.suit === realCards[0].suit);

  const ranks = realCards.map((c) => c.rank);
  const aceCount = ranks.filter((r) => r === 'A').length;
  const hasKing = ranks.includes('K');

  const isSeq = isValidSequenceMeld(meld);

  if (hasWild) return { kind: 'suja', base: 'Canastra', tag: { cls: 'suja', text: 'Suja' } };
  if (!isSeq) return { kind: 'simple', base: 'Jogo', tag: null };

  const need = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const isAsAs = aceCount >= 2 && hasKing && need.every((r) => ranks.includes(r));
  if (isAsAs) return { kind: 'asas', base: 'C. Ás-Ás', tag: { cls: 'asas', text: 'Ás-Ás' } };

  const needReal = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  const isReal = !hasWild && sameSuit && needReal.every((r) => ranks.includes(r)) && realCards.length === 13;
  if (isReal) return { kind: 'real', base: 'C. Real', tag: { cls: 'real', text: 'Real' } };

  return { kind: 'limpa', base: 'Canastra', tag: { cls: 'limpa', text: 'Limpa' } };
}

export function isWildcard(card, meld = null) {
  if (!card) return false; // Escudo Anti-Ghost
  if (card.joker) return true;
  if (card.forceNatural) return false;
  if (card.forceWild) return true;
  if (card.rank === '2' || card.rank === 2) return true;
  return false;
}

export function optimizeMeld(meld) {
  if (!Array.isArray(meld) || !meld.length) return;

  // limpa cartas inválidas sem quebrar a partida
  for (let i = meld.length - 1; i >= 0; i--) {
    if (!meld[i]) {
      console.warn('[optimizeMeld] carta inválida removida do meld:', i, meld);
      meld.splice(i, 1);
    }
  }

  if (!meld.length) return;

  // Keep the physical identity of the wildcard through reordering and reloads.
  const priorWild = meld.find(c => String(c.rank)==='2' && (c.wildTargetRank || c.forceWild));
  meld.forEach((c) => {
    if (!c) return;
    if (!c.joker && (c.rank === '2' || c.rank === 2)) {
      c.forceWild = false;
      c.forceNatural = false;
    }
  });

  const realCards = meld.filter((c) => c && !c.joker && c.rank !== '2' && c.rank !== 2);
  if (!realCards.length) return;

  const suit = realCards[0]?.suit;
  if (!suit) return;

  const twos = meld.filter((c) => c && !c.joker && (c.rank === '2' || c.rank === 2) && c.suit === suit);
  if (twos.length === 2 && isValidSequenceMeld(meld)) {
    // The sequence validator accepts one natural 2 plus one wildcard.
    // Mark the same roles here so the ordering pass can fill a missing 3.
    const wild = twos.includes(priorWild) ? priorWild : twos[1];
    wild.forceWild = true;
    twos.find(c => c !== wild).forceNatural = true;
    return;
  }
  if (twos.length === 1) {
    const two = twos[0];
    two.forceNatural = true;
    if (isValidSequenceMeld(meld)) return;
    two.forceNatural = false;
    two.forceWild = true;
  }
}

export function normalizeMeldOrder(meld) {
  if (!meld || !meld.length) return;
  if (meld.some((card) => card?.wildTargetRank) && isValidSequenceMeld(meld)) return;
  const nonWild = meld.filter((c) => !isWildcard(c, meld));
  const wild = meld.filter((c) => isWildcard(c, meld));
  if (!nonWild.length) {
    meld.splice(0, meld.length, ...wild);
    return;
  }

  const aces = nonWild.filter((c) => c.rank === 'A');
  const hasKing = nonWild.some((c) => c.rank === 'K');
  if (aces.length >= 2 && hasKing) {
    const closingAce = aces[1];
    const baseNonWild = nonWild.filter((c) => c !== closingAce);
    const seqOrderLow = {};
    RANKS_SEQ_LOW.forEach((r, i) => (seqOrderLow[r] = i));

    const sortedNonWild = baseNonWild.slice().sort((a, b) => seqOrderLow[a.rank] - seqOrderLow[b.rank]);
    const middle = [];
    const wildQueue = [...wild];

    for (let i = 0; i < sortedNonWild.length; i++) {
      middle.push(sortedNonWild[i]);
      if (i < sortedNonWild.length - 1) {
        let gap = seqOrderLow[sortedNonWild[i + 1].rank] - seqOrderLow[sortedNonWild[i].rank] - 1;
        while (gap > 0 && wildQueue.length) {
          middle.push(wildQueue.shift());
          gap--;
        }
      }
    }

    const suffix = [];
    while (wildQueue.length) suffix.push(wildQueue.shift());
    meld.splice(0, meld.length, ...middle, ...suffix, closingAce);
    return;
  }

  const availableWilds = wild.length;
  function neededWildsForOrder(order, aceMode) {
    const seqOrder = {};
    order.forEach((r, i) => (seqOrder[r] = i));
    const sorted = nonWild.slice().sort((a, b) => seqOrder[a.rank] - seqOrder[b.rank]);
    const aceIndex = sorted.findIndex((c) => c.rank === 'A');
    if (aceIndex !== -1) {
      if (aceMode === 'high' && aceIndex !== sorted.length - 1) return null;
      if (aceMode === 'low' && aceIndex !== 0) return null;
      if (aceMode === 'none') return null;
    }
    let needed = 0;
    for (let i = 1; i < sorted.length; i++) {
      const diff = seqOrder[sorted[i].rank] - seqOrder[sorted[i - 1].rank];
      if (diff <= 0) return null;
      if (diff > 1) needed += diff - 1;
    }
    return needed;
  }

  const needHigh = neededWildsForOrder(RANKS_SEQ, 'high');
  const needLow = neededWildsForOrder(RANKS_SEQ_LOW, 'low');
  const okHigh = needHigh !== null && needHigh <= availableWilds;
  const okLow = needLow !== null && needLow <= availableWilds;

  const isWildAtEnd = wild.length > 0 && meld.length > 0 && isWildcard(meld[meld.length - 1], meld);

  let order, aceMode;
  if (okHigh && okLow) {
    if (needHigh < needLow) {
      order = RANKS_SEQ;
      aceMode = 'high';
    } else if (needLow < needHigh) {
      order = RANKS_SEQ_LOW;
      aceMode = 'low';
    } else {
      // When the missing 3 arrives, keep the natural 2 at the start
      // and move the second copy to the free high end.
      const pairedTwos = nonWild.some(c=>String(c.rank)==='2') && wild.some(c=>String(c.rank)==='2');
      if (isWildAtEnd || pairedTwos) {
        order = RANKS_SEQ_LOW;
        aceMode = 'low';
      } else {
        order = RANKS_SEQ;
        aceMode = 'high';
      }
    }
  } else if (okHigh) {
    order = RANKS_SEQ;
    aceMode = 'high';
  } else if (okLow) {
    order = RANKS_SEQ_LOW;
    aceMode = 'low';
  } else return;

  const seqOrder = {};
  order.forEach((r, i) => (seqOrder[r] = i));
  const sortedNonWild = nonWild.slice().sort((a, b) => seqOrder[a.rank] - seqOrder[b.rank]);
  const middle = [];
  const wildQueue = [...wild];
  for (let i = 0; i < sortedNonWild.length; i++) {
    middle.push(sortedNonWild[i]);
    if (i < sortedNonWild.length - 1) {
      let gap = seqOrder[sortedNonWild[i + 1].rank] - seqOrder[sortedNonWild[i].rank] - 1;
      while (gap > 0 && wildQueue.length) {
        middle.push(wildQueue.shift());
        gap--;
      }
    }
  }
  const prefix = [];
  const suffix = [];
  if (aceMode === 'high') {
    while (wildQueue.length) prefix.push(wildQueue.shift());
  } else {
    while (wildQueue.length) suffix.push(wildQueue.shift());
  }

  meld.splice(0, meld.length, ...prefix, ...middle, ...suffix);
}

function missingRankBetween(a, b) {
  const ah = IDX_HIGH[a],
    bh = IDX_HIGH[b];
  if (ah != null && bh === ah + 2) return RANKS_SEQ[ah + 1];
  const al = IDX_LOW[a],
    bl = IDX_LOW[b];
  if (al != null && bl === al + 2) return RANKS_SEQ_LOW[al + 1];
  return null;
}

function pushWildToEdge(meld, wildIdx) {
  const wild = meld[wildIdx];
  let cand = meld.slice();
  cand.splice(wildIdx, 1);
  cand.push(wild);
  if (isValidSequenceMeld(cand)) return cand;

  cand = meld.slice();
  cand.splice(wildIdx, 1);
  cand.unshift(wild);
  if (isValidSequenceMeld(cand)) return cand;

  return null;
}

export function autoSwapWildWhenFillingGap(meld, onSwap) {
  if (!meld || meld.length < 4) return false;

  const wIdx = meld.findIndex((c, i) => (c?.joker || c?.rank === '2') && isWildcard(c, meld) && i > 0 && i < meld.length - 1);
  if (wIdx === -1) return false;

  const left = meld[wIdx - 1];
  const right = meld[wIdx + 1];
  if (!left || !right) return false;
  if (left.joker || right.joker) return false;
  if (left.suit !== right.suit) return false;

  const needed = missingRankBetween(left.rank, right.rank);
  if (!needed) return false;

  const naturalIdx = meld.findIndex((c, i) => i !== wIdx && !c.joker && c.rank === needed && c.suit === left.suit);
  if (naturalIdx === -1) return false;

  const wild = meld[wIdx];
  const natural = meld[naturalIdx];

  if (!wild.joker && wild.rank === '2') wild.forceWild = true;

  meld[wIdx] = natural;
  meld.splice(naturalIdx, 1);

  const insertAt = naturalIdx < wIdx ? wIdx - 1 : wIdx;
  meld.splice(insertAt, 0, wild);

  const pushed = pushWildToEdge(meld, meld.indexOf(wild));
  if (pushed) meld.splice(0, meld.length, ...pushed);

  onSwap?.();
  return true;
}

export function normalizePlayedMeld(meld, onSwap) {
  optimizeMeld(meld);
  normalizeMeldOrder(meld);
  autoSwapWildWhenFillingGap(meld, onSwap);
  optimizeMeld(meld);
  normalizeMeldOrder(meld);
}
