// Frozen horizon policy immediately before the optimization requested 29/10.
// Production rules/deck/app are always loaded from the current workspace.
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
registerHooks({load(url,context,nextLoad){
  const file=url.endsWith('/js/boss/boss-bot-strategy.js')?'./fixtures/boss-cooperative-pre-optimization-strategy.txt'
    :url.endsWith('/boss-bot.js')?'./fixtures/boss-cooperative-pre-optimization-class.txt':null;
  return file ? {format:'module',source:readFileSync(new URL(file,import.meta.url),'utf8'),shortCircuit:true} : nextLoad(url,context);
}});
