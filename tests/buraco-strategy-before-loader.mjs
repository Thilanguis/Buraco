import{readFileSync}from'node:fs';import{registerHooks}from'node:module';
registerHooks({load(url,context,next){const name=url.endsWith('/js/boss/boss-bot-strategy.js')?'buraco-strategy-before.txt':url.endsWith('/boss-bot.js')?'buraco-class-before.txt':null;
return name?{format:'module',source:readFileSync(new URL('./fixtures/'+name,import.meta.url),'utf8'),shortCircuit:true}:next(url,context);}});
