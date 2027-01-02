import { mountCareer, playerLook } from './career.js';
import { historyStats, resultFor } from './match-history.js';
import { playerHistoryStats } from './history-totals.js';
import { comparisonStats, rivalryRecords, comparePlayers, comparisonPlayers, comparisonMatches } from './history-comparison.js';

const modes = {
  '1x1': '1×1 Clássico',
  '2x2': 'Duplas',
  '1x2': 'Solo × dupla',
  '1x3': 'Solo × trio',
  '1x1_duploMorto': 'Humilhação',
  '1x1_dominacao': 'Dominação',
  boss_banker: 'O Banqueiro',
  boss_dominadora: 'A Dominadora',
  boss_matriarca: 'A Matriarca Esmeralda',
  boss_dimitrescu: 'Lady Dimitrescu',
  boss_nehelenia: 'Rainha Nehelenia',
  boss_nemesis: 'Nemesis',
};
const categories = { all: 'Todas', players: 'Entre jogadores', bots: 'Contra bots', boss: 'Chefes', test: 'Testes' };
const results = { win: 'Vitória', loss: 'Derrota', draw: 'Empate', unknown: 'Concluída' };
const bossEndReasons = {
  boss_defeated: 'Chefe derrotado',
  battle_interrupted: 'Batalha interrompida',
  insufficient_final_strike: 'Ataque final insuficiente',
  resources_exhausted: 'Recursos esgotados',
  max_debt: 'Dívida coletiva no limite',
  max_blood: 'Sede de Sangue no limite',
  max_infection: 'Infecção Total',
  max_bloom: 'Primavera Eterna',
  five_dream_mirrors: 'Cinco Espelhos dos Sonhos',
  both_players_dominated: 'Os dois cooperadores foram dominados',
};
const overviewCategories = ['players', 'bots', 'boss'];
const day = 86_400_000;
const matchPageSize = 30;
const number = (value) => Number(value || 0).toLocaleString('pt-BR');
function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}
function duration(seconds) {
  return seconds == null ? 'Duração não registrada' : `${Math.floor(seconds / 60)}min ${seconds % 60}s`;
}

function bossEndReason(reason) {
  if (typeof reason !== 'string' || !reason.trim() || reason === 'boss_result') return '';
  return Object.hasOwn(bossEndReasons, reason) ? bossEndReasons[reason] : reason.replaceAll('_', ' ');
}

function opponents(match, uid) {
  const player = match.participants.find((p) => p.uid === uid);
  return player ? match.participants.filter((p) => p.teamId !== player.teamId) : [];
}

const opponentKey = (player) => player.uid ? `uid:${player.uid}` : `name:${player.name}`;
const matchPagination = `<nav class="profile-pagination" aria-label="Páginas de partidas" hidden>
  <button type="button" data-page-step="-1">Anterior</button><span role="status"></span><button type="button" data-page-step="1">Próxima</button>
</nav>`;

export function openAccountPage({ account, saveProfile, resetPassword, loadMatches, subscribeMatches, trigger }) {
  if (document.getElementById('accountPage')) return;
  const previousFocus = trigger || document.activeElement;
  const menu = document.getElementById('configSection');
  const dialog = node('dialog', 'profile-page');
  dialog.id = 'accountPage';
  dialog.setAttribute('aria-labelledby', 'profileTitle');
  dialog.innerHTML = `<div class="profile-shell">
    <header class="profile-nav"><span class="profile-brand"><span aria-hidden="true">♠</span> Buraco</span><button type="button" data-back>← Voltar ao menu</button><button type="button" data-profile-back hidden>← Voltar ao perfil</button></header>
    <div class="profile-main">
    <section class="profile-hero"><div class="profile-monogram" aria-hidden="true"></div><div class="profile-identity"><p class="profile-eyebrow">Meu perfil</p><h1 id="profileTitle"></h1></div>
      <button type="button" data-settings aria-label="Configurações" aria-controls="settingsPanel"><span aria-hidden="true">⚙︎</span><span class="profile-settings-label">Configurações</span></button>
    </section>
    <div class="profile-tabs" role="tablist" aria-label="Seções do perfil">
      <button type="button" role="tab" id="overviewTab" aria-controls="overviewPanel" aria-selected="true">Resumo</button>
      <button type="button" role="tab" id="historyTab" aria-controls="historyPanel" aria-selected="false" tabindex="-1">Partidas</button>
      <button type="button" role="tab" id="comparisonTab" aria-controls="comparisonPanel" aria-selected="false" tabindex="-1">Confrontos</button>
    </div>
    <section id="overviewPanel" role="tabpanel" aria-labelledby="overviewTab">
      <section class="profile-overview" aria-labelledby="profilePerformance">
        <div class="profile-list-header"><h2 id="profilePerformance">Seu desempenho</h2>
          <div class="profile-segments" role="group" aria-label="Categoria do desempenho"></div>
        </div>
        <div class="profile-stats"></div>
        <p class="profile-scope" role="status"></p>
      </section>
      <details class="profile-career"></details>
      <section class="profile-recent" aria-labelledby="profileRecent">
        <div class="profile-list-header"><h2 id="profileRecent">Últimas partidas</h2><button type="button" data-history>Ver histórico</button></div>
        <p class="profile-recent-empty"></p><div class="profile-matches"></div>
      </section>
      <button class="profile-more" type="button" data-history-more hidden>Carregar mais partidas</button>
    </section>
    <section id="historyPanel" role="tabpanel" aria-labelledby="historyTab" hidden>
      <div class="profile-list-header"><h2>Histórico de partidas</h2><button type="button" data-clear-filters hidden>Limpar filtros</button></div>
      <div class="history-filters">
        <label>Categoria<select id="historyFilter"></select></label>
        <label>Modalidade<select id="historyMode"></select></label>
        <label>Adversário<select id="historyOpponent"></select></label>
        <label>Resultado<select id="historyResult"><option value="all">Todos</option><option value="win">Vitória</option><option value="loss">Derrota</option><option value="draw">Empate</option></select></label>
        <label>Período<select id="historyPeriod"><option value="all">Todo o período</option><option value="7">Últimos 7 dias</option><option value="30">Últimos 30 dias</option><option value="90">Últimos 90 dias</option></select></label>
      </div>
      <p class="profile-history-status" role="status"></p>
      <div class="profile-matches"></div>${matchPagination}<button class="profile-more" type="button" data-history-more hidden>Carregar mais partidas</button>
    </section>
    <section id="comparisonPanel" role="tabpanel" aria-labelledby="comparisonTab" hidden>
      <h2>Rivalidades e parcerias</h2>
      <div class="rival-tabs" role="group" aria-label="Tipo de confronto">
        <button type="button" data-rival="players" aria-pressed="true">Jogadores</button>
        <button type="button" data-rival="bots" aria-pressed="false">Bots</button>
        <button type="button" data-rival="boss" aria-pressed="false">Chefes</button>
      </div>
      <div class="comparison-filters"><label>Jogador<select id="comparisonPlayer"></select></label><label>Relação na mesa<select id="comparisonRelation"><option value="opponents">Adversários</option><option value="partners">Parceiros de time</option></select></label><label>Modalidade<select id="comparisonMode"></select></label></div>
      <p class="comparison-scope" role="status"></p><div class="comparison-content"></div>
      <h3 class="comparison-history-title" hidden>Partidas com este jogador</h3>
      <div class="comparison-matches profile-matches"></div>${matchPagination}<button class="comparison-more" type="button" data-history-more hidden>Carregar mais partidas</button>
    </section>
    </div>
    <section id="settingsPanel" aria-labelledby="profileSettingsTitle" hidden>
      <h2 id="profileSettingsTitle" tabindex="-1">Configurações</h2>
      <form class="profile-form">
        <section class="profile-account-card">
          <h2>Dados do jogador</h2>
          <p>As mudanças valem para as próximas partidas.</p>
          <label for="profileName">Nome de jogador</label>
          <input id="profileName" name="name" autocomplete="name" maxlength="60" required>
          <label for="profilePix">Chave Pix</label>
          <div class="profile-pix"><input id="profilePix" name="pixKey" type="password" autocomplete="off" maxlength="140" required aria-describedby="profilePixHint"><button type="button" data-pix aria-controls="profilePix">Mostrar</button></div>
          <small id="profilePixHint">Usada no campo Pix do seu time.</small>
          <p class="profile-save-status" role="status"></p><button type="submit">Salvar alterações</button>
        </section>
        <section class="profile-account-card">
          <h2>Acesso à conta</h2>
          <label for="profileEmail">E-mail de login</label>
          <input id="profileEmail" name="email" type="email" readonly>
          <button type="button" data-reset>Redefinir senha por e-mail</button><p class="profile-reset-status" role="status"></p>
        </section>
      </form>
    </section>
    <footer class="profile-footer">Seu histórico é privado.</footer>
  </div>`;
  document.body.append(dialog);
  const $ = (selector) => dialog.querySelector(selector);
  let alive = true,
    busy = false,
    loaded = false,
    historyComplete = false,
    matches = [],
    cursor = null,
    hasMore = false,
    loadError = false;
  let stopHistory = null;
  const close = () => {
    if (!alive) return;
    if (saveButton.disabled) {
      showSettings(true);
      return;
    }
    if (hasUnsavedSettings() && !window.confirm('Há alterações não salvas em Configurações. Sair do perfil e descartar essas alterações?')) return;
    alive = false;
    stopHistory?.();
    dialog.classList.add('is-closing');
    menu?.classList.remove('profile-menu-away');
    const finish = () => {
      dialog.close();
      dialog.remove();
      previousFocus?.focus({ preventScroll: true });
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) finish();
    else window.setTimeout(finish, 220);
  };
  $('[data-back]').onclick = close;
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    if (settings.hidden) close();
    else showSettings(false);
  });
  function identity() {
    $('#profileTitle').textContent = account.name;
    const words = account.name.split(/\s+/);
    $('.profile-monogram').textContent = (words[0][0] + (words.length > 1 ? words.at(-1)[0] : '')).toLocaleUpperCase('pt-BR');
  }
  identity();
  const form = $('.profile-form');
  const saveButton = form.querySelector('[type=submit]');
  form.elements.name.value = account.name;
  form.elements.pixKey.value = account.pixKey;
  form.elements.email.value = account.email;
  function hasUnsavedSettings() {
    return form.elements.name.value !== account.name || form.elements.pixKey.value !== account.pixKey;
  }
  function showPix(visible) {
    form.elements.pixKey.type = visible ? 'text' : 'password';
    $('[data-pix]').textContent = visible ? 'Ocultar' : 'Mostrar';
    $('[data-pix]').setAttribute('aria-label', visible ? 'Ocultar chave Pix' : 'Mostrar chave Pix');
  }
  showPix(false);
  $('[data-pix]').onclick = () => showPix(form.elements.pixKey.type === 'password');
  const settings = $('#settingsPanel');
  const settingsButton = $('[data-settings]');
  let activeTab = 0;
  let historyOptionsDirty = true;
  function showSettings(open) {
    settings.hidden = !open;
    $('.profile-main').hidden = open;
    $('[data-back]').hidden = open;
    $('[data-profile-back]').hidden = !open;
    dialog.setAttribute('aria-labelledby', open ? 'profileSettingsTitle' : 'profileTitle');
    dialog.scrollTop = 0;
    if (!open) {
      showPix(false);
      render();
    }
    (open ? $('#profileSettingsTitle') : settingsButton).focus({ preventScroll: true });
  }
  settingsButton.onclick = () => showSettings(true);
  $('[data-profile-back]').onclick = () => showSettings(false);
  const tabs = [...dialog.querySelectorAll('[role=tab]')];
  function selectTab(index) {
    activeTab = index;
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
      $('#' + tab.getAttribute('aria-controls')).hidden = index !== i;
    });
    dialog.scrollTop = 0;
    render();
  }
  tabs.forEach((tab, i) => {
    tab.onclick = () => selectTab(i);
    tab.onkeydown = (event) => {
      if (['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) {
        event.preventDefault();
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (i + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
        selectTab(next);
        tabs[next].focus();
      }
    };
  });
  options($('#historyFilter'), Object.entries(categories));
  const filterIds = ['historyFilter', 'historyMode', 'historyOpponent', 'historyResult', 'historyPeriod'];
  const moreButtons = [...dialog.querySelectorAll('[data-history-more]')];
  const pageIndexes = { historyPanel: 0, comparisonPanel: 0 };
  for (const control of dialog.querySelectorAll('[data-page-step]')) {
    control.onclick = () => {
      const panel = control.closest('[role=tabpanel]');
      pageIndexes[panel.id] += Number(control.dataset.pageStep);
      render();
      panel.querySelector('summary')?.focus();
    };
  }
  let overviewCategory = 'players';
  const categoriesGroup = $('.profile-segments');
  for (const category of overviewCategories) {
    const button = node('button', '', categories[category]);
    button.type = 'button';
    button.dataset.category = category;
    button.onclick = () => {
      overviewCategory = category;
      renderOverview();
    };
    categoriesGroup.append(button);
  }
  $('[data-history]').onclick = () => {
    if ($('#historyFilter').value !== overviewCategory) pageIndexes.historyPanel = 0;
    $('#historyFilter').value = overviewCategory;
    selectTab(1);
    tabs[1].focus();
  };
  function render() {
    if (settings.hidden) {
      if (activeTab === 0) renderOverview();
      if (activeTab === 1) renderHistory();
      if (activeTab === 2) renderComparison();
    }
    for (const button of moreButtons) {
      button.hidden = !hasMore && !loadError;
      button.disabled = busy;
      button.textContent = loadError ? 'Tentar novamente' : 'Carregar mais partidas';
    }
  }

  function updateHistoryOptions() {
    const participants = new Map();
    for (const match of matches) for (const p of opponents(match, account.uid)) {
      if (!participants.has(opponentKey(p))) participants.set(opponentKey(p), p.name);
    }
    options($('#historyOpponent'), [['all', 'Todos'], ...[...participants].sort((a,b) => a[1].localeCompare(b[1], 'pt-BR'))]);
    options($('#historyMode'), [['all', 'Todas'], ...availableModes(matches)]);
  }

  function availability() {
    if (loadError) return loaded ? 'Atualização indisponível. Os dados exibidos podem estar incompletos.' : 'Não foi possível carregar o histórico. Tente novamente.';
    if (!loaded) return 'Carregando histórico…';
    if (busy) return 'Atualizando histórico. Os dados exibidos podem estar incompletos.';
    if (hasMore) return 'Histórico parcial. Carregue mais partidas.';
    if (!historyComplete) return 'Exibindo registros locais. Aguardando confirmação do servidor.';
    return '';
  }

  function renderOverview() {
    mountCareer($('.profile-career'),account,matches,historyComplete);
    for (const button of categoriesGroup.children) button.setAttribute('aria-pressed', String(button.dataset.category === overviewCategory));
    const scoped = matches.filter((m) => m.category === overviewCategory);
    const stats = historyStats(scoped, account.uid);
    const statsNode = $('.profile-stats');
    statsNode.replaceChildren();
    if (stats.played) for (const [label, value] of [
      ['Partidas', stats.played],
      ['Vitórias', stats.wins],
      ['Taxa de vitórias', `${stats.winRate}%`],
      ['Melhor placar', stats.bestScore === null ? '—' : number(stats.bestScore)],
    ]) {
      const tile = node('div', 'profile-stat');
      tile.append(node('strong', '', value), node('span', '', label));
      statsNode.append(tile);
    }
    const status = availability();
    $('.profile-scope').textContent = [
      stats.played ? `${stats.losses} ${stats.losses === 1 ? 'derrota' : 'derrotas'} · ${stats.draws} ${stats.draws === 1 ? 'empate' : 'empates'}.`
        : loaded && historyComplete ? 'Nenhuma partida registrada nesta categoria.'
          : matches.length ? 'Nenhuma partida desta categoria nos registros carregados.' : '',
      status,
      'Testes ficam fora das estatísticas.',
    ].filter(Boolean).join(' ');
    const recent = scoped.filter((m) => resultFor(m, account.uid) !== 'unknown').slice(0, 3);
    renderMatchList(recent, $('#overviewPanel .profile-matches'));
    $('.profile-recent-empty').textContent = recent.length || status ? '' : 'Suas partidas concluídas nesta categoria vão aparecer aqui.';
  }

  function availableModes(rows) {
    return [...new Set(rows.map((match) => match.mode))]
      .map((mode) => [mode, modes[mode] || mode]).sort((a,b) => a[1].localeCompare(b[1], 'pt-BR'));
  }

  function renderHistory() {
    if (historyOptionsDirty) {
      updateHistoryOptions();
      historyOptionsDirty = false;
    }
    const [category, mode, opponent, result, period] = filterIds.map((id) => $('#' + id).value);
    const since = period === 'all' ? -Infinity : Date.now() - Number(period) * day;
    const visible = matches.filter((m) => (category === 'all' || m.category === category)
      && (mode === 'all' || m.mode === mode) && (result === 'all' || resultFor(m, account.uid) === result)
      && (opponent === 'all' || opponents(m, account.uid).some((p) => opponentKey(p) === opponent))
      && m.finishedAt >= since);
    const active = [category, mode, opponent, result, period].some((v) => v !== 'all');
    $('[data-clear-filters]').hidden = !active;
    renderMatchPage(visible, 'historyPanel');
    const status = availability();
    $('.profile-history-status').textContent = [
      visible.length ? `${visible.length} ${visible.length === 1 ? 'partida encontrada' : 'partidas encontradas'}.`
        : matches.length ? 'Nenhuma partida carregada com esses filtros.' : status ? '' : 'Nenhuma partida no histórico. Seus próximos resultados aparecem aqui.',
      status,
      category === 'all' ? 'Todas inclui testes, que ficam fora das estatísticas.' : '',
    ].filter(Boolean).join(' ');
  }
  function renderMatchPage(matches, panelId) {
    const panel = $('#' + panelId);
    const pagination = panel.querySelector('.profile-pagination');
    const pages = Math.ceil(matches.length / matchPageSize);
    const index = Math.max(0, Math.min(pageIndexes[panelId], pages - 1));
    pageIndexes[panelId] = index;
    renderMatchList(matches.slice(index * matchPageSize, (index + 1) * matchPageSize), panel.querySelector('.profile-matches'));
    pagination.hidden = pages <= 1;
    pagination.querySelector('[data-page-step="-1"]').disabled = index === 0;
    pagination.querySelector('[data-page-step="1"]').disabled = index >= pages - 1;
    pagination.querySelector('[role=status]').textContent = `Página ${index + 1} de ${pages}`;
  }
  function renderMatchList(visible, list) {
    const expanded = new Set([...list.querySelectorAll('details[open]')].map((card) => card.dataset.matchId));
    list.replaceChildren();
    for (const match of visible) {
      const outcome = resultFor(match, account.uid);
      const bossBattle = match.category === 'boss' || match.mode?.startsWith('boss_');
      const card = node('details', `profile-match outcome-${outcome}${bossBattle ? ' profile-boss-match' : ''}`);
      card.dataset.matchId = match.matchId;
      card.open = expanded.has(match.matchId);
      const summary = node('summary');
      const info = node('div', 'profile-match-info');
      const title = modes[match.mode] || match.mode;
      const date = new Date(match.finishedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
      info.append(node('strong', '', title), node('span', '', `${date} · ${categories[match.category] || 'Histórico'}`));
      const players = node('span', 'profile-match-players', match.participants.map((p) => p.name).join(' · '));
      players.title = players.textContent;
      summary.append(info);
      if (bossBattle) {
        const reason = bossEndReason(match.reason);
        if (reason) info.append(node('span', 'profile-match-reason', reason));
      } else {
        info.append(players);
        summary.append(node('strong', 'profile-match-score', match.teams.map((t) => number(t.score)).join(' × ')));
      }
      const testBadge = match.category === 'test' && !bossBattle;
      const badge = node('span', `profile-outcome${testBadge ? ' is-test' : ''}`, testBadge ? 'Teste' : results[outcome]);
      const arrow = node('span', 'profile-match-arrow', '⌄');
      arrow.setAttribute('aria-hidden', 'true');
      summary.append(badge, arrow);
      const detail = node('div', 'profile-match-detail');
      if (match.legacyImport)
        detail.append(
          node(
            'p',
            'profile-match-note',
            `Partida antiga recuperada${match.legacyImport.approximateDate ? ' · Data aproximada do último registro' : ''}. Placar reconstruído pelas regras atuais.${match.legacyImport.testStatus === 'not_recorded' ? ' O registro antigo não informava se era teste.' : ''}`,
          ),
        );
      detail.append(node('p', '', `${categories[match.category]} · ${match.variant === 'fechado' ? 'Buraco fechado' : 'Buraco aberto'} · ${duration(match.durationSeconds)}`));
      if (bossBattle && players.textContent) detail.append(node('p', '', `Cooperadores: ${players.textContent}`));
      if (bossBattle && Array.isArray(match.cooperativeReinforcements)) {
        for (const entry of match.cooperativeReinforcements) {
          const player = match.participants.find(participant => participant.seat === entry.seat);
          if (!player || !Number.isInteger(entry.count) || entry.count < 1) continue;
          detail.append(node('p', '', `${player.name} recebeu ${entry.count} ${entry.count === 1 ? 'carta' : 'cartas'} pelo Reforço Cooperativo.`));
        }
      }
      if (match.mode === '1x1_dominacao') {
        const options = match.dominationOptions;
        const settings = node('section', 'match-options');
        settings.append(node('h3', '', 'Regras desta Dominação'));
        const chips = node('div', 'match-option-list');
        for (const [key, label] of [
          ['plus', 'Plus Dominação'],
          ...(typeof options?.decree === 'boolean' ? [['decree', 'Monte Obrigatório']] : []),
          ...(typeof options?.decree !== 'boolean' || typeof options?.search === 'boolean' ? [['search', 'Procurar carta']] : []),
          ['vision', 'Visão do Dominador'],
          ['friend', 'Amiga do Dominador'],
        ]) {
          const enabled = options?.[key];
          let value = enabled === true ? 'Ativado' : enabled === false ? 'Desativado' : 'Não registrado';
          if (key === 'friend' && enabled === true && [0, 1, 2].includes(options.friendCapacity)) value += ` · ${options.friendCapacity} ${options.friendCapacity === 1 ? 'amiga' : 'amigas'}`;
          const chip = node('div', `match-option ${enabled === true ? 'enabled' : enabled === false ? 'disabled' : 'unknown'}`);
          chip.append(node('span', '', label), node('strong', '', value));
          chips.append(chip);
        }
        settings.append(chips, node('p', 'match-option-note', 'Configuração registrada da partida; ativado não significa que o recurso foi utilizado.'));
        detail.append(settings);
      }
      for (const team of match.teams) {
        const names =
          match.participants
            .filter((p) => p.teamId === team.id)
            .map((p) => p.name)
            .join(' + ') || team.name;
        detail.append(node('h3', '', `${names} — ${number(team.score)} pontos`));
        detail.append(node('p', '', `Cartas: ${number(team.meldPoints)} · Penalidade da mão: ${number(team.handPenalty)} · Morto: ${number(team.deadPenalty)} · Batida: +${number(team.finishBonus)}`));
        const c = team.canastras;
        detail.append(node('p', '', `Canastras: ${c.suja} sujas · ${c.limpa} limpas · ${c.real} reais · ${c.asas} ás a ás`));
      }
      if (!bossBattle && match.finisherTeamId !== null) detail.append(node('p', 'profile-match-note', `Batida: ${match.teams.find((t) => t.id === match.finisherTeamId)?.name || '—'}. A vitória do histórico considera o placar final.`));
      card.append(summary, detail);
      list.append(card);
    }
  }
  function options(select, items) {
    const previous = select.value;
    select.replaceChildren();
    for (const [value, label] of items) {
      const option = node('option', '', label);
      option.value = value;
      select.append(option);
    }
    if (items.some(([value]) => value === previous)) select.value = previous;
  }
  let rivalScope = 'players';
  for (const btn of dialog.querySelectorAll('[data-rival]')) btn.onclick = () => {
    rivalScope = btn.dataset.rival;
    for (const tab of btn.parentElement.children) tab.setAttribute('aria-pressed', String(tab === btn));
    pageIndexes.comparisonPanel = 0;
    $('#comparisonRelation').value = 'opponents';
    $('#comparisonMode').value = 'all';
    renderComparison();
  };
  function renderComparison() {
    const uid = account.uid;
    const boss = rivalScope === 'boss', bots = rivalScope === 'bots';
    const select = $('#comparisonPlayer'), mode = $('#comparisonMode'), relation = $('#comparisonRelation');
    select.parentElement.firstChild.textContent = boss ? 'Chefe' : bots ? 'Bot' : 'Jogador';
    relation.parentElement.hidden = boss;
    mode.parentElement.firstChild.textContent = boss ? 'Parceiro' : 'Modalidade';
    $('.comparison-filters').classList.toggle('vs-boss', boss);
    const rows = matches.filter(m => m.category === rivalScope && resultFor(m,uid) !== 'unknown');
    const botsIn = m => m.participants.filter(p => p.bot || /bot/i.test(p.name));
    const people = boss ? availableModes(rows)
      : bots ? [...new Set(rows.flatMap(m => botsIn(m).map(p => p.name)))].sort().map(name => [name,name])
      : comparisonPlayers(matches,uid).map(p => [p.uid,p.name]);
    options(select, people.length ? people : [['','Sem confrontos']]);
    select.disabled = !people.length;
    const id = select.value;
    const other = people.find(p => p[0] === id)?.[1] || 'Outro jogador';
    const partners = !boss && relation.value === 'partners';
    let stats;
    if (boss) {
      const related = rows.filter(m => m.mode === id);
      const partner = m => m.participants.find(p => p.uid !== uid);
      const key = p => !p ? 'solo' : p.uid ? 'uid:'+p.uid : 'bot:'+p.name;
      const duos = new Map();
      for (const m of related) {
        const p = partner(m);
        if (!duos.has(key(p))) duos.set(key(p),p?.name || 'Solo');
      }
      options(mode,[['all','Todos'],...duos]);
      stats = comparisonStats(related.filter(m => mode.value === 'all' || key(partner(m)) === mode.value),uid);
    } else if (bots) {
      const find = m => botsIn(m).find(p => p.name === id &&
        (p.teamId === m.participants.find(q => q.uid === uid).teamId) === partners);
      const related = rows.filter(find);
      options(mode,[['all','Todas'],...availableModes(related)]);
      stats = comparisonStats(related.filter(m => mode.value === 'all' || m.mode === mode.value),uid,find);
    } else {
      const related = comparisonMatches(matches,uid).filter(m => m.participants.some(p => p.uid === id));
      options(mode,[['all','Todas'],...availableModes(related)]);
      stats = comparePlayers(matches,uid,id,relation.value,mode.value);
    }
    const content = $('.comparison-content');
    content.replaceChildren();
    if (stats.played) {
      const arena = node('div', 'comparison-arena');
      const look = playerLook(uid,matches);
      const home = boss ? 'Sua equipe' : account.name;
      for (const [name, value, caption] of [
        [partners ? 'Vitórias' : home, stats.wins, partners ? '' : look.title],
        ['Empates', stats.draws, ''],
        [partners ? 'Derrotas' : other, stats.losses, partners ? '' : boss ? 'Vitórias do chefe' : 'Vitórias do outro time'],
      ]) {
        const side = node('div', 'comparison-side');
        if (!arena.children.length && !partners) side.dataset.frame = look.frame;
        side.append(node('span', 'comparison-name', name), node('strong', '', number(value)));
        if (caption) side.append(node('small', '', caption));
        arena.append(side);
      }
      content.append(arena);
      const bar = node('div', 'comparison-bar');
      bar.setAttribute('aria-hidden', 'true');
      for (const [cls, value] of [
        ['wins', stats.wins],
        ['draws', stats.draws],
        ['losses', stats.losses],
      ]) {
        const segment = node('span', cls);
        segment.style.flexGrow = String(value);
        bar.append(segment);
      }
      content.append(bar);
      const recent = node('div','rival-recent');
      recent.append(node('small','',partners ? 'Últimas partidas' : 'Últimos confrontos'));
      for (const match of stats.matches.slice(0,5).reverse()) {
        const result = resultFor(match,uid);
        const btn = node('button',result,{win:'V',loss:'D',draw:'E'}[result]);
        btn.type = 'button';
        btn.title = results[result]+' em '+new Date(match.finishedAt).toLocaleDateString('pt-BR');
        btn.setAttribute('aria-label','Abrir partida. '+btn.title);
        btn.onclick = () => {
          pageIndexes.comparisonPanel = 0;
          renderMatchPage(stats.matches,'comparisonPanel');
          const card = [...dialog.querySelectorAll('.comparison-matches .profile-match')].find(c=>c.dataset.matchId===match.matchId);
          if (!card) return;
          card.open = true;
          card.querySelector('summary').focus({preventScroll:true});
          card.scrollIntoView({block:'nearest'});
        };
        recent.append(btn);
      }
      content.append(recent);
      const streak = stats.streak;
      const plural = streak.count !== 1;
      const text = streak.outcome === 'draw'
          ? plural ? `${streak.count} empates consecutivos.` : 'Empate no último jogo.'
          : partners
            ? `${streak.count} ${streak.outcome === 'win' ? 'vitória' : 'derrota'}${plural ? 's seguidas' : ' seguida'} em parceria.`
            : `${streak.outcome === 'win' ? home : other} venceu ${plural ? `os últimos ${streak.count} confrontos` : 'o último confronto'}.`;
      const lead = stats.wins === stats.losses ? 'O confronto está empatado.' : `${stats.wins > stats.losses ? home : other} está na frente.`;
      const streakText = partners ? text : `${lead} ${text}`;
      content.append(node('p', 'comparison-streak', historyComplete ? streakText : `Nos registros carregados. ${streakText}`));
      const table = node('table', 'comparison-table');
      const row = (tag, values) => {
        const tr = node('tr');
        for (const value of values) tr.append(node(tag, '', value));
        return tr;
      };
      const head = node('thead');
      head.append(row('th', partners ? ['Recordes', 'Seu time'] : ['Recordes', home, other]));
      const body = node('tbody');
      const format = (v) => (v === null ? '—' : number(v));
      const {win,loss} = rivalryRecords(stats.matches,uid);
      body.append(row('td',['Vitórias seguidas',number(win.run),...(partners ? [] : [number(loss.run)])]));
      if (!boss) body.append(
        row('td', ['Maior vantagem final', format(win.margin), ...(partners ? [] : [format(loss.margin)])]),
        row('td', ['Maior placar', format(stats.mine.best), ...(partners ? [] : [format(stats.theirs.best)])]),
        row('td', ['Média por partida', format(stats.mine.average), ...(partners ? [] : [format(stats.theirs.average)])]),
      );
      table.append(head, body);
      content.append(table);
    }
    const status = availability();
    $('.comparison-scope').textContent = [
      stats.played ? `${stats.played} ${stats.played === 1 ? 'partida encontrada' : 'partidas encontradas'}. Vitórias e placares são dos times.`
        : people.length ? 'Nenhuma partida nesta combinação.'
        : loaded && !status ? (boss || bots ? 'Nenhum confronto registrado nesta categoria.' : 'Jogue uma partida competitiva com alguém que tenha conta para ver os confrontos aqui.') : '',
      status, boss ? 'Somente desafios contra chefes.' : bots ? 'Bots identificados pelo nome.' : 'Somente partidas competitivas entre jogadores.',
    ].filter(Boolean).join(' ');
    renderMatchPage(stats.matches, 'comparisonPanel');
    $('.comparison-history-title').textContent = boss ? 'Desafios contra o chefe' : bots ? 'Partidas com este bot' : 'Partidas com este jogador';
    $('.comparison-history-title').hidden = !stats.played;
  }
  for (const id of ['comparisonPlayer', 'comparisonMode', 'comparisonRelation']) $('#' + id).onchange = () => {
    pageIndexes.comparisonPanel = 0;
    renderComparison();
  };
  for (const id of filterIds) $('#' + id).onchange = () => {
    pageIndexes.historyPanel = 0;
    renderHistory();
  };
  $('[data-clear-filters]').onclick = () => {
    for (const id of filterIds) $('#' + id).value = 'all';
    pageIndexes.historyPanel = 0;
    renderHistory();
    $('#historyFilter').focus();
  };
  async function load() {
    if (busy) return;
    busy = true;
    loadError = false;
    render();
    try {
      const page = await loadMatches(account.uid, cursor);
      if (!alive) return;
      setMatches([...matches, ...page.matches]);
      cursor = page.cursor;
      hasMore = page.hasMore;
      historyComplete = !hasMore;
      announceHistory();
    } catch {
      if (!alive) return;
      loadError = true;
    } finally {
      busy = false;
      if (alive) render();
    }
  }
  for (const button of moreButtons) button.onclick = () => {
    if (subscribeMatches) watch(); else void load();
  };
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (saveButton.disabled) return;
    const { name, pixKey } = form.elements;
    saveButton.disabled = name.readOnly = pixKey.readOnly = true;
    $('.profile-save-status').textContent = 'Salvando…';
    try {
      await saveProfile({ name: name.value, pixKey: pixKey.value });
      identity();
      name.value = account.name;
      pixKey.value = account.pixKey;
      showPix(false);
      $('.profile-save-status').textContent = 'Perfil atualizado. Seus resultados anteriores foram preservados.';
    } catch (error) {
      $('.profile-save-status').textContent = error.code ? 'Não foi possível salvar. Confira sua conexão e tente novamente.' : error.message;
    } finally {
      saveButton.disabled = name.readOnly = pixKey.readOnly = false;
    }
  };
  $('[data-reset]').onclick = async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    const status = $('.profile-reset-status');
    status.textContent = 'Enviando e-mail…';
    try {
      await resetPassword();
      status.textContent = 'E-mail de redefinição enviado. Confira também o spam.';
    } catch {
      status.textContent = 'Não foi possível enviar agora. Aguarde e tente novamente.';
    } finally {
      button.disabled = false;
    }
  };
  menu?.classList.add('profile-menu-away');
  dialog.showModal();
  tabs[0].focus({ preventScroll: true });
  function setMatches(updated) {
    loaded = true;
    matches = [...new Map(updated.map(match => [match.matchId, match])).values()].sort((a,b) => b.finishedAt - a.finishedAt);
    historyOptionsDirty = true;
  }
  function announceHistory() {
    window.dispatchEvent(new CustomEvent('account-history-loaded', {
      detail: { uid: account.uid, stats: playerHistoryStats(matches, account.uid), complete: historyComplete },
    }));
  }
  function watch() {
    stopHistory?.();
    busy = true;
    loadError = false;
    render();
    stopHistory = subscribeMatches(account.uid, (updated, { complete = true } = {}) => {
      if (!alive) return;
      setMatches(updated);
      busy = false;
      historyComplete = complete;
      loadError = false;
      render();
      announceHistory();
    }, () => {
      if (!alive) return;
      busy = false;
      loadError = true;
      historyComplete = false;
      render();
    });
  }
  if (subscribeMatches) watch(); else void load();
}
