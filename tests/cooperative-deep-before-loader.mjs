import{readFileSync}from'node:fs';import{registerHooks}from'node:module';
registerHooks({load(url,context,nextLoad){const p=url.endsWith('/js/boss/boss-bot-strategy.js')?'./fixtures/cooperative-deep-before-strategy.txt':url.endsWith('/boss-bot.js')?'./fixtures/cooperative-deep-before-class.txt':null;
 return p?{format:'module',source:readFileSync(new URL(p,import.meta.url),'utf8'),shortCircuit:true}:nextLoad(url,context);}});
