import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { buildBossAbilityHelp, buildBossActionPresentation } from '../js/boss/boss-presentation.js';
import { neheleniaDefinition } from '../js/boss/bosses/nehelenia.js';
import { matriarchBossPresentation } from '../js/boss/presentation/matriarch.js';
import { buildBossDebugScenario } from '../js/boss/boss-debug-scenarios.js';
import { beginBossTurn, advanceBossTurn, getBossNatureThreatSummaries } from '../js/boss/boss-engine.js';

function state(bossId, abilityId, payload = {}, { name = abilityId, description = 'DESCRICAO OFICIAL LONGA QUE NAO DEVE SER COPIADA', phase = 2, players = null } = {}) {
  return {
    players: players || [
      { id: 0, name: 'Biel', teamId: 0, hand: [] },
      { id: 1, name: 'BOT Luana', teamId: 0, hand: [] },
    ],
    boss: {
      id: bossId,
      phase,
      danger: 0,
      pendingChoices: [],
      currentIntent: { abilityId, name, description, announcedPhase: phase, payload },
    },
  };
}

test('Matriarca: texto de Pólen e Colheita coincide com cura aprovada sem alterar mecânica', () => {
  const pollen = state('matriarca_esmeralda', 'discard_pollen', {});
  assert.match(buildBossActionPresentation(pollen).consequence, /30 HP/);
  assert.match(JSON.stringify(matriarchBossPresentation.details({ gameState: pollen, intent: pollen.boss.currentIntent })), /30 HP/);
  const harvest = state('matriarca_esmeralda', 'harvest', { targetPlayerId: 0 });
  const help = buildBossAbilityHelp(harvest).text;
  assert.match(help, /0–7 não gera efeito/);
  assert.match(help, /8–10 cura 50 HP/);
  assert.match(help, /cura 80 HP/);
  const ranges = matriarchBossPresentation.rangeMeters({ gameState: harvest, intent: harvest.boss.currentIntent })[0].segments;
  assert.deepEqual(ranges.map(segment => segment.effect), ['sem efeito', 'cura 50 HP', '+1 Flor · cura 80 HP']);
  const sample = buildBossDebugScenario(null, { bossId: 'matriarca_esmeralda', abilityId: 'harvest', variant: 'failure', phase: 2 }).state;
  beginBossTurn(sample, { first: true, now: 1000, debug: true });
  for (let step = 0; step < 15 && sample.boss.bossFlow?.stage !== 'players'; step++) {
    advanceBossTurn(sample, Number(sample.boss.bossFlow?.endsAt || 1000) + 1);
  }
  assert.equal(sample.boss.bossFlow?.stage, 'players');
  const threat = getBossNatureThreatSummaries(sample).find(entry => entry.type === 'harvest');
  assert.ok(threat, 'Laboratório deve criar a ameaça real de Colheita');
  assert.match(threat.consequence, /cura 50 HP.*cura 80 HP/);
  assert.doesNotMatch(threat.consequence, /60 HP|100 HP/);
});

test('ajuda usa explicacao editorial e nao duplica a descricao oficial', () => {
  const game = state('dimitrescu', 'crimson_clot', { amount: 180 }, { name: 'Coágulo Carmesim' });
  const help = buildBossAbilityHelp(game);
  assert.ok(help);
  assert.equal(help.title, 'Coágulo Carmesim');
  assert.doesNotMatch(help.text, /DESCRICAO OFICIAL LONGA/);
  assert.match(help.text, /ataques atingem o Coágulo antes da Lady/i);
  assert.match(help.text, /Se sobrar proteção, metade vira cura/i);
});

test('ajuda detalhada cobre também regras curtas que escondem consequência importante', () => {
  assert.match(buildBossAbilityHelp(state('dimitrescu', 'crimson_brand', {}))?.text || '', /Cada carta não usada causa \+2 Sede/i);
  assert.match(buildBossAbilityHelp(state('banker', 'credit_block', {}))?.text || '', /ninguém pode recolher o Lixo/i);
  assert.match(buildBossAbilityHelp(state('matriarca_esmeralda', 'restorative_dew', {}))?.text || '', /cura prevista/i);
});

test('Vigilancia explica escopo sem poluir a mensagem principal', () => {
  const game = state('nehelenia', 'hawk_watch', { targetPlayerId: 0, meldIndex: 2 }, { name: 'Vigilância' });
  const action = buildBossActionPresentation(game);
  const help = buildBossAbilityHelp(game);
  assert.equal(action.instruction, 'Biel: não alimente o Jogo 3.');
  assert.equal(action.consequence, 'O parceiro pode jogar normalmente.');
  assert.ok(help);
  assert.match(help.text, /somente para Biel/i);
  assert.match(help.text, /durante esse turno/i);
});

test('Presa Marcada mostra ordem imediata e deixa persistencia para a ajuda', () => {
  const game = state('nehelenia', 'tiger_prey', { targetPlayerId: 1, meldIndex: 0 }, { name: 'Presa Marcada' });
  const action = buildBossActionPresentation(game);
  const help = buildBossAbilityHelp(game);
  assert.equal(action.instruction, 'BOT Luana: alimente primeiro o Jogo 1.');
  assert.match(action.consequence, /outros jogos bloqueados/i);
  assert.match(help.text, /parceiro continua livre/i);
  assert.match(help.text, /atravessa rodadas/i);
});

test('Guia da Nehelenia usa valores vigentes e preserva penalidade legada já anunciada', () => {
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const guide = app.slice(app.indexOf('const BOSS_GUIDE_OVERRIDES'), app.indexOf('function renderBossAbilityGuide'));
  const describe = vm.runInNewContext(`${guide}\nbossAbilityGuideDescription`);
  for (const [id, modern, legacy] of [
    ['mirrored_meld', 14, 18],
    ['follow_reflection', 12, 16],
    ['discard_mirror', 12, 16],
    ['eternal_nightmare', 20, 24],
  ]) {
    const ability = neheleniaDefinition.abilities.find(entry => entry.id === id);
    const game = state('nehelenia', id, { failureMirrorPoints: legacy }, { phase: 3 });
    assert.match(describe(ability, 3), new RegExp(`\\+${modern}\\b`));
    assert.match(describe(ability, 3, game.boss.currentIntent), new RegExp(`\\+${legacy}\\b`));
    assert.match(buildBossAbilityHelp(game).text, new RegExp(`\\b${legacy}\\b`));
  }
});

test('Controle Absoluto traduz Dominado para o que importa no turno', () => {
  const game = state('dominadora', 'absolute_control', { targetPlayerId: 0 }, { name: 'Controle Absoluto', phase: 3 });
  const action = buildBossActionPresentation(game);
  const help = buildBossAbilityHelp(game);
  assert.equal(action.instruction, 'Biel, no próximo turno, não pode recolher o Lixo nem criar jogos novos.');
  assert.equal(action.consequence, '+5 Dominação');
  assert.match(help.text, /comprar do Monte/i);
  assert.match(help.text, /alimentar jogos existentes/i);
});

test('Marca Carmesim fica curta na mesa e detalhada na ajuda', () => {
  const game = state('dimitrescu', 'crimson_brand', { marks: [] }, { name: 'Marca Carmesim', phase: 1 });
  const action = buildBossActionPresentation(game);
  assert.equal(action.instruction, 'Use cada carta marcada em um jogo antes do fim da rodada.');
  const help=buildBossAbilityHelp(game)?.text || '';
  assert.match(help, /Jogue as cartas marcadas até o fim da rodada/i);
  assert.match(help, /Descartar não vale; usar a carta evita sua punição/i);
});

test('Cofre recebe ajuda porque o termo tem regra propria', () => {
  const game = state('banker', 'fixed_interest', { holderPlayerId: 0, fullDebt: 12, guaranteedDebt: 5, interestStep: 2 }, { name: 'Juros Fixos', phase: 2 });
  const action = buildBossActionPresentation(game);
  const help = buildBossAbilityHelp(game);
  assert.equal(action.instruction, 'Biel, escolha pagar integralmente ou guardar uma carta no Cofre.');
  assert.match(help.text, /prende 1 carta/i);
  assert.match(help.text, /substitui a compra normal/i);
  assert.match(help.text, /obrigatório/i);
});
