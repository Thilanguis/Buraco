// Shared face markup for hands, discard piles and card flights.
import { ITEM_DEFINITIONS } from '../boss/dimitrescu-castle.js';
export function suitClass(card) {
  return card.joker ? 'joker-card' : card.suit === '♥' || card.suit === '♦' ? 'hearts' : 'spades';
}

export function deckFaceClass(card) {
  return card?.back === 'blue' ? 'deck-blue' : 'deck-red';
}

const lunarSuits = Object.freeze({ '♠': 'spades', '♥': 'hearts', '♣': 'clubs', '♦': 'diamonds' });
const lunarRanks = new Set(['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']);

export function lunarCardAsset(card) {
  if (!card) return '';
  if (card.joker) return `assets/lunar/joker-${card.back === 'blue' ? 'blue' : 'red'}.webp`;
  const suit = lunarSuits[card.suit];
  return suit && lunarRanks.has(String(card.rank)) ? `assets/lunar/${suit}-${card.rank}.webp` : '';
}

const visionSeal = { cls:'dom-kiss dom-vision', label:'Visão e Roubo' };
const bonusSeal = { cls:'dom-kiss dom-bonus', label:'Roubo por canastra' };
const legacySeal = { cls:'dom-kiss dom-untracked', label:'Origem não registrada' };
export function stealSeal(source) {
  if (source === 'vision') return visionSeal;
  if (source === 'bonus' || source === 'friend') return bonusSeal;
  return legacySeal;
}

export function cardFrontHTML(card) {
  if (!card) return '';
  // CSS activates the image only for this theme, including already-rendered faces.
  // No image requests for other decks; ordinary rank/suit markup remains available.
  const asset = lunarCardAsset(card);
  // URLs in this custom property resolve relative to styles/lunar.css.
  const item = !card.castleItem?.consumed && ITEM_DEFINITIONS[card.castleItem?.type];
  const overlay = item ? `<img class="castle-item-overlay" src="${item.image}" alt="${item.label}" title="${item.label}" draggable="false">` : '';
  const mark = card.domStolen && stealSeal(card.domStealSource);
  const label = mark === bonusSeal ? 'Bônus de canastra · Carta roubada da mão do adversário' : mark?.label;
  const seal = mark ? `<span class="${mark.cls}" role="img" aria-label="${label}" title="${label}"></span>` : '';
  const art = (asset ? ['lunar', 'wwe', 'resident'].map(theme => `<span class="${theme}-card-art" data-card-art="${asset.split('/').pop().replace('.webp', '')}" aria-hidden="true" style="--${theme}-face: url('../${asset.replace('assets/lunar/', `assets/${theme}/`)}')"></span>`).join('') : '') + overlay + seal;
  if (card.joker) {
    return `${art}<div class="carta-canto top joker-label"><span class="card-rank">JOKER</span></div><div class="carta-meio joker-symbol">★</div><div class="carta-canto bottom joker-label"><span class="card-rank">JOKER</span></div>`;
  }
  return `${art}<div class="carta-canto top"><span class="card-rank">${card.rank}</span><span class="card-suit">${card.suit}</span></div><div class="carta-meio">${card.suit}</div><div class="carta-canto bottom"><span class="card-rank">${card.rank}</span><span class="card-suit">${card.suit}</span></div>`;
}
