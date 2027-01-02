import { dominationFriends, activeDominationFriends, getDominationFriend, remainingFriendCalls, canCallDominationFriend, isDominationFriendTurn, isDominationFriendEndgame, FRIEND_NAMES, FRIEND_PRESENTATION_TIMING } from './domination-friend.js';
import { OPPONENT_SEAT_IDS, renderOpponentBacks } from './opponent-seats.js';
import { cardFrontHTML, suitClass, deckFaceClass, stealSeal } from './card-face.js';
import { categoryGrid } from './table-recap.js';
import { appendMoments } from './domination-moments.js';

// The wheel only presents the already persisted result; it never rolls again.
export function friendWheelSegments(values, weights = values.map(() => 1)) {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let angle = 0;
  return values.map((value, index) => {
    const start = angle;
    angle += (weights[index] / total) * 360;
    return { value, start, end: angle, center: (start + angle) / 2 };
  });
}

export function createFriendNoticeTracker() {
  let gameKey = null;
  let seen = new Set();
  return {
    reset() {
      gameKey = null;
      seen.clear();
    },
    collect(state, deferArrival = false) {
      if (state?.mode !== '1x1_dominacao') return [];
      const key = state.friendGameId || 'legacy-domination';
      const events = dominationFriends(state).flatMap((friend) => friend.events || []);
      const highlight = state.dominationHighlight;
      if (highlight && highlight.revision <= state.friendRevision) events.push(highlight);
      if (key !== gameKey) {
        gameKey = key;
        seen = new Set(events.map((event) => event.id));
        return []; // Reload: prime saved events, do not replay old announcements.
      }
      const fresh = events.filter((event) => {
        if (event.highlight?.revision > state.friendRevision) return false;
        if (seen.has(event.id) || (deferArrival && event.type === 'arrival')) return false;
        seen.add(event.id);
        return state.lastAction?.type !== 'undoMove' && (event.type !== 'highlight' || event.revision === state.friendRevision);
      });
      const groups = new Map();
      const notices = [];
      for (const event of fresh) {
        if (event.type !== 'extraTurn') {
          notices.push(event);
          continue;
        }
        const key = event.groupId || `${event.id.split(':extra:')[1]}:${event.actorName}`;
        const existing = groups.get(key);
        if (existing) {
          existing.recipients ||= [{ ...existing }];
          existing.recipients.push(event);
        } else {
          const notice = { ...event };
          groups.set(key, notice);
          notices.push(notice);
        }
      }
      return notices;
    },
  };
}

function cardBack(card) {
  const back = document.createElement('div');
  back.className = `opponent-card-back back-${card.back === 'blue' ? 'blue' : 'red'}`;
  back.dataset.cardId = card.id;
  return back;
}

function seatChild(parent, className, tag = 'div') {
  let child = parent.querySelector(`.${className}`);
  if (!child) {
    child = document.createElement(tag);
    child.className = className;
    parent.append(child);
  }
  return child;
}

let spotlightBinding = null;
const seatClearanceBindings = new Map();

// Let only meld rows intersecting the actual guest flow around her. This is
// not a board gutter: there is no exclusion before arrival or after departure,
// and rows above/below the seat retain the entire available width.
function syncFriendSeatClearance(panel, side = 'left') {
  let seatClearanceBinding = seatClearanceBindings.get(side);
  const clearanceClass = `friend-clearance-${side}`;
  const titleProperty = `--friend-title-clearance-${side}`;
  if (!panel) {
    seatClearanceBinding?.dispose();
    seatClearanceBindings.delete(side);
    return;
  }
  if (!panel.getBoundingClientRect) return;
  if (seatClearanceBinding?.panel !== panel) {
    seatClearanceBinding?.dispose();
    const board = document.querySelector('#gameSection > .board');
    const containers = [...board.querySelectorAll('.meld-container')];
    const titles = [...board.querySelectorAll('.meld-title')];
    let frame = null;
    let disposed = false;
    const update = () => {
      frame = null;
      if (disposed) return;
      const seat = panel.getBoundingClientRect();
      for (const container of containers) {
        const rect = container.getBoundingClientRect();
        const css = getComputedStyle(container);
        const contentHeight = rect.height - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom);
        const width = Math.max(0, Math.ceil(Math.min(rect.width, side === 'left' ? seat.right + 6 - rect.left : rect.right - seat.left + 6)));
        const top = Math.max(0, Math.floor(seat.top - rect.top - 6));
        const bottom = Math.min(contentHeight, Math.ceil(seat.bottom - rect.top + 6));
        let exclusion = container.querySelector(`.${clearanceClass}`);
        if (!width || bottom <= top) {
          exclusion?.remove();
          continue;
        }
        if (!exclusion) {
          exclusion = document.createElement('span');
          exclusion.className = `friend-seat-clearance ${clearanceClass}`;
          exclusion.setAttribute('aria-hidden', 'true');
          container.prepend(exclusion);
        }
        const key = `${width}:${top}:${bottom}`;
        if (exclusion.dataset.geometry !== key) {
          exclusion.dataset.geometry = key;
          exclusion.style.width = `${width}px`;
          exclusion.style.height = `${bottom}px`;
          exclusion.style.shapeOutside = `inset(${top}px 0 0 0)`;
        }
      }
      for (const title of titles) {
        const rect = title.getBoundingClientRect();
        const overlap = rect.bottom > seat.top && rect.top < seat.bottom ? Math.max(0, Math.ceil(side === 'left' ? seat.right + 6 - rect.left : rect.right - seat.left + 6)) : 0;
        const value = `${overlap}px`;
        if (title.style.getPropertyValue(titleProperty) !== value) {
          title.style.setProperty(titleProperty, value);
        }
      }
    };
    const schedule = () => {
      if (!disposed && frame === null) frame = window.requestAnimationFrame(update);
    };
    const observer = globalThis.ResizeObserver ? new ResizeObserver(schedule) : null;
    for (const element of [board, panel, ...containers]) observer?.observe(element);
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, true);
    seatClearanceBinding = {
      panel,
      update: schedule,
      dispose() {
        disposed = true;
        observer?.disconnect();
        if (frame !== null) window.cancelAnimationFrame(frame);
        window.removeEventListener('resize', schedule);
        window.removeEventListener('scroll', schedule, true);
        for (const container of containers) container.querySelector(`.${clearanceClass}`)?.remove();
        for (const title of titles) title.style.removeProperty(titleProperty);
      },
    };
    seatClearanceBindings.set(side, seatClearanceBinding);
  }
  seatClearanceBinding.update();
}

function spotlightPath(origin, x, end, spread) {
  return `M ${origin - 9} -30 L ${origin + 9} -30 L ${x + spread} ${end} L ${x - spread} ${end} Z`;
}

export function friendSpotlightGeometry(rect, width) {
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height * 0.65;
  const origin = Math.max(24, Math.min(width - 24, x - width * 0.22));
  const spread = Math.min(185, Math.max(74, rect.width * 1.85));
  const radius = Math.min(118, Math.max(54, rect.height * .95));
  const end = y + radius * .78;
  return { x, y, origin, spread, radius, end, path: spotlightPath(origin, x, end, spread) };
}

function syncFriendSpotlight(stock, playing) {
  if (!stock || !playing) {
    spotlightBinding?.dispose();
    spotlightBinding = null;
    return;
  }
  if (!stock.getBoundingClientRect) return;
  if (spotlightBinding?.stock !== stock) {
    spotlightBinding?.dispose();
    const overlay = document.createElement('div');
    overlay.id = 'dominationFriendSpotlight';
    overlay.dataset.source = stock.id;
    overlay.setAttribute('aria-hidden', 'true');
    overlay.innerHTML = `<svg width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="friendBeamFade" gradientUnits="userSpaceOnUse" x1="-1" x2="1" y1="0" y2="0">
          <stop stop-color="#fff3d0" stop-opacity="0"/>
          <stop offset=".5" stop-color="#fff3d0" stop-opacity=".13"/>
          <stop offset="1" stop-color="#fff3d0" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="friendBeamDepth" x2="0" y2="1">
          <stop stop-color="white" stop-opacity=".06"/>
          <stop offset=".63" stop-color="white"/>
          <stop offset="1" stop-color="white" stop-opacity="0"/>
        </linearGradient>
        <mask id="friendBeamEdges" maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill="url(#friendBeamDepth)"/></mask>
        <radialGradient id="friendBeamPool"><stop stop-color="#fff1c2" stop-opacity=".22"/><stop offset=".55" stop-color="#ffda97" stop-opacity=".09"/><stop offset="1" stop-color="#ffda97" stop-opacity="0"/></radialGradient>
      </defs>
      <path class="friend-spotlight-beam" fill="url(#friendBeamFade)" mask="url(#friendBeamEdges)"/>
      <ellipse fill="url(#friendBeamPool)"/>
    </svg>`;
    document.getElementById('gameSection').append(overlay);
    const beam = overlay.querySelector('path');
    const pool = overlay.querySelector('ellipse');
    let frame = null;
    let lastGeometry = '';
    const update = () => {
      frame = null;
      // Connectivity is only a safety check, never the signal for whose turn it is.
      if (!stock.isConnected) {
        syncFriendSpotlight(null, false);
        return;
      }
      const anchor = stock.querySelector('.friend-stock-stack, .pile-card');
      if (!anchor) return;
      const rect = anchor.getBoundingClientRect();
      const key = [rect.left, rect.top, rect.width, rect.height, window.innerWidth].join(':');
      if (key === lastGeometry) return;
      lastGeometry = key;
      const screen = friendSpotlightGeometry(rect, window.innerWidth);
      const left = Math.max(0, Math.min(screen.origin - 30, screen.x - screen.spread * 1.4));
      const right = Math.min(window.innerWidth, Math.max(screen.origin + 30, screen.x + screen.spread * 1.4));
      // Bound the layer to the beam instead of rasterizing a blurred fullscreen SVG.
      overlay.style.left = `${left}px`;
      overlay.style.width = `${right - left}px`;
      overlay.style.height = `${Math.max(1, screen.y + screen.radius + 2)}px`;
      const geometry = { ...screen, x: screen.x - left, origin: screen.origin - left };
      // Align the gradient with the cone, then fade into the full oval below the card.
      const slope = (geometry.x - geometry.origin) / Math.max(1, geometry.end + 30);
      overlay.querySelector('#friendBeamFade').setAttribute('gradientTransform',
        `matrix(${geometry.spread * .8} 0 ${slope} 1 ${geometry.origin + 30 * slope} 0)`);
      beam.setAttribute('d', spotlightPath(geometry.origin, geometry.x, geometry.end, geometry.spread));
      beam.style.transformOrigin = `${geometry.origin}px 0px`;
      pool.setAttribute('cx', geometry.x);
      pool.setAttribute('cy', geometry.y);
      pool.setAttribute('rx', geometry.spread);
      pool.setAttribute('ry', geometry.radius);
      overlay.classList.add('is-playing');
    };
    const schedule = () => {
      if (frame === null) frame = window.requestAnimationFrame(update);
    };
    const observer = globalThis.ResizeObserver ? new ResizeObserver(schedule) : null;
    observer?.observe(stock);
    const board = document.querySelector('#gameSection > .board');
    if (board) observer?.observe(board);
    const melds = board?.querySelector?.('.board-melds');
    if (melds) observer?.observe(melds);
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, true);
    spotlightBinding = {
      stock,
      update: schedule,
      dispose() {
        observer?.disconnect();
        if (frame !== null) window.cancelAnimationFrame(frame);
        window.removeEventListener('resize', schedule);
        window.removeEventListener('scroll', schedule, true);
        overlay.remove();
      },
    };
  }
  spotlightBinding.update();
}

function renderFriendSeat(state, friend, panel, shared) {
  if (!panel) return;
  const playing = friend.id === getDominationFriend(state)?.id && !!friend.pendingTurnId;
  if (!panel.classList.contains('domination-friend-seat')) {
    panel.replaceChildren();
    delete panel.dataset.viewKey;
    delete panel.dataset.playerId;
    panel.classList.remove('reveal-mode', 'boss-player-targeted');
  }
  panel.classList.add('opponent-hand', 'domination-friend-seat');
  panel.classList.toggle('active-turn-glow', playing);
  if (playing) {
    for (const id of ['opponentTop', 'opponentLeft', 'opponentRight']) {
      if (id !== panel.id) document.getElementById(id)?.classList.remove('active-turn-glow');
    }
  }
  const endgame = isDominationFriendEndgame(state);
  const key = `${friend.id}:${friend.hand.map((card) => `${card.id}/${card.back}`).join(',')}:${shared.stock.length}:${friend.turnsRemaining}:${friend.extraTurns}:${friend.pendingTurnId}:${friend.farewell}:${endgame}`;
  const viewKey = `${key}:${shared.discard?.length || 0}:${playing}`;
  syncFriendSeatClearance(panel, friend.seat);
  if (panel.dataset.viewKey === viewKey) return;
  panel.dataset.viewKey = viewKey;
  panel.dataset.friendId = friend.id;
  // Keep the seat, fan and stock connected across actions: rebuilding them
  // restarts animated decks and can flash on mobile compositors.
  const heading = seatChild(panel, 'opponent-label', 'strong');
  heading.textContent = `👠 ${friend.name} (${friend.hand.length})`;
  const detail = seatChild(panel, 'friend-seat-status', 'span');
  detail.textContent = `${playing ? 'JOGANDO · ' : ''}${friend.turnsRemaining} ${friend.turnsRemaining === 1 ? 'turno restante' : 'turnos restantes'}`;
  if (friend.extraTurns) detail.textContent += ` · +${friend.extraTurns} ganhos`;
  const hand = seatChild(panel, 'opponent-cards');
  hand.setAttribute('aria-label', `Mão de ${friend.name}: ${friend.hand.length} cartas`);
  // Like normal side seats, cap the visible fan, not the real hand or counter.
  renderOpponentBacks(hand, friend.hand);
  if (friend.farewell || endgame) {
    const farewell = seatChild(panel, 'friend-farewell', 'b');
    farewell.textContent = endgame ? 'RETA FINAL DO MONTE' : '💋 DESPEDIDA';
  } else panel.querySelector('.friend-farewell')?.remove();
}

export function renderDominationFriend(state, playerId) {
  const enabled = state?.mode === '1x1_dominacao' && !state.finished && state.dominationOptions?.friend !== false;
  const friends = enabled ? activeDominationFriends(state) : [];
  const board = document.querySelector('#gameSection > .board');
  const button = document.getElementById('callFriendBtn');
  if (button) {
    const remaining = remainingFriendCalls(state);
    button.hidden = !(enabled && playerId === 1);
    button.disabled = !canCallDominationFriend(state, playerId);
    button.textContent = !remaining ? (dominationFriends(state).length > 1 ? '✓ CHAMADAS' : '✓ CHAMADA') : remaining === 2 ? 'CHAMAR AMIGAS' : 'CHAMAR AMIGA';
  }
  const shared = state?.dominationFriendShared;
  const playing = friends.some((friend) => !!friend.pendingTurnId);
  board?.classList.toggle('friend-present', friends.length > 0);
  board?.classList.toggle('friend-playing', playing);
  for (const side of ['left', 'right']) {
    const panel = document.getElementById(OPPONENT_SEAT_IDS[side]);
    const friend = friends.find((entry) => entry.seat === side);
    if (friend) renderFriendSeat(state, friend, panel, shared);
    else {
      syncFriendSeatClearance(null, side);
      if (panel?.classList.contains('domination-friend-seat')) {
        panel.replaceChildren();
        panel.classList.remove('domination-friend-seat', 'active-turn-glow');
        delete panel.dataset.viewKey;
        delete panel.dataset.friendId;
      }
    }
  }
  let stock = document.getElementById('dominationFriendStock');
  if (!friends.length) {
    stock?.remove();
    document.getElementById('dominationFriendDiscard')?.remove();
    syncFriendSpotlight(null, false);
    return;
  }
  const middle = document.querySelector('#gameSection .board-middle');
  const trash = seatChild(middle, 'friend-discard');
  trash.id = 'dominationFriendDiscard';
  const face = seatChild(trash, 'friend-discard-face');
  const topDiscard = shared.discard?.at(-1);
  const faceKey = `${topDiscard?.id}:${topDiscard?.rank}:${topDiscard?.suit}:${topDiscard?.joker}:${topDiscard?.back}`;
  if (face.dataset.viewKey !== faceKey) {
    face.dataset.viewKey = faceKey;
    face.innerHTML = cardFrontHTML(topDiscard);
    face.className = topDiscard ? `friend-discard-face discard-face has-card ${suitClass(topDiscard)} ${deckFaceClass(topDiscard)}` : 'friend-discard-face';
    face.style.color = topDiscard && !topDiscard.joker && ['♥', '♦'].includes(topDiscard.suit) ? '#b91c1c' : '#000';
  }
  const trashLabel = seatChild(trash, 'friend-discard-label', 'small');
  trashLabel.classList.add('pile-info');
  trashLabel.textContent = `LIXO AMIGAS (${shared.discard?.length || 0})`;
  if (!stock) {
    stock = document.createElement('div');
    stock.id = 'dominationFriendStock';
    stock.className = 'friend-stock';
    stock.setAttribute('aria-live', 'polite');
    // The guest's two piles form a real row above the normal piles. It exists
    // only during her stay, so dense melds cannot paint underneath that row.
    middle.append(stock);
  }
  stock.classList.toggle('is-playing', playing);
  const stack = seatChild(stock, 'friend-stock-stack');
  stack.setAttribute('aria-hidden', 'true');
  // Same density and offsets as the main stock. Keep the top card first in
  // the DOM so existing deal/draw animations measure the visible top layer.
  const layers = Math.min(16, Math.ceil(shared.stock.length / 3));
  const topCard = shared.stock[shared.stock.length - 1];
  const stockKey = `${shared.stock.length}:${topCard?.id}:${topCard?.back}`;
  if (stack.dataset.viewKey !== stockKey) {
    stack.dataset.viewKey = stockKey;
    while (stack.children.length > layers) stack.lastChild.remove();
    for (let i = layers - 1; i >= 0; i--) {
      const top = i === layers - 1;
      const back = (layers - 1 - i) % 2 === 0 ? topCard.back : topCard.back === 'blue' ? 'red' : 'blue';
      let layer = stack.children[layers - 1 - i];
      if (!layer) {
        layer = cardBack({ ...topCard, back });
        stack.append(layer);
      }
      layer.classList.toggle('back-blue', back === 'blue');
      layer.classList.toggle('back-red', back !== 'blue');
      layer.dataset.cardId = topCard.id;
      layer.classList.add('visual-layer');
      layer.classList.toggle('sub-layer', !top);
      layer.style.bottom = `${i * 1.2}px`;
      layer.style.right = `${i * 0.3}px`;
      layer.style.zIndex = i;
      layer.style.filter = top ? '' : `brightness(${0.4 + (i / layers) * 0.5})`;
    }
  }
  const stockLabel = seatChild(stock, 'pile-info', 'small');
  stockLabel.textContent = `MONTE AMIGAS (${shared.stock.length})`;
  syncFriendSpotlight(playing ? stock : document.getElementById('drawStockBtn'), true);
}

function createWheel(segments) {
  const wheel = document.createElement('div');
  wheel.className = 'friend-wheel';
  wheel.setAttribute('aria-hidden', 'true');
  const rotor = document.createElement('div');
  rotor.className = 'friend-wheel-rotor';
  const colors = ['#873552', '#47253f', '#622441'];
  rotor.style.background = `conic-gradient(${segments.map((segment, index) => `${colors[index % colors.length]} ${segment.start}deg ${segment.end}deg`).join(',')})`;
  for (const segment of segments) {
    const label = document.createElement('span');
    label.className = 'friend-wheel-label';
    const radians = (segment.center * Math.PI) / 180;
    label.style.left = `${50 + Math.sin(radians) * 31}%`;
    label.style.top = `${50 - Math.cos(radians) * 31}%`;
    label.style.transform = `translate(-50%, -50%) rotate(${segment.center}deg)`;
    label.textContent = segment.value.replace(' e ', '\n& ');
    rotor.append(label);
  }
  const hub = document.createElement('span');
  hub.className = 'friend-wheel-hub';
  hub.className += ' friend-call-icon';
  wheel.append(rotor, hub);
  return { wheel, rotor, hub };
}

export async function dealDominationFriendCards(friend, isActive, { fly, impact, rect }) {
  const panel = document.getElementById(OPPONENT_SEAT_IDS[friend.seat || 'left']);
  if (!panel || !isActive()) return;
  panel.classList.add('friend-entering');
  const backs = [...panel.querySelectorAll('.opponent-cards .opponent-card-back')];
  const source = document.querySelector('#dominationFriendStock .opponent-card-back');
  if (!source) {
    panel.classList.remove('friend-entering');
    return;
  }
  const origin = rect(source);
  backs.forEach((back) => {
    back.style.visibility = 'hidden';
  });
  try {
    await Promise.all(
      backs.map(async (back, index) => {
        await new Promise((resolve) => setTimeout(resolve, index * 35));
        if (!isActive()) return;
        const target = rect(back);
        try {
          await fly(friend.hand[index], origin, target, 'back');
          if (isActive()) impact(target);
        } finally {
          back.style.visibility = '';
        }
      }),
    );
  } finally {
    backs.forEach((back) => {
      back.style.visibility = '';
    });
    panel.classList.remove('friend-entering');
  }
}

// Replay committed actions on a visual copy only. Each flight uses the normal
// player animator; each frame uses the normal renderer (scores, canastras, SFX).
export async function playDominationFriendTimeline(view, result, { animate, render, isActive, pace }) {
  const friend = getDominationFriend(view, result.friendId);
  const shared = view.dominationFriendShared;
  if (!friend) return;
  const steps = result.steps || [];
  for (let index = 0; index < steps.length; index++) {
    const step = { ...steps[index], friendId: steps[index].friendId || result.friendId || friend.id };
    if (!isActive()) return;
    const isBonusDraw = (entry) => entry?.type === 'dominatorBonus' || entry?.type === 'friendSteal' || (entry?.type === 'drawStock' && entry.reason === 'canastra');
    if (pace && !isBonusDraw(step)) {
      const stage = index === 0 ? 'think' : step.type === 'discard' ? 'discard' : steps[index - 1].type.startsWith('draw') ? 'organize' : 'play';
      await pace(stage);
      if (!isActive()) return;
    }
    if (isBonusDraw(step) && isBonusDraw(steps[index + 1])) {
      const ownerSteps = [];
      while (isBonusDraw(steps[index + 1])) ownerSteps.push(steps[++index]);
      // All recipients buy together, independently of the sound queue.
      await Promise.all([step, ...ownerSteps].map((entry) => playDominationFriendTimeline(view, { friendId: entry.friendId || friend.id, steps: [entry] }, { animate, render, isActive })));
      continue;
    }
    if (step.type === 'dominatorBonus') {
      await animate({ ...step, drawnCards: step.cards, autoRecycledIndex: step.recycledIndex });
      if (!isActive()) return;
      if (step.recycledStock) {
        view.deadPiles[step.recycledIndex] = [];
        view.stock = step.recycledStock.map((card) => ({ ...card }));
      }
      for (const card of step.cards) {
        if (card._isEndgameSteal) view.players[0].hand = view.players[0].hand.filter((entry) => entry.id !== card.id);
        else view.stock = view.stock.filter((entry) => entry.id !== card.id);
        view.players[1].hand.push({ ...card });
      }
      render();
      continue;
    }
    if (step.type === 'drawDiscard') {
      // Carry the entire private pile in one flight, like a normal pickup.
      // Commit the visual hand and counters only after the batch lands.
      if (!step.cards.length) continue;
      await animate({ ...step, card: step.cards.at(-1) });
      if (!isActive()) return;
      const pickedIds = new Set(step.cards.map((card) => card.id));
      shared.discard = (shared.discard || []).filter((card) => !pickedIds.has(card.id));
      getDominationFriend(view, step.friendId).hand.push(...step.cards.map((card) => ({ ...card })));
      render();
      continue;
    }
    if (step.type === 'drawStock' || step.type === 'friendSteal') {
      // Show the exact auxiliary purchase one card at a time, including each
      // canastra bonus; the hand/stock counters advance with the actual flights.
      const stockTotal = step.cards.filter(c => !c._isEndgameSteal).length;
      for (const [drawIndex, card] of step.cards.entries()) {
        if (pace && drawIndex > 0) await pace('card');
        if (!isActive()) return;
        await animate({ ...step, cards: [card], drawIndex, drawTotal: step.cards.length, stockTotal });
        if (!isActive()) return;
        if (card._isEndgameSteal) view.players[0].hand = view.players[0].hand.filter(entry => entry.id !== card.id);
        else shared.stock = shared.stock.filter((entry) => entry.id !== card.id);
        getDominationFriend(view, step.friendId).hand.push({ ...card });
        render();
      }
      continue;
    }
    await animate(step);
    if (!isActive()) return;
    const ids = new Set(step.cards.map((card) => card.id));
    friend.hand = friend.hand.filter((card) => !ids.has(card.id));
    if (step.type === 'discard') {
      (shared.discard ||= []).push({ ...step.card });
      render();
      continue;
    }
    view.teams.find((team) => team.id === step.teamId).melds[step.meldIndex] = step.meld.map((card) => ({ ...card }));
    if (step.highlight) {
      // This is a detached view of a turn that the host already committed.
      view.dominationHighlight = step.highlight;
      view.friendRevision = step.highlight.revision;
    }
    if (step.friendEvent) {
      for (const event of step.friendEvent.recipients || [step.friendEvent]) {
        const recipient = getDominationFriend(view, event.friendId || friend.id);
        if (!recipient) continue;
        recipient.turnsRemaining = event.turnsRemaining;
        recipient.extraTurns = event.extraTurns;
        recipient.farewell = isDominationFriendEndgame(view);
        (recipient.events ||= []).push({ ...event });
      }
    }
    render();
  }
}

export function appendDominationMeldBadges(meta, meld, ownerName, fallback, victimName, finish) {
  const stolen = new Map();
  const allies = new Set();
  let owner = false;
  for (const card of meld) {
    if (!card) continue;
    if (card.domStolen) {
      const seal = stealSeal(card.domStealSource);
      if (!stolen.has(seal)) stolen.set(seal, []);
      stolen.get(seal).push(card.joker ? 'Joker' : card.rank + card.suit);
    }
    if (card.domAlly) allies.add(card.domAlly);
    else if (!String(card.id).startsWith('friend_')) owner = true;
  }
  function badge(icon, description, seal) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'dom-meld-info';
    button.title = description;
    button.setAttribute('aria-label', description);
    const symbol = document.createElement('span');
    if (icon) symbol.textContent = icon;
    else symbol.className = seal.cls;
    button.append(symbol);
    const tip = document.createElement('span');
    tip.className = 'dom-meld-detail';
    tip.hidden = true;
    tip.textContent = description;
    tip.setAttribute('popover', 'auto');
    tip.onclick = ev => { ev.stopPropagation(); tip.hidePopover(); };
    button.onclick = ev => {
      ev.stopPropagation();
      if (!tip.showPopover) return fallback(description);
      tip.hidden = false;
      tip.showPopover();
      const rect = button.getBoundingClientRect();
      tip.style.left = Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, rect.left + rect.width / 2 - tip.offsetWidth / 2)) + 'px';
      tip.style.top = (rect.top > tip.offsetHeight + 14 ? rect.top - tip.offsetHeight - 6 : rect.bottom + 6) + 'px';
    };
    meta.append(button, tip);
  }
  for (const [seal, cards] of stolen) {
    const label = seal === stealSeal() ? (cards.length === 1 ? 'Carta roubada' : 'Cartas roubadas') : seal.label;
    const origin = seal === stealSeal('bonus')
      ? 'Bônus de canastra · Roubo da mão ' + (victimName ? 'de ' + victimName : 'do adversário')
      : label;
    badge('', origin + ' · ' + cards.join(', '), seal);
  }
  if (allies.size) {
    const participants = [...allies];
    if (owner) participants.unshift(ownerName || 'Dominador');
    const known = finish?.actor && (!finish.anchor || meld.some(card => card?.id === finish.anchor));
    const helpers = participants.filter(name => name !== finish?.actor);
    const lines = known ? (finish.stages?.length ? finish.stages : [finish]).map(stage =>
      (stage.turn > 0 ? 'T' + stage.turn + ' · ' : '') + stage.actor + ' fechou ' + achievementNames[stage.kind]) : [];
    if (known && helpers.length) lines.push('Também participaram · ' + helpers.join(' + '));
    const initial = known ? finish.actor.replace(/^BOT\s+/i, '').trim()[0]?.toUpperCase() : null;
    badge(initial || (allies.size === 1 ? [...allies][0][0] : '+'),
      known ? lines.join('\n') : (participants.length > 1 ? 'Em conjunto · ' : 'Amiga · ') + participants.join(' + '));
  }
}

const achievementNames = { suja: 'Suja', limpa: 'Limpa', real: 'Real', asas: 'Ás-a-Ás' };

export function appendDominationRecap(board, state, classify, { preview = false } = {}) {
  const add = (parent, tag, text = '', cls = '') => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    el.textContent = text;
    parent.append(el);
    return el;
  };
  const recap = add(board, preview ? 'div' : 'details', '', 'dom-recap');
  if (!preview) {
    add(recap, 'summary', 'Retrospectiva da Dominação');
  }
  const section = (title, count, parent = recap) => {
    const details = add(parent, 'details');
    const head = add(details, 'summary', title);
    if (count != null) add(head, 'b', count);
    return details;
  };
  const row = (parent, title, value) => {
    const line = add(parent, 'div', '', 'recap-line');
    add(line, 'span', title);
    add(line, 'b', value);
    return line;
  };
  const stats = state.domRecap;
  const melds = state.teams[1].melds;
  const friends = state.dominationFriends || [];
  const owner = state.players?.[1]?.name || 'Dominador';
  const people = [owner, ...friends.map(f => f.name)];
  const note = (parent, text) => add(parent, 'div', text, 'recap-note');
  const chip = (parent, card, source, author) => {
    const seal = stealSeal(source);
    const node = add(parent, 'span', card, /[♥♦]/.test(card) ? 'red-suit' : '');
    const description = [card, seal.label, author].filter(Boolean).join(' · ');
    node.title = description;
    node.setAttribute('aria-label', description);
    add(node, 'i', '', seal.cls).setAttribute('aria-hidden','true');
  };
  const legend = (parent, sources) => {
    if (!sources.length) return;
    const group = add(parent, 'div', '', 'recap-legend');
    const seals = sources.map(stealSeal);
    for (const seal of [stealSeal('vision'),stealSeal('bonus'),stealSeal()]) {
      const count = seals.filter(s => s === seal).length;
      if (!count) continue;
      const item = add(group, 'div');
      add(item,'i','',seal.cls).setAttribute('aria-hidden','true');
      add(item,'span',seal.label);
      add(item,'b',count);
    }
  };
  const byPerson = (group, total, events, format) => {
    const names = new Set([...people, ...events.flatMap(e => e.names)]);
    const rows = [...names].map(name=>({name,items:events.filter(e=>e.names.includes(name))}))
      .filter(row=>row.items.length || events.length===total);
    if (format === 'melds') return categoryGrid(group,rows);
    for (const {name,items} of rows) {
      const person = add(group, 'div', '', 'recap-person');
      const head = row(person, name, items.length);
      if (!items.length) head.classList.add('recap-empty');
      const chips = add(head, 'div', '', 'recap-cards');
      head.insertBefore(chips, head.querySelector('b'));
      for (const event of items) {
        for (const card of event.cards || []) chip(chips, card, event.source);
      }
    }
    if (total > events.length) row(group, 'Sem detalhes registrados', total - events.length);
  };
  const table = section('Desempenho da mesa');
  if (stats) {
    const opponent = state.players?.[0]?.name || 'Escravo';
    const scores = add(table,'div','','recap-margin');
    add(scores, 'small', 'Placar da mesa antes do acerto final');
    row(scores, 'Maior vantagem de ' + owner, stats.peak + ' pts');
    row(scores, opponent + ' reduziu a diferença em até', stats.recovery + ' pts');
  }
  for (const friend of friends) {
    const count = melds.flat().filter(c => c.domAlly === friend.name).length;
    const turns = friend.initialTurns + (friend.extraTurns || 0) - friend.turnsRemaining;
    row(table, friend.name, [Number.isFinite(turns) && turns + (turns === 1 ? ' turno' : ' turnos'),
      (stats || count) && count + (count === 1 ? ' carta na mesa' : ' cartas na mesa')].filter(Boolean).join(' · '));
  }
  if (!stats) add(table, 'small', 'Partida antiga. Apenas registros disponíveis na mesa.');
  const marked = [], closed = [];
  melds.forEach((meld, index) => {
    const stolen = meld.filter(c => c.domStolen);
    const kind = classify(meld).kind;
    if (kind === 'simple') return;
    const finish = stats?.closed?.[index];
    const known = finish?.kind === kind && finish.actor && (!finish.anchor || meld.some(c => c.id === finish.anchor));
    const path = {meldIndex:index, kind, actor:known ? finish.actor : null,
      turn:known ? finish.turn : null, stages:known ? finish.stages || [finish] : [], stolen};
    closed.push({ kind, actor: known ? finish.actor : null, names: [known ? finish.actor : 'Sem autoria registrada'] });
    if (!stolen.length) return;
    marked.push(path);
  });
  const canastras = section('Canastras realizadas', closed.length);
  appendMoments(table, state);
  byPerson(canastras, closed.length, closed, 'melds');
  const aces = closed.filter(e => e.kind === 'asas');
  if (aces.length === 1 && aces[0].actor) note(canastras, aces[0].actor + ' fechou a única Ás-a-Ás da equipe.');
  const kisses = section('Canastras com cartas roubadas', marked.length, canastras);
  add(kisses, 'small', 'Conta uma vez por canastra na mesa final. Os selos indicam como cada carta foi roubada.');
  legend(kisses,marked.flatMap(e=>e.stolen.map(c=>c.domStealSource)));
  const plays = stats?.teamPlays || [];
  const finishes = stats?.finishes || [];
  const identity = index => {
    const suit = melds[index]?.find(c=>!c.joker && String(c.rank)!=='2')?.suit;
    return 'Jogo ' + (index+1) + (suit ? ' · '+suit : '');
  };
  // Never join old entries by name, rank, suit or turn. Two decks can produce identical runs.
  const linked = e => e.anchor != null && Number.isInteger(e.meldIndex) &&
    stats?.closed?.[e.meldIndex]?.anchor === e.anchor && melds[e.meldIndex]?.some(c=>c.id===e.anchor);
  function showPath(parent, entry, mode, events = []) {
    const {meldIndex,stages} = entry;
    const expandable = stages.length > 1;
    const box = add(parent,expandable?'details':'div','','recap-path');
    const head = expandable ? add(box,'summary') : box;
    const line = row(head,'','');
    const title = line.firstChild;
    const chips = line.lastChild;
    chips.className = 'recap-cards';
    if (Number.isInteger(meldIndex)) add(title,'span',identity(meldIndex),'recap-id');
    if (events.length > 1) {
      add(title,'span',events.length + (mode === 'perfect' ? ' roubos perfeitos' : ' conquistas em conjunto'));
    } else {
      const name = achievementNames[entry.kind];
      add(title,'span',name + (entry.turn != null ? ' · T'+entry.turn : ''),'tier-'+entry.kind);
      if (entry.actor) add(title,'small','Fechada por '+entry.actor);
    }
    if (mode === 'final') {
      for (const c of entry.stolen) chip(chips,c.joker?'Joker':c.rank+c.suit,c.domStealSource,c.domAlly || (String(c.id).startsWith('friend_') ? '' : owner));
    } else if (mode === 'perfect') {
      for (const e of events) e.cards.forEach((card,i)=>chip(chips,card,e.sources?.[i]));
    } else if (!expandable) add(title,'small','Com cartas de '+events[0].partners.join(' e '));
    if (!expandable) return;
    add(title,'span',stages.map(s=>achievementNames[s.kind]).join(' → '),'recap-stages');
    const steps = add(box,'div','','recap-steps');
    for (const stage of stages) {
      const match = e => linked(e) && e.meldIndex===meldIndex && e.kind===stage.kind && e.turn===stage.turn;
      const team = plays.find(match);
      const perfect = finishes.find(match);
      const item = row(steps,'T'+stage.turn+' · '+achievementNames[stage.kind],'');
      item.firstChild.className = 'tier-'+stage.kind;
      add(item.firstChild,'small',stage.actor + (team ? ' com '+team.partners.join(' e ') : ''));
      if (perfect) {
        item.lastChild.className='recap-cards';
        perfect.cards.forEach((card,i)=>chip(item.lastChild,card,perfect.sources?.[i]));
        add(item.firstChild,'small','Roubo perfeito');
      }
    }
  }
  function showEvents(parent, events, mode) {
    const groups = new Map();
    for (const e of events) {
      const key = linked(e) ? e.meldIndex : e;
      if (!groups.has(key)) groups.set(key,[]);
      groups.get(key).push(e);
    }
    for (const [key,items] of groups) {
      const known = Number.isInteger(key);
      const stages = known ? stats.closed[key].stages || items : items;
      showPath(parent,{...items[0], meldIndex:known ? key : undefined, stages},mode,items);
    }
  }
  for (const event of marked) showPath(kisses,event,'final');
  if (!stats) return;
  const joint = section('Conquistas em conjunto', stats.combos, canastras);
  showEvents(joint,plays,'joint');
  if (stats.combos > plays.length) row(joint, 'Sem detalhes registrados', stats.combos - plays.length);
  const trio = plays.find(e => new Set([e.actor, ...e.partners]).size === 3);
  if (trio) note(joint, trio.actor + ' fechou a ' + achievementNames[trio.kind] + ' com cartas de ' + trio.partners.join(' e ') + '.');
  const thefts = stats.thefts || [];
  const stolen = section('Cartas roubadas', stats.steals);
  if (stats.steals) add(stolen,'small','Cartas retiradas da mão de ' + (state.players?.[0]?.name || 'Escravo') + '.');
  legend(stolen,thefts.map(e=>e.source));
  byPerson(stolen, stats.steals, thefts.map(e => ({names: [e.recipient || owner], cards: [e.card], source:e.source})));

  if (finishes.length) {
    const counts = new Map();
    for (const e of finishes) counts.set(e.actor, (counts.get(e.actor) || 0) + 1);
    const [actor, n] = [...counts].sort((a,b) => b[1] - a[1])[0];
    if (n > 1) note(stolen, actor + ' usou cartas roubadas para fechar ou evoluir canastras em ' + n + ' jogadas.');
    else note(stolen, finishes[0].actor + ' fechou uma ' + achievementNames[finishes[0].kind] + ' com ' + finishes[0].cards.join(' e ') + '.');
  }
  const perfect = section('Roubos perfeitos', stats.perfect, stolen);
  add(perfect, 'small', 'A carta roubada entrou na jogada que fechou ou evoluiu a canastra.');
  const trace = (parent, name, detail, cards, sources) => {
    const line = row(parent, name, '');
    add(line.firstChild, 'small', detail);
    line.lastChild.className = 'recap-cards';
    cards.forEach((card,i)=>chip(line.lastChild,card,sources?.[i]));
  };
  showEvents(perfect,finishes,'perfect');
  if (stats.perfect > finishes.length) row(perfect, 'Sem detalhes registrados', stats.perfect - finishes.length);
  const origins = section('Origem e turno dos roubos', stats.steals, stolen);
  for (const e of thefts) {
    const cause = achievementNames[e.kind] ? 'Bônus da ' + achievementNames[e.kind] + ' de ' + (e.trigger || owner) : stealSeal(e.source).label;
    trace(origins, e.recipient || owner, 'Turno ' + e.turn + ' · ' + cause + (linked(e) ? ' · '+identity(e.meldIndex) : ''), [e.card],[e.source]);
  }
  if (stats.steals > thefts.length) row(origins, 'Sem origem registrada', stats.steals - thefts.length);
}

export function describeDominationHighlight(h) {
  const lines = [];
  if (h.encore) lines.push(`${h.actor} · Achou que eu já ia embora?`);
  if (h.partners.length) {
    const play = { suja: 'fechou a Suja', limpa: 'completou a Limpa', real: 'fez a Real', asas: 'conquistou a Ás-a-Ás' };
    lines.push(`${h.actor} ${play[h.kind]} com ${h.partners.join(' e ')}`);
  }
  if (h.stolen.length) {
    const quip = {suja:'Até assim você me ajuda.', limpa:'Obrigada pelo presente!', real:'Era exatamente o que faltava.', asas:'Você me deu uma Ás-a-Ás!'};
    lines.push(`${achievementNames[h.kind]} com ${h.stolen.join(' e ')} · ${quip[h.kind]}`);
  }
  return lines;
}

export async function showDominationFriendNotice(event) {
  const notice = document.createElement('aside');
  notice.className = `friend-notice friend-notice-${event.type}`;
  notice.setAttribute('role', 'status');
  notice.setAttribute('aria-live', 'polite');
  const title = document.createElement('strong');
  const detail = document.createElement('span');
  const highlight = event.type === 'highlight' ? event : event.highlight;
  if (event.type === 'highlight') {
    title.textContent = event.stolen.length ? 'Canastra com carta roubada' : 'Jogada em conjunto';
  } else if (event.type === 'extraTurn') {
    const kind = achievementNames[event.kind];
    const recipients = event.recipients || [event];
    title.textContent = highlight?.partners.length ? 'Jogada em conjunto' : `${event.actorName} fez uma ${kind}`;
    const remaining = recipients.length === 1 ? `${event.turnsRemaining} turnos disponíveis` : recipients.map((entry) => `${entry.name}: ${entry.turnsRemaining} turnos`).join(' · ');
    detail.textContent = `Bônus de +1 turno para ${recipients.map(entry => entry.name).join(' e ')}\n${remaining}`;
    detail.style.whiteSpace = 'pre-line';
  } else {
    title.textContent = event.type === 'arrival' ? `${event.name} entrou na mesa` : `${event.name} se despediu`;
    detail.textContent = event.type === 'arrival' ? `${event.turnsRemaining} turnos para ajudar o Dominador` : 'Os jogos que ela ajudou a montar continuam na mesa.';
  }
  if (highlight?.stolen.length) title.textContent = 'Roubo perfeito';
  notice.append(title);
  if (highlight) {
    notice.classList.add('dom-highlight');
    if (highlight.partners.length) {
      const relay = document.createElement('div');
      relay.className = 'dom-relay';
      relay.setAttribute('aria-hidden', 'true');
      for (const name of [...highlight.partners, highlight.actor]) {
        const initials = document.createElement('b');
        initials.textContent = name.trim().replace(/^BOT\s+/i, '').split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
        if (relay.childElementCount) relay.append(document.createElement('i'));
        relay.append(initials);
      }
      [...relay.children].forEach((el, i) => el.style.setProperty('--step', i));
      notice.append(relay);
    }
    const lines = describeDominationHighlight(highlight);
    for (const [index,text] of lines.entries()) {
      const line = document.createElement('span');
      line.className = 'dom-combination';
      line.textContent = text;
      if (highlight.stolen.length && index === lines.length-1) {
        for (const mark of new Set((highlight.sources || []).map(stealSeal))) {
          const icon = document.createElement('i');
          icon.className = mark.cls;
          icon.title = mark.label;
          line.prepend(icon);
        }
      }
      notice.append(line);
    }
  }
  if (detail.textContent) notice.append(detail);
  document.body.append(notice);
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('game-performance-lite');
  if (highlight && !reduced) {
    const meld = document.querySelector(`[data-meld-key="${Number(highlight.teamId)}:${Number(highlight.meldIndex)}"] .meld-meta`);
    const seal = highlight.stolen.length && meld?.querySelector('.'+stealSeal(highlight.sources?.[0]).cls.split(' ')[1]);
    if (seal) {
      seal.animate([
        {transform:'translateY(0) scale(1)'},
        {transform:'translateY(-27px) scale(2.8) rotate(-12deg)', offset:.28},
        {transform:'translateY(-27px) scale(2.5) rotate(-6deg)', offset:.68},
        {transform:'translateY(0) scale(1)'}
      ], { duration: 980, easing: 'ease-in-out' });
    } else meld?.animate([{ opacity: 1 }, { opacity: .55 }, { opacity: 1 }], { duration: 420, iterations: 2 });
  }
  const duration = Math.min(6600, Math.max(4300, 1300 + notice.textContent.length * 38));
  try {
    await notice.animate(
      [
        { opacity: 0, transform: reduced ? 'translate(-50%, 0)' : 'translate(-50%, 20px) scale(.92)' },
        { opacity: 1, transform: 'translate(-50%, 0) scale(1)', offset: 220 / duration },
        { opacity: 1, transform: 'translate(-50%, 0) scale(1)', offset: 1 - 360 / duration },
        { opacity: 0, transform: reduced ? 'translate(-50%, 0)' : 'translate(-50%, -10px) scale(1)' },
      ],
      { duration, easing: 'linear', fill: 'both' },
    ).finished;
  } finally {
    notice.remove();
  }
}

export async function presentDominationFriend(invited, isActive, animations) {
  const friends = Array.isArray(invited) ? invited : [invited];
  const friend = friends[0];
  if (!friend) return;
  const plural = friends.length > 1;
  const names = [...friends]
    .sort((a, b) => FRIEND_NAMES.indexOf(a.name) - FRIEND_NAMES.indexOf(b.name))
    .map((entry) => entry.name)
    .join(' e ');
  const choices = plural ? FRIEND_NAMES.flatMap((name, index) => FRIEND_NAMES.slice(index + 1).map((other) => `${name} e ${other}`)) : FRIEND_NAMES;
  const overlay = document.createElement('div');
  overlay.id = 'dominationFriendPresentation';
  overlay.className = 'friend-presentation';
  overlay.setAttribute('role', 'status');
  overlay.setAttribute('aria-live', 'polite');
  const card = document.createElement('div');
  card.className = 'friend-invitation';
  const title = document.createElement('strong');
  const stage = document.createElement('div');
  stage.className = 'friend-wheel-stage';
  const detail = document.createElement('p');
  const status = document.createElement('span');
  status.className = 'friend-call-state';
  status.textContent = 'Ligando';
  card.append(status, title, stage, detail);
  overlay.append(card);
  document.body.append(overlay);
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const spin = async (segments, result) => {
    const { wheel, rotor, hub } = createWheel(segments);
    if (result !== names) {
      hub.className = 'friend-wheel-hub friend-call-connected';
      hub.textContent = initials;
    }
    stage.replaceChildren(wheel);
    const selected = segments.find((segment) => segment.value === result);
    const stop = 360 * 5 + 360 - selected.center;
    rotor.style.transform = `rotate(${stop}deg)`;
    if (!reducedMotion && rotor.animate) {
      await rotor.animate([{ transform: 'rotate(0deg)' }, { transform: `rotate(${stop}deg)` }], {
        duration: FRIEND_PRESENTATION_TIMING.spinMs,
        easing: 'cubic-bezier(.12,.72,.12,1)',
      }).finished;
    } else {
      await pause(150);
    }
    return hub;
  };
  const initials = names.split(' e ').map(name => name[0]).join('·');
  let stopRouletteSound;
  try {
    stopRouletteSound = animations.startRouletteSound?.();
    title.textContent = plural ? 'Chamando as amigas' : 'Chamando uma amiga';
    detail.textContent = plural ? 'Quem vai atender?' : 'Quem vai entrar na mesa?';
    const hub = await spin(friendWheelSegments(choices), names);
    if (!isActive()) return;
    status.className = 'friend-call-state connected';
    status.textContent = 'Em linha';
    hub.className = 'friend-wheel-hub friend-call-connected';
    hub.textContent = initials;
    title.textContent = names;
    detail.textContent = plural ? 'As duas atenderam!' : 'Chamada atendida!';
    await pause(FRIEND_PRESENTATION_TIMING.resultMs);
    if (!isActive()) return;
    status.textContent = plural ? 'Turnos por amiga' : 'Turnos na mesa';
    detail.textContent = '3 turnos · 20% | 4 turnos · 35% | 5 turnos · 45%';
    await spin(friendWheelSegments(['3 TURNOS', '4 TURNOS', '5 TURNOS'], [20, 35, 45]), `${friend.initialTurns} TURNOS`);
    if (!isActive()) return;
    status.textContent = 'Chamada concluída';
    detail.textContent = `${friend.initialTurns} turnos${plural ? ' para cada uma' : ' na mesa'}`;
    await pause(FRIEND_PRESENTATION_TIMING.resultMs);
    stopRouletteSound?.();
    overlay.remove();
    await Promise.all(friends.map((entry) => dealDominationFriendCards(entry, isActive, animations)));
  } finally {
    stopRouletteSound?.();
    overlay.remove();
  }
}
