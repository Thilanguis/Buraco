import { bossSpecialView, SPECIAL_HELP } from '../boss-special.js';
export { presentCooperativeSpecial } from './cooperative-special-presentation.js';

export function renderCooperativeSpecial({ document, state, canActivate, onActivate, getUseStatus, onUnavailable }) {
  const slot = document.getElementById('bossSpecialSlot');
  if (!slot) return;
  let button = slot.querySelector('.boss-special-button');
  if (!button) {
    button = document.createElement('button');
    button.type = 'button';
    button.className = 'boss-special-button';
    button.innerHTML = '<span aria-hidden="true">⚡</span><span class="boss-special-track"><span></span></span><strong></strong>';
    slot.append(button);
  }
  const view = bossSpecialView(state.boss);
  const status = !view.charges ? { allowed:false, message:'Complete 100 pontos para usar.' }
    : !canActivate() ? { allowed:false, message:'Aguarde a ação atual terminar para usar.' }
    : getUseStatus();
  button.querySelector('.boss-special-track > span').style.width = `${view.progress}%`;
  button.querySelector('strong').textContent = view.charges ? `${view.charges}×` : `${view.points}/100`;
  button.classList.toggle('is-ready', status.allowed);
  button.setAttribute('aria-disabled', String(!status.allowed));
  button.setAttribute('aria-label', status.allowed ? `Usar Especial e receber 5 cartas do Lixo. ${view.charges} cargas.`
    : `Especial da equipe, ${view.points} pontos. ${status.message}`);
  button.title = `${status.allowed ? 'Receber 5 cartas do Lixo' : status.message}\n\n${SPECIAL_HELP}`;
  button.onclick = event => {
    event.stopPropagation();
    if (status.allowed) void onActivate();
    else onUnavailable?.(status.message);
  };
}
