import test from 'node:test';
import assert from 'node:assert/strict';
import { nemesisBossPresentation } from '../js/boss/presentation/nemesis.js';

 test('Surto Ômega informa duração, bônus atual e todas as faixas sem alterar a Infecção', () => {
  for (const [danger, expected] of [[0,2],[48,2],[50,4],[74,4],[75,6],[99,6]]) {
    const boss = { roundNumber: 23, danger, omegaBuff: { expiresRound: 24 }, combatEntities: [] };
    const view = nemesisBossPresentation.compactAction({gameState:{boss,players:[]},intent:{abilityId:'omega_outbreak',payload:{}}});
    assert.match(view.instruction,/rodada 24/);
    assert.ok(view.progress.includes('+'+expected+' Infecção'));
    assert.deepEqual(view.summaryRows.map(r=>r.value), ['+2 Infecção','+4 Infecção','+6 Infecção']);
    assert.equal(view.summaryRows.filter(r=>r.active).length,1);
    assert.equal(view.summaryRows.find(r=>r.active).value,'+'+expected+' Infecção');
    assert.match(view.instruction,/objetivos S\.T\.A\.R\.S\. ou de Tentáculos/);
    assert.match(view.consequence,/não causar dano ao Nemesis/);
    assert.equal(boss.danger,danger);
  }
});
