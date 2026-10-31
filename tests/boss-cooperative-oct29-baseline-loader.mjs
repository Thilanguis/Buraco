// Reproduce the29/10 LoteA baseline without replacing workspace files.
// The strategy snapshot was compared with the user's Drive file. Other engine
// modules intentionally use the workspace; do not compare across rule changes.
import {readFileSync}from'node:fs';
import {execFileSync}from'node:child_process';
import {registerHooks}from'node:module';
registerHooks({load(url,context,nextLoad){
 if(url.endsWith('/js/boss/boss-bot-strategy.js'))return{format:'module',
  source:readFileSync(new URL('./fixtures/boss-cooperative-oct29-before.txt',import.meta.url),'utf8'),shortCircuit:true};
 if(url.endsWith('/boss-bot.js'))return{format:'module',
  source:execFileSync('git',['show','0295793:boss-bot.js'],{encoding:'utf8'}),shortCircuit:true};
 return nextLoad(url,context);
}});
