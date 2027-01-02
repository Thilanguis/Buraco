import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { normalizeVariantForMode } from '../js/boss/boss-registry.js';

const [
  app, bot, html, serviceWorker, cardsCss, bossCss, gameCss, tableThemesCss,
  banker, dominatrix, matriarch, engine, bankerCss, dominatrixCss, matriarchCss,
  dimitrescuCss, neheleniaCss, matriarchUi, uiRegistry, matriarchMechanics, dominatrixMechanics, mechanicsRegistry,
] = await Promise.all([
  readFile(new URL('../app.js', import.meta.url), 'utf8'),
  readFile(new URL('../bot.js', import.meta.url), 'utf8'),
  readFile(new URL('../index.html', import.meta.url), 'utf8'),
  readFile(new URL('../service-worker.js', import.meta.url), 'utf8'),
  readFile(new URL('../styles/cards.css', import.meta.url), 'utf8'),
  readFile(new URL('../styles/boss-mode.css', import.meta.url), 'utf8'),
  readFile(new URL('../styles/game.css', import.meta.url), 'utf8'),
  readFile(new URL('../styles/table-themes.css', import.meta.url), 'utf8'),
  readFile(new URL('../js/boss/bosses/banker.js', import.meta.url), 'utf8'),
  readFile(new URL('../js/boss/bosses/dominatrix.js', import.meta.url), 'utf8'),
  readFile(new URL('../js/boss/bosses/matriarch.js', import.meta.url), 'utf8'),
  readFile(new URL('../js/boss/boss-engine.js', import.meta.url), 'utf8'),
  readFile(new URL('../styles/boss/banker.css', import.meta.url), 'utf8'),
  readFile(new URL('../styles/boss/dominatrix.css', import.meta.url), 'utf8'),
  readFile(new URL('../styles/boss/matriarch.css', import.meta.url), 'utf8'),
  readFile(new URL('../styles/boss/dimitrescu.css', import.meta.url), 'utf8'),
  readFile(new URL('../styles/boss/nehelenia.css', import.meta.url), 'utf8'),
  readFile(new URL('../js/boss/ui/matriarch-ui.js', import.meta.url), 'utf8'),
  readFile(new URL('../js/boss/ui/boss-ui-registry.js', import.meta.url), 'utf8'),
  readFile(new URL('../js/boss/mechanics/matriarch.js', import.meta.url), 'utf8'),
  readFile(new URL('../js/boss/mechanics/dominatrix.js', import.meta.url), 'utf8'),
  readFile(new URL('../js/boss/mechanics/boss-mechanics-registry.js', import.meta.url), 'utf8'),
]);

test('menu e HUD expõem o modo Chefe da Mesa', () => {
  assert.match(html, /option value="cooperative"/);
  assert.match(html, /id="bossSelect"/);
  assert.match(html, /option value="banker"/);
  assert.match(html, /option value="dominadora"/);
  assert.match(html, /option value="matriarca_esmeralda"/);
  assert.doesNotMatch(html, /<option value="boss_(?:banker|dominadora|matriarca)"/);
  assert.match(html, /id="bossChainStatus"/);
  assert.match(html, /id="bossChoicePanel"/);
  for (const id of ['bossHud', 'bossHpBar', 'bossDebtBar', 'bossIntentName', 'bossRoundNumber', 'bossEventLog', 'bossResultSection']) {
    assert.match(html, new RegExp(`id="${id}"`));
  }
});

test('cada chefe fixa sua identidade visual no menu cooperativo', () => {
  assert.match(banker, /tableTheme: 'findom'/);
  assert.match(banker, /deckTheme: 'cassino'/);
  assert.match(banker, /accent: '#22c55e'/);
  assert.match(dominatrix, /tableTheme: 'submissao'/);
  assert.match(dominatrix, /deckTheme: 'mythic'/);
  assert.match(dominatrix, /accent: '#ec4899'/);
  assert.match(matriarch, /mode: 'boss_matriarca'/);
  assert.match(matriarch, /tableTheme: 'feltro'/);
  assert.match(matriarch, /deckTheme: 'holografico'/);
  assert.match(matriarch, /accent: '#34d399'/);
  assert.match(matriarch, /maxHp: 2300/);
  assert.match(matriarch, /dangerType: 'bloom'/);
  assert.match(app, /applyCooperativeBossPreset/);
  assert.match(app, /visualMenuBlock\.style\.display = cooperative \? 'none'/);
  assert.match(app, /moneyMenuBlock\.style\.display = cooperative \? 'none'/);
  assert.match(bankerCss, /body\[data-boss-id='banker'\] \.boss-hud/);
  assert.equal(normalizeVariantForMode('boss_banker', 'aberto'), 'fechado');
  assert.equal(normalizeVariantForMode('boss_dominadora', 'aberto'), 'fechado');
  assert.equal(normalizeVariantForMode('boss_matriarca', 'aberto'), 'fechado');
  assert.equal(normalizeVariantForMode('1x1', 'aberto'), 'aberto');
  assert.match(app, /const effectiveVariant = normalizeVariantForMode\(mode, variant\)/);
  assert.match(app, /newState\.variant = normalizeVariantForMode\(newState\.mode, newState\.variant\)/);
  assert.match(app, /variantSelect'\)\.value = 'fechado'/);
  assert.match(app, /variant: normalizeVariantForMode\(mode, document\.getElementById\('variantSelect'\)\.value\)/);
  assert.match(app, /await startGame\(state\.mode, currentNames, state\.variant, currentPix,[\s\S]*?accountIds/);
  assert.match(app, /window\.voteRematch[\s\S]*?window\.debugRestartGame\(true\)/);
});

test('cartas compradas ficam destacadas sem substituir a face do baralho', () => {
  assert.match(app, /classList\.add\('just-bought'\)/);
  assert.match(cardsCss, /body\[data-deck-theme\].*#handContainer .*\.carta\.just-bought/);
  assert.match(cardsCss, /outline: 2px solid/);
  const highlightRule = cardsCss.match(/body\[data-deck-theme\] #handContainer \.carta\.just-bought \{[^}]+\}/)?.[0] || '';
  assert.doesNotMatch(highlightRule, /background(?:-color)?:/);
});

test('bloqueios da Dominadora possuem estados visuais proprios e selecao reversivel', () => {
  assert.match(app, /boss-card-status-locked[\s\S]*?<b>PRESA<\/b>/);
  assert.match(app, /boss-card-status-exposed[\s\S]*?<b>USE NESTE TURNO<\/b>/);
  assert.match(bossCss, /\.boss-mode \.carta\.boss-card-locked \{/);
  assert.match(bossCss, /\.boss-mode \.carta\.boss-card-exposed \{/);
  assert.doesNotMatch(bossCss, /\.carta\.boss-card-locked::after/);
  assert.match(app, /if \(!bossCardEffect && \(boughtCardIds\.has\(card\.id\) \|\| bossChoiceBoughtIds\.has\(card\.id\)\)\)/);
  const handClick = app.match(/div\.onclick = \(\) => \{[\s\S]*?nextCards\.appendChild\(div\);/)?.[0] || '';
  assert.match(handClick, /selectedHandIndexes\.has\(idx\)[\s\S]*?selectedHandIndexes\.delete\(idx\)/);
  assert.doesNotMatch(handClick, /if \(bossCardLocked\)[\s\S]*?return/);
  assert.match(bossCss, /@media \(hover: none\), \(pointer: coarse\)[\s\S]*?\.carta:hover:not\(\.selected\)/);
});

test('acoes negadas restauram a posicao visual sem liberar a carta', () => {
  assert.match(app, /function resetDeniedCardSelection\(\)[\s\S]*?selectedHandIndexes\.clear\(\)[\s\S]*?renderHand\(\)/);
  assert.match(app, /getBossCardBlockFeedback\(state, currentPlayer\(\)\.id, card\?\.id, 'play'\)[\s\S]*?resetDeniedCardSelection\(\)/);
  assert.match(app, /getBossCardBlockFeedback\(state, pInitial\.id, card\.id, 'discard'\)[\s\S]*?resetDeniedCardSelection\(\)/);
});

test('Posse decora cada jogo sem cobrir cartas ou bloquear cliques', () => {
  assert.match(bossCss, /\.meld-line\.possessed-by-boss \{[^}]*isolation:\s*isolate/);
  assert.match(bossCss, /\.meld-line\.possessed-by-boss::before \{[\s\S]*?pointer-events:\s*none/);
  assert.match(bossCss, /\.meld-line\.possessed-by-boss::after \{[\s\S]*?POSSE — adicione 1 carta[\s\S]*?pointer-events:\s*none/);
  assert.match(bossCss, /\.meld-line\.possessed-by-boss \.carta:last-child \{[\s\S]*?z-index:\s*3;/);
  assert.doesNotMatch(bossCss, /\.meld-line\.possessed-by-boss::after[^}]*inset:\s*0/);
  assert.match(bossCss, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.meld-line\.possessed-by-boss/);
});

test('escolha de comprar duas destaca exatamente as duas cartas recebidas', () => {
  assert.match(app, /event\.drawnCardIds\?\.length/);
  assert.match(app, /state\.boughtCardIds = \[\.\.\.event\.drawnCardIds\]/);
  assert.match(app, /2 cartas adicionadas à sua mão\./);
});

test('Escolha Forcada apresenta e anima os dois IDs recebidos', () => {
  assert.match(app, /const animateForcedChoiceDraw = async/);
  assert.match(app, /event\.drawnCardIds[\s\S]*?\.slice\(0, 2\)[\s\S]*?\.map/);
  assert.match(app, /cardElById\(card\.id\)/);
  assert.match(app, /flyRectToRect\(card, fromRect, getRect\(toEl\), 'back'\)/);
  assert.match(app, /2 cartas adicionadas à sua mão\./);
  assert.match(app, /Sua compra normal do turno continua sendo 1 carta\./);
});

test('destaque da escolha permanece vinculado ao jogador alvo', () => {
  assert.match(app, /choiceDrawnCardIdsByPlayer\?\.\[me\.id\]/);
  assert.match(engine, /choiceDrawnCardIdsByPlayer\[playerId\] = drawnCards\.map/);
  assert.match(dominatrixMechanics, /delete boss\.choiceDrawnCardIdsByPlayer\[playerId\]/);
});

test('fluxos humanos e do bot chamam o motor do chefe fora do render', () => {
  assert.match(app, /processBossMeldChange\(currentPlayer\(\)/);
  assert.match(app, /processBossMeldChange\(me/);
  assert.match(app, /completeBossPlayerTurn\(state, state\.currentPlayer\)/);
  assert.doesNotMatch(app.match(/function renderBossHud\(\)[\s\S]*?function renderBossResult/)?.[0] || '', /applyBossMeldTransition/);
  assert.match(bot, /engine\.isDiscardBlocked/);
  assert.match(bot, /engine\.isMeldLocked/);
  assert.match(bot, /state\.mode\?\.startsWith\('boss_'\)[\s\S]*?executeDrawDiscardFechado/);
  assert.match(bot, /resolvePendingBossChoice/);
  assert.match(app, /getBossCardBlockFeedback\(state/);
  assert.match(app, /canBossCreateMeld\(state/);
  assert.match(app, /canBossUseMeld\(state/);
  assert.match(app, /opponentSeats\(state, myPlayerIndex, isCurrentBossMode\(\)\)/);
});

test('HUD usa a apresentacao da acao atual e mantem resultados no historico recolhido', () => {
  assert.match(app, /buildBossActionPresentation\(state\)/);
  assert.doesNotMatch(app, /buildBossResultPresentation\(resolvingEvent\)/);
  assert.doesNotMatch(html, /id="bossResolvedPresentation"/);
  assert.match(html, /id="bossBattleDetails"/);
  assert.doesNotMatch(app, /bossSpeeches\[intent/);
});

test('acao e resultado usam falas separadas sem misturar seus payloads', () => {
  assert.match(html, /id="bossDialoguePresentation" class="boss-dialogue-presentation"/);
  assert.doesNotMatch(html, /id="bossResolvedPresentation"/);
  assert.match(html, /id="bossDialogueSpeech"/);
  assert.doesNotMatch(html, /id="bossResultSpeech"/);
  assert.doesNotMatch(app, /resultPanel\.style\.display = resolvingEvent/);
  assert.doesNotMatch(bossCss, /boss-resolving[^\n{]*\.boss-intent/);
});

test('dialogo em quadrinho fica separado do historico de resultados', () => {
  assert.match(app, /\['ability', 'taunt'\]\.includes\(flow\?\.stage\) && !hasPendingBossChoices\(state\) && Boolean\(actionPresentation\.speech\)/);
  assert.match(app, /renderBossDialogue\(hud, definition\?\.name, dialogueVisible \? actionPresentation\.speech : '', boss\.healReaction\)/);
  assert.match(html, /id="bossDialoguePresentation"[^>]*>[\s\S]*?id="bossDialogueSpeech"[\s\S]*?id="bossDamageReaction"[\s\S]*?id="bossDialogueReactions"/);
  const dialogueRule = bossCss.match(/\.boss-dialogue-presentation \{[^}]+\}/)?.[0] || '';
  assert.match(dialogueRule, /background:\s*#f8fafc/);
  assert.match(dialogueRule, /border:\s*2px solid #111827/);
  assert.match(dialogueRule, /animation:\s*bossSpeechPop/);
  assert.doesNotMatch(bossCss, /\.boss-result-presentation \{/);
  assert.match(html, /id="bossEventLog"/);
});

test('DevTools usa a transição normal e as prévias de dor ficam no laboratório', () => {
  assert.match(app, /getDialogue:\(\)=>document\.getElementById\('debugBossLabImmersionStatus'\)/);
  assert.doesNotMatch(app, /function showDebugBossDamageReaction\(\)/);
  assert.match(app.match(/window\.debugMeld[\s\S]*?window\.debugSetupDead/)?.[0] || '', /await processBossMeldChange\(actor/);
  assert.match(app, /Dano de Canastra Real/);
  assert.match(app, /Dano de Canastra Ás-a-Ás/);
});

test('primeira habilidade usa o balao e o HUD permanente continua separado', () => {
  assert.match(app, /const heading = \(name \|\| 'Chefe da Mesa'\)\.toUpperCase\(\)/);
  assert.match(app, /const quote = speech \? `“\$\{speech\}”` : ''/);
  assert.match(app, /bossIntentName'\)\.textContent = actionPresentation\.name/);
  assert.match(html, /id="bossFinalSpeech" class="boss-dialogue-presentation boss-final-dialogue"/);
});

test('HUD compacto remove marcas falsas de HP e mantem detalhes expansisveis', () => {
  assert.doesNotMatch(html, /boss-phase-mark|mark-66|mark-33/);
  assert.match(html, /<details id="bossBattleDetails"/);
  assert.doesNotMatch(html, /<details id="bossBattleDetails"[^>]*\bopen\b/);
  assert.match(html, /Detalhes da batalha/);
  assert.match(html, /id="bossRoundSummary"[\s\S]*?id="bossRoundNumber"[\s\S]*?id="bossRoundTurn"[\s\S]*?id="bossCurrentActor"/);
  assert.doesNotMatch(html, /id="bossStatusRail"|class="boss-round-card"/);
  assert.match(app, /bossBattleDetails'\);\s*if \(battleDetails\) battleDetails\.open = false/);
  assert.match(app, /bossActionType'\)\.textContent = actionPresentation\.category\.toUpperCase\(\)/);
  assert.match(app, /renderBossHudRichText\(intentDescription, actionPresentation\.instruction\)/);
  assert.match(app, /renderBossHudRichText\(intentProgress, actionPresentation\.progress\)/);
  assert.match(app, /if \(actionPresentation\.consequence\) \{[\s\S]*?String\(actionPresentation\.consequence\)\.split\('\\n'\)[\s\S]*?renderBossHudRichText\(row, line\);\s*consequence\.append\(row\);\s*\}\s*intentProgress\.append\(consequence\)/);
  assert.doesNotMatch(app, /intentProgress\.textContent = actionPresentation\.details/);
});

test('HUD explica Dominação 0–50 e anima pressão e Divida a partir dos eventos reais', () => {
  assert.match(app, /SOB CONTROLE · Dominado em/);
  assert.match(app, /DOMINADO · sem Lixo e sem jogo novo/);
  assert.match(app, /const controlled = domination >= 37\.5 && !dominated/);
  assert.match(app, /feedback\.type === 'chainChange'/);
  assert.match(app, /feedback\.dangerChangeLabel/);
  assert.match(app, /data-player-id="\$\{player\.id\}"/);
  assert.match(app, /querySelectorAll\('#bossChainStatus \.boss-domination-player'\)/);
  assert.match(app, /querySelector\('\.boss-domination-track'\)\?\.getBoundingClientRect\(\)/);
  assert.doesNotMatch(app.match(/const feedbackEvents[\s\S]*?scheduleBossTurnAdvance/)?.[0] || '', /opponentAnchorRect/);
  assert.match(app, /bossDangerMeter/);
  assert.match(bossCss, /\.boss-floating-number\.chain-up/);
  assert.match(bossCss, /\.boss-floating-number\.chain-down/);
  assert.match(bossCss, /\.boss-floating-number\.debt-down,[\s\S]*?\.boss-floating-number\.debt-up\s*\{[\s\S]*?color:\s*#22c55e;/);
  assert.match(bossCss, /\.boss-floating-number\.chain-up,[\s\S]*?\.boss-floating-number\.chain-down\s*\{[\s\S]*?color:\s*#ec4899;/);
  assert.match(bossCss, /\.boss-floating-number \{[^}]*animation: bossFloatDamage 2\.4s ease forwards;/);
  assert.match(app, /setTimeout\(\(\) => floating\.remove\(\), 2600\)/);
  assert.match(app, /duration: 6000, easing: 'cubic-bezier\(0\.2, 0\.8, 0\.2, 1\)'/);
  assert.match(app, /tableMotion\.awardPoints\(panelEl,scoreEl,diff,animationId\)/);
});

test('Cofre fica junto ao jogador, permite juros e anima o resgate sem entrar nos detalhes', () => {
  const vaultIndex = html.indexOf('id="bossLocalVaultSlot"');
  const handIndex = html.indexOf('id="handContainer"');
  assert.ok(vaultIndex >= 0 && vaultIndex < handIndex);
  const detailsBlock = html.match(/<details id="bossBattleDetails"[\s\S]*?<\/details>/)?.[0] || '';
  assert.doesNotMatch(detailsBlock, /bossLocalVaultSlot/);
  assert.match(app, /function renderBossVaultSlot\(root, player, isLocal = false\)/);
  assert.match(app, /GARANTIA NO COFRE/);
  assert.match(app, /ABRE NO PRÓXIMO TURNO DO TITULAR/);
  assert.match(app, /ABERTO · RESGATE/);
  assert.match(app, /quote\?\.state === 'open'[\s\S]*?ABERTO · RESGATE[\s\S]*?: 'ABRE NO PRÓXIMO TURNO DO TITULAR'/);
  assert.match(app, /base \+\$\{quote\?\.baseDebt/);
  assert.match(app, /\+\$\{interestStep\} por turno adiado/);
  assert.match(app, /atual \+\$\{quote\?\.currentDebt/);
  assert.match(app, /quote\?\.state === 'open'/);
  assert.match(app, /event\.vaultSound === 'close'/);
  assert.match(app, /event\.vaultSound === 'open'/);
  assert.match(app, /locallyAnimatingBossVaultStates\.set\(event\.collateralPlayerId, 'receiving'\)/);
  assert.match(app, /vaultReceiving \|\| quote\?\.state === 'open' \? 'assets\/images\/boss-vault-open\.png'/);
  assert.match(app, /await flyRectToRect\(card, fromRect, targetRect, 'front'\);[\s\S]*?locallyAnimatingBossVaultStates\.set\(playerId, 'closing'\);[\s\S]*?playSfxClone\(BOSS_SFX\.banker\.vaultClose/);
  assert.match(app, /isBossVaultDrawRequired\(state, myPlayerIndex\)/);
  assert.match(app, /async function autoPlayTimeout\(\)[\s\S]*?isBossVaultDrawRequired\(state, state\.currentPlayer\)[\s\S]*?await reclaimLocalBossVault\(\)/);
  assert.match(app, /resgate obrigatório\. Monte e lixo estão bloqueados/);
  assert.match(app, /function snapshotVisibleCardRects\(\)/);
  assert.match(app, /async function animateBossVaultLock\(event, card, fromRect\)/);
  assert.match(app, /await flyRectToRect\(card, fromRect, targetRect, 'front'\)/);
  assert.match(app, /locallyAnimatedBossVaultSoundEventIds\.add\(event\.actionId\)/);
  assert.match(app, /!locallyAnimatedBossVaultSoundEventIds\.has\(event\.actionId\)/);
  assert.match(app, /flyRectToRect\(vault\.card, fromRect, getRect\(toEl\), 'front'\)/);
  assert.match(app, /shouldBossBotReclaimVault\(s, botIndex\)/);
  assert.match(bossCss, /\.boss-vault-slot \{/);
  assert.match(app, /boss-vault-(?:open|frame)\.png/);
  assert.match(bossCss, /\.boss-vault-frame \{/);
  assert.match(bossCss, /\.boss-vault-locking \.boss-vault-card \{[\s\S]*?visibility: hidden;/);
  assert.match(bossCss, /\.boss-vault-required \{/);
  assert.match(bossCss, /\.boss-vault-appearing \{/);
  assert.match(bossCss, /\.boss-vault-closing \.boss-vault-frame \{/);
  assert.match(bossCss, /\.boss-vault-opening \.boss-vault-frame \{/);
  assert.match(app, /async function animateBossVaultOpen/);
  assert.match(app, /vaultSound === 'open'[\s\S]*?animateBossVaultOpen/);
  assert.match(bossCss, /@keyframes bossVaultClose/);
});

test('HUD mostra barra individual 0–50, cortes e Posses independentes', () => {
  assert.match(app, /aria-valuemin="0" aria-valuemax="50" aria-valuenow="\$\{domination\}"/);
  assert.match(app, /left:25%[\s\S]*?left:50%[\s\S]*?left:75%/);
  assert.match(app, /SOB CONTROLE · Dominado em/);
  assert.match(app, /DOMINADO · sem Lixo e sem jogo novo/);
  assert.match(app, /boss\.possessions \|\| \[\]/);
  assert.match(app, /Posse: jogo/);
});

test('HUD do chefe acompanha a largura responsiva da mesa por uma unica regua', () => {
  const hudRule = bossCss.match(/\.boss-hud \{[\s\S]*?\n\}/)?.[0] || '';
  assert.match(hudRule, /min-height:\s*168px/);
  assert.doesNotMatch(hudRule, /width:|max-width:/, 'regra base nao deve competir com a regua responsiva final');
  assert.match(bossCss, /--boss-stage-width:\s*min\(calc\(100% - 130px\), 1920px\)/);
  assert.match(bossCss, /body\.boss-mode \.boss-hud,[\s\S]*?body\.boss-mode \.boss-daughter-strip,[\s\S]*?body\.boss-mode #gameSection \.board-melds \{[\s\S]*?width:\s*var\(--boss-stage-width\)/);
  assert.match(bossCss, /@media \(max-width: 768px\)[\s\S]*?--boss-stage-width:\s*98%/);
  assert.match(bossCss, /@media \(max-height: 600px\) and \(orientation: landscape\)[\s\S]*?--boss-stage-width:\s*calc\(100% - 90px\)/);
  assert.doesNotMatch(bossCss, /calc\(100% - 240px\)|max-width:\s*1080px/);
  assert.match(bossCss, /\.boss-portrait \{[^}]*width:\s*184px;[^}]*height:\s*116px/);
  assert.match(bossCss, /@media \(max-width: 900px\)[\s\S]*?\.boss-portrait \{[\s\S]*?width:\s*134px;[\s\S]*?height:\s*86px/);
});

test('bootstrap da conta possui um unico id accountBoot', () => {
  assert.equal((html.match(/id=\"accountBoot\"/g) || []).length, 1);
});

test('Tarifa identifica e anima separadamente as Cartas Financiadas em todos os fluxos', () => {
  assert.match(app, /registerBossFinancedCards\(state, state\.currentPlayer, bossExtraCards\)/);
  assert.match(app, /registerBossFinancedCards\(state, player\.id, cards\)/);
  assert.match(app, /registerBossFinancedCards\(s, botIndex, bossExtraCards\)/);
  assert.match(app, /bossExtraCards:\s*bossExtraCards\.map\(packCard\)/);
  assert.match(app, /animateRemoteFinancedCards/);
  assert.match(app, /Descartar não quita a Tarifa/);
  assert.match(app, /boss-card-financed/);
  assert.match(app, /boss-financed-marker/);
  assert.match(app, /classList\.remove\('just-bought'\)/);
  assert.match(bot, /effect\.id === 'financed_card'/);
  assert.match(bossCss, /\.boss-mode \.carta\.boss-card-financed/);
  assert.match(bossCss, /\.boss-financed-marker/);
  assert.doesNotMatch(app, /boss-banker-maintenance-panel/);
});

test('Troca Forçada apresenta os dois voos e identifica a carta recebida', () => {
  assert.match(app, /function animateBossForcedSwap\(feedback\)/);
  assert.match(app, /const sentCards = feedback\.sentCards \|\| \[\]/);
  assert.match(app, /Promise\.all\([\s\S]*?flyRectToRect\(sent\.card, fromRect, toRect, 'front'\)/);
  assert.match(app, /bossSwapReceivedHighlights\.set/);
  assert.match(app, /Você recebeu \$\{mine\.cardLabel\} de/);
  assert.match(app, /finally \{[\s\S]*?previews\.forEach\(\(\{ preview \}\) => preview\.remove\(\)\)[\s\S]*?receivedCardElement\.style\.visibility = ''/);
  assert.match(bossCss, /\.boss-mode \.carta\.boss-swap-received/);
  assert.match(bossCss, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?boss-swap-received/);
});

test('tela final mostra resultado explicito, chefe, fala e duas acoes', () => {
  assert.match(html, /id="bossResultTitle">VITÓRIA</);
  assert.match(html, /id="bossResultPortrait"/);
  assert.match(html, /id="bossResultBossName"/);
  assert.match(html, /id="bossFinalSpeech"/);
  assert.match(html, /id="bossRematchBtn"[^>]*>JOGAR NOVAMENTE/);
  assert.match(html, /id="closeBossResultBtn"[^>]*>VOLTAR À MESA/);
  assert.match(app, /buildBossFinalPresentation\(state\)/);
});

test('primeira ordem usa o turno formal de seis segundos e trava controles', () => {
  assert.match(app, /beginBossTurn\(newState, \{ first: true/);
  assert.match(app, /isBossTurnActive\(state\)/);
  assert.match(app, /scheduleBossTurnAdvance\(\)/);
  assert.match(app, /isGameSessionActive\(sessionId, signal\)/);
  assert.match(app, /myPlayerIndex === bossFlowHostIndex\(\)/);
  assert.doesNotMatch(app, /firstOrderPresentationUntil/);
});

test('acoes humanas e cronometro consultam a trava obrigatoria de escolhas', () => {
  assert.match(app, /function ensureMyTurn\(\)[\s\S]*?canPerformCommonGameAction\(state\)/);
  assert.match(app, /async function drawFromStock\(\) \{[\s\S]*?localActionGate\.run\(drawFromStockOnce\)/);
  assert.match(app, /async function drawFromStockOnce\(\) \{\s*if \(!ensureMyTurn\(\)\) return/);
  assert.match(app, /async function drawFromDiscard\(options = \{\}\) \{[\s\S]*?localActionGate\.run\(\(\) => drawFromDiscardOnce\(options\)\)/);
  assert.match(app, /async function drawFromDiscardOnce\(options = \{\}\) \{\s*if \(!ensureMyTurn\(\)\) return/);
  assert.match(app, /async function makeMeldFromSelection[\s\S]*?if \(!ensureMyTurn\(\)\) return/);
  assert.match(app, /async function discardSelectedCard\(\) \{[\s\S]*?localActionGate\.run\(discardSelectedCardOnce\)/);
  assert.match(app, /async function discardSelectedCardOnce\(\) \{\s*if \(!ensureMyTurn\(\)\) return/);
  assert.match(app, /window\.executeUndo = async \(\) => \{[\s\S]*?canRestoreUndoTransaction/);
  assert.match(app, /function passTurn\(\{ preserveUndo = false, debugExecution = false \} = \{\}\)[\s\S]*?if \(!manualLabBot && !canPerformCommonGameAction\(state\)\)/);
  assert.match(app, /const manualLabBot = debugExecution && isDebugMode && window\.devToolsMutationActive && !state\?\.surrender\?\.active && !hasPendingBossChoices\(state\) && !isBossTurnActive\(state\)/);
  assert.match(app, /async function autoPlayTimeout\(\) \{[\s\S]*?localActionGate\.run\(autoPlayTimeoutOnce\)/);
  assert.match(app, /async function autoPlayTimeoutOnce\(\) \{\s*if \(isBossMode\(state\)\) return;[^\n]*\n\s*if \(!canPerformCommonGameAction\(state\)\)/);
  assert.match(app, /function resetTurnTimer\(\)[\s\S]*?hasPendingBossChoices\(state\)/);
  assert.match(app, /function startTurnTimerIfNeeded[\s\S]*?if \(!canPerformCommonGameAction\(state\)\)/);
});

test('turno formal do chefe pausa bot e cronometro ate o estagio dos jogadores', () => {
  assert.match(app, /!hasPendingBossChoices\(state\) && !isBossTurnActive\(state\)/);
  assert.match(app, /canPerformCommonGameAction\(state\) && !hasPendingBossChoices\(state\) && !isBossTurnActive\(state\)/);
  assert.match(app, /!canPerformCommonGameAction\(state\) \|\| isBossTurnActive\(state\) \|\| hasPendingBossChoices\(state\)/);
  assert.match(app, /botTurnController\.abort\(\)/);
  assert.match(app, /bossPresentationKey = ''/);
});

test('bot resolve escolha antes de agir e compra extra verifica antes de mutar', () => {
  const resolveIndex = bot.indexOf('await engine.resolvePendingBossChoice(botIndex)');
  const analysisIndex = bot.indexOf('const myScore =');
  assert.ok(resolveIndex >= 0 && resolveIndex < analysisIndex);
  assert.match(bot, /engine\.hasPendingBossChoice\(\)\) return/);
  const extras = app.match(/async function drawBossTurnExtras[\s\S]*?return cards;\s*\}/)?.[0] || '';
  assert.match(extras, /hasPendingBossChoices\(state\)[\s\S]*?return \[\]/);
  assert.ok(extras.indexOf('hasPendingBossChoices(state)') < extras.indexOf('consumeBossExtraDraw'));
  assert.doesNotMatch(extras, /return false/);
});

test('humano e bot validam descarte livre antes de mover cartas', () => {
  assert.match(app, /validateBossMeldPlay\(state, currentPlayer\(\)\.id, cards\)/);
  assert.match(app, /validateBossMeldPlay\(s, me\.id, cards\)\.allowed/);
  assert.match(app, /validateBossMeldPlay\(s, me\.id, selectedHandCards, s\.discard\.slice\(s\.discard\.length - pickupQuote\.count, -1\)\)/);
  assert.match(bot, /const moved = await engine\.executeMeld(?:New|Extend)[\s\S]*?madeMove = moved !== false/);
});

test('service worker inclui os novos módulos sem trocar sua versão', () => {
  assert.match(serviceWorker, /const CACHE_NAME = 'buraco-v\d+'/);
  assert.match(serviceWorker, /js\/boss\/boss-engine\.js/);
  assert.match(serviceWorker, /js\/deck\.js/);
  assert.match(serviceWorker, /js\/boss\/boss-presentation\.js/);
  assert.match(serviceWorker, /styles\/boss-mode\.css/);
  assert.match(serviceWorker, /assets\/images\/boss-banqueiro\.png/);
  assert.match(serviceWorker, /js\/boss\/bosses\/dominatrix\.js/);
  assert.match(serviceWorker, /assets\/images\/boss-dominadora\.png/);
  assert.match(serviceWorker, /styles\/boss\/banker\.css/);
  assert.match(serviceWorker, /styles\/boss\/matriarch\.css/);
  assert.match(serviceWorker, /js\/boss\/mechanics\/boss-mechanics-registry\.js/);
});

test('Matriarca integra motor, HUD, ameacas, bot e feedback sem reutilizar estados de outros chefes', () => {
  for (const ability of ['living_seed', 'hungry_root', 'restorative_dew', 'twin_vines', 'graft', 'discard_pollen', 'harvest', 'royal_bloom', 'emerald_cocoon', 'spring_crown']) {
    assert.match(matriarch, new RegExp(`['"]${ability}['"]`));
  }
  assert.match(html, /id="bossBloomFlowers"/);
  assert.match(engine, /applyBossMeldMechanics\(boss\.id/);
  assert.match(mechanicsRegistry, /matriarchBossMechanics/);
  assert.match(matriarchMechanics, /id: 'matriarca_esmeralda'/);
  assert.match(app, /boss-card-nature-seed/);
  assert.match(app, /boss-card-nature-pollen/);
  assert.match(matriarchUi, /rooted-by-matriarch/);
  assert.match(matriarchUi, /grafted-by-matriarch/);
  assert.match(matriarchUi, /matriarchBloomRemoved/);
  assert.match(bot, /getNaturePriorities/);
  assert.match(bot, /naturePriorities/);
});

test('tema da Matriarca mantem cartas e fundo estaticos, com retrato leve e movimento reduzido', () => {
  assert.match(matriarchCss, /body\[data-boss-id='matriarca_esmeralda'\] \.boss-hud/);
  assert.match(bossCss, /\.boss-bloom-flowers/);
  assert.match(bossCss, /\.boss-mode \.carta\.boss-card-nature-seed/);
  assert.match(bossCss, /\.boss-mode \.carta\.boss-card-nature-pollen/);
  assert.match(bossCss, /\.meld-line\.rooted-by-matriarch::before/);
  assert.match(matriarchCss, /matriarchPortraitBreathing/);
  assert.match(matriarchCss, /matriarchPortraitAura/);
  assert.match(matriarchCss, /matriarchPortraitPollen/);
  assert.match(matriarchCss, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?matriarca_esmeralda[\s\S]*?animation:\s*none\s*!important/);
  assert.match(cardsCss, /matriarca_esmeralda[^}]+animation:\s*none\s*!important/s);
  assert.match(gameCss, /matriarca_esmeralda[^}]+--table-light-animation:\s*none\s*!important/s);
  assert.match(gameCss, /matriarca_esmeralda[^}]+--table-flash-animation:\s*none\s*!important/s);
  assert.match(tableThemesCss, /matriarca_esmeralda[^}]+--table-light-animation:\s*none\s*!important/s);
});

test('marcador de Florescimento fica isolado dos outros chefes', () => {
  assert.match(matriarchUi, /const value = Number\(contribution\?\.matriarchBloomRemoved\) \|\| 0/);
  assert.match(matriarchUi, /type: 'bloom'/);
  assert.match(uiRegistry, /matriarchBossUi/);
  assert.doesNotMatch(app, /state\.boss\?\.id === 'matriarca_esmeralda'[^\n]*matriarchBloomRemoved/);
});


test('ajuda das habilidades usa interrogação compacta e popover flutuante sem alterar o layout', () => {
  assert.match(
    html,
    /class="boss-intent-instruction-row"[\s\S]*?<small id="bossIntentDescription"><\/small>[\s\S]*?<button id="bossIntentHelpButton" class="boss-intent-help-button"[^>]*>\?<\/button>/,
  );
  assert.match(bossCss, /\.boss-intent-help-button\s*\{[\s\S]*?all:\s*unset;[\s\S]*?width:\s*17px;[\s\S]*?height:\s*17px;/);
  assert.match(bossCss, /\.boss-intent-help-popover\s*\{[\s\S]*?position:\s*absolute;[\s\S]*?z-index:\s*180;/);
  assert.match(bossCss, /\.boss-intent-help-popover\[hidden\]\s*\{[\s\S]*?display:\s*none\s*!important;/);
  assert.match(app, /const insertionAnchor = anchor\.closest\?\.\('\.boss-intent-instruction-row'\) \|\| anchor;/);
});

test('modo Chefe usa a mesma base responsiva horizontal da mesa normal sem ficar preso em 1080px', () => {
  assert.match(tableThemesCss, /\.board-melds\s*\{[\s\S]*?width:\s*calc\(100% - 130px\);[\s\S]*?max-width:\s*1200px;/);
  assert.match(
    bossCss,
    /body\.boss-mode\s*\{[\s\S]*?--boss-stage-width:\s*min\(calc\(100% - 130px\),\s*1920px\);/,
  );
  assert.match(
    bossCss,
    /body\.boss-mode \.boss-hud,[\s\S]*?body\.boss-mode \.boss-daughter-strip,[\s\S]*?body\.boss-mode #gameSection \.board-melds\s*\{[\s\S]*?width:\s*var\(--boss-stage-width\);[\s\S]*?max-width:\s*none;/,
  );
  assert.match(
    bossCss,
    /@media \(max-width:\s*768px\), \(max-height:\s*600px\)[\s\S]*?--boss-stage-width:\s*98%;/,
  );
  assert.match(
    bossCss,
    /@media \(max-height:\s*600px\) and \(orientation:\s*landscape\)[\s\S]*?--boss-stage-width:\s*calc\(100% - 90px\);/,
  );
  assert.match(
    bossCss,
    /body\.boss-mode \.boss-daughter-strip\s*\{[\s\S]*?grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\);[\s\S]*?justify-content:\s*stretch;/,
  );
  assert.doesNotMatch(
    bossCss,
    /boss-daughter-strip[\s\S]{0,220}?minmax\(0,\s*360px\)/,
  );
  assert.match(neheleniaCss, /boss-nehelenia-attendant-card\[data-attendant='tiger'\][\s\S]*?grid-column:\s*1/);
  assert.match(neheleniaCss, /boss-nehelenia-attendant-card\[data-attendant='hawk'\][\s\S]*?grid-column:\s*2/);
  assert.match(neheleniaCss, /boss-nehelenia-attendant-card\[data-attendant='fish'\][\s\S]*?grid-column:\s*3/);
});

test('modo Chefe reserva o topo antes do HUD para status e Morto não sobreporem a batalha', () => {
  assert.match(tableThemesCss, /\.board-top\s*\{[\s\S]*?height:\s*50px;/);
  assert.match(tableThemesCss, /\.morto-area\s*\{[\s\S]*?height:\s*60px;/);
  assert.match(
    bossCss,
    /body\.boss-mode \.board-top\s*\{[\s\S]*?height:\s*auto;[\s\S]*?min-height:\s*80px;/,
  );
  assert.match(
    bossCss,
    /@media \(max-width:\s*768px\), \(max-height:\s*600px\)[\s\S]*?body\.boss-mode \.board-top\s*\{[\s\S]*?min-height:\s*60px;/,
  );
});
