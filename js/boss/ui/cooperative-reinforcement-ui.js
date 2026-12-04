import { COOPERATIVE_REINFORCEMENT, getCooperativeReinforcementStatus, quoteBossFinalStrike } from '../boss-engine.js';
import { SPECIAL_CHARGE_HELP } from '../boss-special.js';

const { divisor, min, max } = COOPERATIVE_REINFORCEMENT;
const proportion = divisor === 3 ? 'um terço' : `1/${divisor}`;
const reinforcementHelp = `Depois que a equipe pegar os dois Mortos, se você esvaziar a mão com direito a bater poderá escolher o Reforço ou o Ataque Final. O Reforço pega ${proportion} das cartas do topo do Lixo, arredondado para baixo, com mínimo de ${min} e máximo de ${max}. Se houver menos de ${min} cartas elegíveis, você recebe as que estiverem disponíveis. Cada cooperador pode receber um por batalha. Os bloqueios e efeitos do Lixo se aplicam. Pela mesa, você continua o turno sem comprar de novo. Pelo descarte, você recebe cartas que já estavam no Lixo. A carta que você acabou de descartar fica na pilha e o turno termina.`;

export function syncCooperativeMenuHelp(document, visible) {
  const panel = document.getElementById('bossModeRules');
  panel.hidden = !visible;
  if (!visible) {
    panel.open = false;
    return;
  }
  document.getElementById('cooperativeMenuReinforcement').textContent = reinforcementHelp;
  document.getElementById('cooperativeMenuSpecial').textContent = `${SPECIAL_CHARGE_HELP} Com 100 pontos, clique no Especial para receber 5 cartas do topo do Lixo na sua mão. A compra normal continua disponível.`;
}

const unavailable = {
  dead: 'Reforço após 2 Mortos',
  used: 'Reforço utilizado',
  empty: 'Reforço indisponível · Lixo vazio',
  blocked: 'Reforço indisponível · Lixo bloqueado',
};
const cards = count => `${count} ${count === 1 ? 'carta' : 'cartas'}`;

export function renderCooperativeReinforcement({ document, state, playerId, createHelp, onChoose, onUndo, canUndo, canPlayWithoutPurchase = false }) {
  const slot = document.getElementById('discardReinforcement');
  const status = getCooperativeReinforcementStatus(state, playerId);
  const pending = state.boss?.reinforcement?.pending;
  const unavailableText = status.reason === 'empty' && pending?.kind === 'indirect' && pending.playerId === playerId
    ? 'Sem cartas elegíveis para Reforço' : unavailable[status.reason] || '';
  slot.hidden = status.reason === 'inactive';
  slot.dataset.available = String(status.available);
  slot.firstElementChild.textContent = status.available ? `Reforço do Lixo +${cards(status.count)}` : unavailableText;
  if (!slot.hidden && slot.children.length === 1 && createHelp) {
    slot.append(createHelp('Explicar Reforço Cooperativo', 'Reforço Cooperativo', reinforcementHelp));
  }
  document.getElementById('cooperativePlayWithoutPurchase').hidden = !canPlayWithoutPurchase;

  const dialog = document.getElementById('cooperativeFinishDialog');
  if (!pending || pending.playerId !== playerId || status.reason === 'inactive' || state.pause?.request || state.pause?.paused || state.surrender?.active) {
    if (dialog.open) dialog.close();
    return;
  }

  const attack = quoteBossFinalStrike(state, playerId);
  const final = document.getElementById('cooperativeFinalStrike');
  const reinforcement = document.getElementById('cooperativeReinforce');
  const undo = document.getElementById('cooperativeUndoFinish');
  document.getElementById('cooperativeAttackDamage').textContent =
    `${attack.base} de dano base · ${attack.damage} de dano efetivo${attack.target ? ` em ${attack.target}` : ''}`;
  const outcome = attack.victory ? 'Vitória garantida.' : attack.reborn
    ? `A Matriarca renascerá com ${attack.bossHp} HP. A batalha continua.`
    : `O chefe sobreviverá com ${attack.bossHp} HP. A equipe perderá a batalha.`;
  document.getElementById('cooperativeAttackOutcome').textContent =
    `${attack.absorbed ? `${attack.absorbed} de dano absorvido. ` : ''}${outcome}`;
  reinforcement.disabled = !status.available;
  const remaining = status.remaining === 0 ? 'O Lixo ficará vazio.'
    : status.remaining === 1 ? 'Restará 1 carta no Lixo.' : `Restarão ${cards(status.remaining)} no Lixo.`;
  document.getElementById('cooperativeReinforceCards').textContent = status.available
    ? `Receba ${cards(status.count)} do Lixo. ${remaining}`
    : unavailableText;
  document.getElementById('cooperativeReinforceOutcome').textContent = status.available
    ? `Seu direito será usado. Os efeitos do Lixo se aplicam. ${pending.kind === 'direct' ? 'Você pode continuar jogando neste turno.' : 'Seu turno será encerrado.'}`
    : '';
  final.onclick = () => onChoose(pending.id, 'final');
  reinforcement.onclick = () => onChoose(pending.id, 'reinforcement');
  undo.hidden = !canUndo;
  undo.onclick = onUndo;
  dialog.oncancel = event => event.preventDefault();
  if (!dialog.open) dialog.showModal();
}
