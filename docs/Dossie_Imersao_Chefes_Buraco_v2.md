# Buraco — Dossiê de imersão dos seis chefes

**Especificação para Codex v2 · 4 de dezembro de 2026 · execução autônoma sem login**  
Projeto auditado: `D:\Sistemas DEV\Buraco` · HEAD observado: `aaf8121`.

## 1. Objetivo e limites

Adicionar personalidade audiovisual às punições, reações a acontecimentos importantes, perda de subordinados e derrota definitiva dos chefes. Preservar regras, BOTs, probabilidades, dano, recursos, fases, cartas, tempos de turno e resultados. Não fazer commit, push ou deploy. Não substituir as animações existentes nem criar auras permanentes genéricas. Não modificar os masters existentes. Fazer implementação incremental, com demonstrações no laboratório dos chefes. Áudios novos só entram após seleção, escuta e verificação de direitos; nenhuma compra ou serviço pago sem aprovação. Se um áudio não estiver disponível, apresentar animação e legenda, sem inventar um arquivo ou deixar referência quebrada.

## 2. Auditoria do sistema atual

| Chefe | Áudio registrado em `js/audio.js` | Lacuna |
|---|---|---|
| Banqueiro | `habilidade-banqueiro.mp3`; cofre abrindo/fechando; `fim-de-jogo-banqueiro.mp3` | Distinção entre punições, desespero e derrota do chefe |
| Dominadora | `habilidade-dominadora.mp3`; `fim-de-jogo-dominadora.mp3` | Ordens, restrições e libertação da Posse |
| Matriarca | `habilidade-matriarca.mp3`; `cura-matriarca.mp3`; `renascimento-matriarca.mp3`; `fim-de-jogo-matriarca.mp3` | Reações à destruição das proteções, punições e morte definitiva |
| Dimitrescu | `ganho-sangue-dimitresco.mp3`; `what-have-you-done-to-my-daughter.mp3`; `transformacao-dimitrescu-fase2.mp3`; `transformacao-dimitrescu-fase3.mp3` | Punição contextual, reações de desprezo, derrota definitiva |
| Nehelenia | `risada-nehelenia.mp3` em escolhas de reflexo erradas | Punições sem reflexo errado, perda dos capangas e morte cinematográfica |
| Nemesis | `ganho-infeccao-nemesis.mp3` | Vocalizações de ataque, perda de zumbi, morte e vitória |

- `app.js:syncBossResourceSounds`: deduplica eventos por partida/chefe/seed/actionId. Detecta aumento de Dívida, Dominação, Flor, Sede e Infecção. Há áudio específico para cura/renascimento da Matriarca, fases da Lady e morte das filhas. Não confundir aumento de recurso (inclusive passivo) com falha de objetivo.
- `app.js:playBossIntroSoundOnce`: reutiliza `resource` na introdução; não significa que existe fala própria de introdução. Nehelenia e Dimitrescu não têm `resource` no mapa de áudio auditado.
- `app.js:playNeheleniaWrongMirrorLaugh` e `resolveNeheleniaMirrorVisualChoiceOnce`/`resolveNeheleniaMirrorVisualChoice`: caminhos locais de risada; não adicionar a mesma risada pela fila geral sem deduplicação cruzada.
- `js/boss/boss-engine.js`: `bossDamage` já possui `reaction` textual em contribuição com dano de canastra a partir de Limpa, no máximo uma por rodada; `healReaction` também existe. Não acrescentar nova fala a toda carta/dano e não disparar voz só por valor nominal de canastra. Reações de dano são opcionais e de baixa prioridade.
- `app.js:renderBossHud`: já apresenta reações textuais temporárias (~2500 ms) em `#bossDamageReaction`. Reaproveitar texto existente quando adequado; não duplicar painéis.
- `app.js:presentBossResultAfterDeathFade`: aguarda impacto do Ataque Final e executa fade do retrato (1800 ms CSS, resultado após 1850 ms). `renderBossResult` mostra `finalSpeeches`; toca `BOSS_SFX[id].victory` apenas quando a equipe perde, se houver arquivo. `victory` nesse mapa significa vitória do chefe, não da equipe. Não confundir os dois sentidos.
- `js/boss/boss-combat.js`: HP zero de entidade `persistent` gera `corpse`; outras viram `dead`; `diedAt` identifica evento. `js/boss/mechanics/nemesis.js:resolveEntry`: entrada repelida gera `repelled`, HP permanece máximo, `transitionEventId` e `transitionAt` registram mudança. Não tratar repelido como morto. `styles/boss/nemesis.css` já tem saída de 700 ms e chegada de 550 ms; ampliar feedback, não duplicar saída.
- `js/boss/ui/cooperative-special-presentation.js`, `cooperative-special-audio.js` e `cooperative-special-assets.js`: arquitetura de apresentação e cancelamento reutilizável. Os especiais de Nemesis, Dimitrescu e Nehelenia representam Jill, Ada e Sailor Moon, não voz dos chefes.
- `js/audio-balance.js` é mapa central de ganho por arquivo, medido em PCM, RMS com gate, não LUFS. Scripts existentes `scripts/audit-game-audio.cjs` (leitura) e `scripts/measure-table-audio.cjs`. Preservar o método e validar as opções reais dos scripts antes de executar. Alvos observados: efeito -22 dB, música/intro -28 dB, cartas -30 dB; limite de ganho +12 dB, pico amostral -3 dBFS. Não normalizar novamente arquivos já medidos.

## 3. Direção geral

Prioridade: (1) morte definitiva cinematográfica, (2) perdas de subordinados, (3) punições com identidade sonora, (4) falas de fase/pressão e reversão, (5) vitória do chefe. Implementar por etapas e comparar antes/depois. Usar retratos locais; se o retrato panorâmico não servir para recorte, utilizar composição cinematográfica com imagem inteira, sem distorcer ou gerar novos assets obrigatoriamente.

### Níveis de apresentação

- Punição comum: som existente de recurso ou efeito físico curto, sem novo overlay.
- Punição relevante: som físico sincronizado ao alvo ou elemento afetado, possível fala curta, legenda discreta. Sem travar mesa.
- Evento raro: retrato ou elemento temático destacado por 0,8–1,5 s (perda de capanga, quebra de proteção, inversão de vantagem). Sem ocupar a tela inteira ou interromper ações.
- Resultado definitivo: aparição cinematográfica de 2,4–3,5 s, seguida da tela de resultado atual. Nunca executar para renascimento, fase ou derrota de subordinado.

## 4. Matriz de eventos e falas por chefe

As frases abaixo são roteiros originais, não citações oficiais nem MP3 já encontrados. Para personagens licenciados, preferir clipes autênticos autorizados com significado equivalente; não imitar/clonar a voz do intérprete sem permissão. Se o áudio encontrado disser outra coisa, ajustar a legenda à gravação real; não atribuir fala inventada ao ator. Para chefes originais, usar uma voz fixa por personagem, PT-BR, interpretação natural. IDs de habilidades abaixo são referências verificadas no código; Codex deve mapear os campos exatos do evento resolvido antes de conectar cada cue (não inferir falha pelo texto traduzido ou mero anúncio da habilidade).

### 4.1 Banqueiro (`banker`)

Voz: homem maduro, frio e polido, ritmo controlado; nenhuma caricatura exagerada. Identidade: papel, metal, moedas, contrato.

| Gatilho | Efeito / animação proposta | Fala original candidata | Chave sugerida |
|---|---|---|---|
| `suit_audit` falhou com Dívida efetiva | carimbo MULTA no painel, 0,55 s; manter ganho de Dívida | As contas não fecham. | audit_fail |
| `pledge` garantia efetivamente recolhida | manter voo de carta/cofre existente; voz após fechar, não repetir ruído | Toda dívida exige uma garantia. | collateral |
| `compound_interest` cobrança efetiva | número da dívida reage, som atual; voz rara | Os juros não esperam. | interest |
| `credit_limit` cobrança aplicada ou `discard_surcharge` retirada taxada | pequeno clique de caixa/carimbo; sem fala em toda carta | Ultrapassaram o limite. (somente limite) | credit_limit |
| Dívida alta, primeiro cruzamento de 80% | retrato fala, sem animação de fundo | Já posso preparar a execução do contrato. | danger_high |
| Dívida retorna a 55% ou menos após aviso, uma vez | reação breve | Uma renegociação? Interessante. | recovery |
| HP efetivo <=10%, sem resultado terminal | fala de desespero | Não aceito esse prejuízo! | low_hp |
| Vitória da equipe | retrato central; contrato se rasga e moedas caem; fade final | usar `finalSpeeches.victory`: Isto não estava previsto nos meus cálculos. | death |
| Derrota da equipe por dívida | contrato carimbado EXECUTADO; reutilizar áudio final existente | texto final existente | boss_win |

### 4.2 Dominadora (`dominadora`)

Voz: mulher adulta, firme, dominante, pausas precisas, sem gritar o tempo todo. Identidade: correntes e metal. Não adicionar conteúdo sexual explícito. Sem nova punição de gameplay.

| Gatilho | Efeito / animação proposta | Fala candidata | Chave |
|---|---|---|---|
| `forced_choice`, `iron_etiquette`, `exposure`, `final_order`: falha/desobediência confirmada | corrente curta no indicador do jogador punido, não toda mesa | Eu não pedi a sua opinião. | disobey |
| `collar`/`double_collar` aplicada de fato | pequeno clique de fecho no local da restrição | Agora, obedeçam. | collar |
| `possession` ativada | preservar selo atual, corrente se fecha uma vez | Isso agora me pertence. | possession |
| `possessionReleased` | corrente rompe sobre o jogo liberado; dano devolvido já existe | Eu não autorizei isso. | possession_break |
| `forced_swap` | manter voo/troca atual, sem duplicar som de carta | Eu decido o que fica com vocês. | swap |
| `absolute_control` aplicado | clique de trava na área afetada | Você só joga quando eu permito. | control |
| Perigo alto / cooperação reverte | usar a condição real de dominação por jogador, não barra global fictícia; proposta: primeiro completamente dominado (se não terminal), e posteriormente ambos livres desse estado | Um de vocês já aprendeu a obedecer. / Ainda não terminou. | danger_high / recovery |
| HP baixo | fala rara | Não confundam resistência com liberdade. | low_hp |
| Vitória da equipe | retrato central com correntes que se rompem; fragmentos metálicos saem do quadro | usar finalSpeeches.victory existente | death |
| Derrota da equipe por dominação | correntes se fecham em torno da moldura, não dos corpos; preservar áudio final | texto final existente | boss_win |

### 4.3 Matriarca Esmeralda (`matriarca_esmeralda`)

Voz: mulher serena, antiga e ameaçadora, reverberação leve; uma única identidade vocal. Sons orgânicos, folhas e madeira; sem névoa luminosa permanente.

| Gatilho | Efeito / animação proposta | Fala candidata | Chave |
|---|---|---|---|
| `living_seed`, `hungry_root`, `twin_vines`, `royal_bloom` falham e geram Flor real | manter áudio de Flor; um broto se abre no indicador, só se não duplicar animação existente | Mais uma vida para o meu jardim. | bloom |
| `graft`/`harvest`/`restorative_dew` cura realmente aplicada | manter cura, voz rara, sem declarar Flor se só houve cura | A floresta sempre recupera o que lhe pertence. (texto existente) | heal |
| `discard_pollen` recolhimento contaminado confirmado | esporos localizados no Lixo, áudio curto de sementes/folhas; respeitar movimento de cartas | Até o que descartam me alimenta. | pollen |
| Casulo quebra (`cocoonBroken`) | estalo vegetal na proteção, não repetir desaparecimento do escudo | Podem cortar as folhas. As raízes continuam. (texto existente) | cocoon_break |
| `spring_crown` ameaça falhou e raiz fortalecida foi criada | broto único junto à marca, sem antecipar se ameaça cancelada | Minhas raízes ainda os alcançarão. | crown_fail |
| Renascimento confirmado | manter animação/áudio existentes; voz opcional depois do efeito | A floresta não morre tão facilmente. | rebirth |
| Última Flor faltando / reversão | uma vez ao ficar a uma Flor do limite, sem terminal; depois recuar pelo menos duas Flores | Só falta uma. / O jardim ainda respira. | danger_high / recovery |
| HP baixo sem renascimento iminente/terminal | fala rara | Nem toda primavera é eterna. | low_hp |
| Morte definitiva | retrato perde cor, folhas secas se soltam e desaparecem em vento, sem renascimento; efeito 2,8 s | usar finalSpeeches.victory: Até a primavera... pode terminar. | death |
| Derrota da equipe por Flores | flores fecham o perímetro da cena, preservar som final | texto final existente | boss_win |

### 4.4 Lady Dimitrescu (`dimitrescu`)

Manter idioma inglês dos áudios originais atuais, legenda PT-BR opcional. Não criar clonagem do intérprete. Não mudar monitor cardíaco, retratos de fase, barra de sangue ou sincronização da fala das filhas. O monitor deve continuar com o comportamento atual, sem acelerar artificialmente em cada dano.

| Gatilho | Efeito / animação proposta | Direção de fala (não clipe confirmado) | Chave |
|---|---|---|---|
| `blood_tithe` Sede efetivamente cobrada | manter som de sangue e reação da barra, voz rara | desprezo/satisfação | tribute |
| `crimson_brand`, `cassandra_feast`, `bela_hunt` (confirmar ID), `daniela_swarm`: punição efetiva | destacar origem real (Lady ou filha), sem inventar quem falou; não repetir a transferência visual | reação de satisfação, não a fala de morte | punish |
| `red_wine` ou Coágulo convertido em cura efetiva | som de taça ou líquido, preservar animação atual | satisfação aristocrática | heal |
| Coágulo rompido (`bloodClotBroken`) | som curto de cristal/fluido rompendo junto ao escudo | irritação | clot_break |
| Morto amaldiçoado efetivamente recolhido | impacto breve no Morto, sem repetir voo | provocação | cursed_dead |
| Morte de Bela/Cassandra/Daniela | manter `daughterDeath`, retrato e ECG; não empilhar outro grito da Lady; avaliar variantes autênticas em etapa posterior | áudio existente | daughter_death (existente) |
| Fase 2/3 | preservar transformação e áudio atuais, prioridade alta | áudio existente | phase (existente) |
| Sede >=80, reversão <=55 / HP baixo | voz curta se não houver fase, filha morta ou fim da luta no mesmo lote | confiança / irritação / dor | danger_high / recovery / low_hp |
| Morte definitiva | usar retrato da fase atual, petrificação progressiva por máscara/textura cinza, trincas minerais se espalham, silhueta se desfaz em cinzas discretas; sem sangue adicional | grito de derrota autorizado selecionado do acervo; alternativa som mineral + legenda final existente | death |
| Derrota da equipe por Sede | cálice/linha de sangue alcança limite; voz de vitória se disponível | satisfação | boss_win |

### 4.5 Rainha Nehelenia (`nehelenia`)

Voz: régia, fria, teatral, leve cauda de eco. Manter idioma da risada original; se não houver fala original autorizada, usar voz nova licenciada sem imitação de dubladora, preferencialmente PT-BR. Alternativa inicial sem voz: risada e sons de vidro.

| Gatilho | Efeito / animação proposta | Fala candidata (original) | Chave |
|---|---|---|---|
| Reflexo errado (`false_image`, `dream_theft`, `discard_mirror`, `shattered_mirror`, `eternal_nightmare` e escolha de jogo) | preservar risada/espelho já animados; não reproduzir duas vezes | risada existente | wrong_mirror |
| `mirrored_meld`/`follow_reflection` falha, aumento efetivo | eco breve no espelho/indicador | Você realmente acredita no que viu? | illusion_fail |
| Aprisionamento confirmado | reflexo do alvo escurece por instante (sem mexer em retrato real); som de vidro fechado | Seu reflexo agora me pertence. | prison |
| Libertação de aliado/espelho rompido (`mirrorBroken` e evento de libertação confirmado) | vidro estilhaça localmente, preservar liberação de dano | Não! | mirror_break |
| Perda de Tiger's Eye, Hawk's Eye ou Fish Eye | vinheta do capanga desaparecendo pelo espelho, sem repetir morte se já existe; reação curta da rainha, opcional e rara | Inúteis... | minion_loss |
| Mundo do Espelho >=80% do máximo, reversão <=55% | voz, sem inventar unidade ou máximo | Logo não saberão o que é real. / Como ousam? | danger_high / recovery |
| HP baixo | voz de medo/disfarce | O meu mundo não pode desaparecer. | low_hp |
| Vitória da equipe | retrato central dentro de espelho único; rachadura passa pelo vidro; fragmentos se afastam e desaparecem, sem estroboscopia | finalSpeeches.victory existente, se houver gravação autorizada correspondente; senão legenda | death |
| Derrota da equipe | espelho sela o quadro; risada final somente se não acabou de tocar | texto final existente | boss_win |

### 4.6 Nemesis (`nemesis`)

Sem frases humanas inventadas. Identidade: rugidos, respiração monstruosa, impactos pesados e vocalização S.T.A.R.S. Não adicionar áudio repetitivo em todo incremento de Infecção. Sem novo buff visual permanente; preservar Surto Ômega e efeitos atuais.

| Gatilho | Efeito / animação proposta | Áudio candidato | Chave |
|---|---|---|---|
| `stars_hunt` ou `stars_extermination` anunciado, uma vez por intentId, se novo alvo confirmado | marcação existente; não reintroduzir animação da mira | S.T.A.R.S. (mesmo clipe pode servir a ambas, com cooldown) | stars |
| Falha confirmada de objetivo ofensivo que gerou Infecção | som de Infecção existente; opcional rosnado curto em falha importante | rosnado curto | punish |
| Tentáculo/impacto confirmado | efeito físico localizado no alvo, preservar marcações | impacto orgânico, rugido curto | strike |
| Horda: entidade passa a `entering` | manter entrada já existente; som curto de aproximação | gemido de zumbi, sem rugido extra obrigatório | minion_enter |
| Horda repelida: `entering -> repelled` | usar retirada de 700 ms já existente; acrescentar pequeno impacto no retrato do Nemesis (não no fundo), sem morte do zumbi | gemido breve recuando; Nemesis resmunga se não houver áudio prioritário | minion_repel |
| Zumbi abatido: `persistent -> corpse` ou `-> dead` por HP zero e `diedAt` novo | retrato do zumbi descolore, estado CORPO preservado quando reanimável; Nemesis reage com leve sacudida/impacto de 300 ms e rugido diferente do repelido | gemido de morte + rugido de irritação opcional | minion_killed |
| Reanimação confirmada (revivals incrementado + evento novo) | preservar corpo até início da reanimação; cor retorna de baixo para cima e zumbi se ergue no próprio quadro, sem alterar disponibilidade lógica | respiração reversa/gemido de retorno | minion_revive |
| Reforço de zumbi confirmado | destaque local da entidade; não confundir com entrada ou reanimação | vocalização curta, opcional | minion_buff |
| `omega_outbreak` ativado | manter aura Ômega existente; som único no início, sem repetir enquanto buff ativo | rugido de transformação | omega |
| Infecção cruza 80, reverte <=55 | rugido ameaçador / rosnado de frustração, uma vez cada, não terminal | clipes distintos | danger_high / recovery |
| HP baixo | respiração de esforço ou rosnado curto (opcional) | esforço | low_hp |
| Vitória da equipe | retrato central, impacto grave, rugido terminal, silhueta perde cor e cai/desaparece por trás de fumaça escura localizada; sem explosão que cubra toda mesa | rugido final + queda | death |
| Derrota da equipe por Infecção | barreira de contaminação no quadro cinematográfico, não nova infecção visual na mesa inteira | rugido de vitória | boss_win |

**Detalhe importante do Nemesis:** a expulsão de um zumbi é diferente de matar um zumbi. Não usar `hp === 0` sozinho nem emitir morte quando se cancela a entrada; `resolveEntry` define repelido com HP máximo. Dedupe pela transição/identidade do evento, não só pelo ID do zumbi, pois ele pode retornar. Se vários zumbis forem abatidos no mesmo lote, reproduzir gemidos curtos sequenciais ou um só áudio coletivo; no máximo uma reação do Nemesis. Manter cadáver reanimável e estado final exatamente como o motor define. Aplicar a mesma disciplina aos capangas da Nehelenia e preservar a sequência existente da Lady e suas filhas.

## 5. Cinemática de morte — especificação comum

1. Gatilho único: resultado definitivo `state.finished && boss.result?.victory`, após o dano terminal/ataque final já confirmado. Não usar apenas HP zero. Não disparar na hidratação de partida já terminada, em rollback, replay ou re-render. Se a Matriarca renascer, não disparar. Se a equipe perder, usar fluxo separado.
2. Aguardar o impacto final existente; interromper ou finalizar feedback cosmético obsoleto. Resultado de combate e persistência continuam normais; UI pode adiar apenas a exibição do modal final, sem mudar servidor/estado.
3. 0–350 ms: impacto grave breve e foco no retrato atual. 350–850 ms: retrato ampliado num quadro central (não esticar imagem). Mesa visível ao fundo com escurecimento discreto da camada de apresentação, não mudar estilo do HUD. 850–2100 ms: reação terminal/efeito próprio. 2100–2900 ms: dissipação e passagem para o resultado. Se áudio mais longo, limitar total a 3500 ms e escolher recorte compatível, sem acelerar fala artificialmente. Evitar múltiplos flashes e tremores de tela inteira. Legenda acompanha o áudio de fato escolhido.
4. Integrar à função `presentBossResultAfterDeathFade`, substituindo o atraso visual apenas quando novo presenter disponível; não encadear 1,85 s antigos + 3,5 s novos. Fallback: fade atual. Usar `buildBossFinalPresentation` para retrato e texto, considerando fase da Lady.
5. Cancelamento idempotente por partida/sessão, rematch, navegação, undo aplicável e troca de tela. Sem timers órfãos. `prefers-reduced-motion`/`game-performance-lite`: quadro estático com fade curto e legenda (som respeita configurações). Opção de pular a apresentação por clique/tecla, sem impedir ações de resultado. Timeout absoluto e fallback se asset não carregar.
6. Vitória da equipe sempre termina na tela atual de vitória com estatísticas corretas. Vitória do chefe usa `result.victory === false`; preservar áudios e tratamento `specialDefeatReasons`, sem duplicar overlay ou som final. Se derrota da equipe por outro motivo, não encenar mecânica que não ocorreu.

## 6. Áudios — execução autônoma, sem login, sem pagamento

**Regra obrigatória do proprietário:** o Codex é responsável por localizar, baixar, selecionar, recortar, converter, produzir, normalizar e integrar todos os áudios viáveis. Não encaminhar o usuário a site, cadastro, assinatura, API com chave, upload manual ou escolha rotineira de clipe. Esta seção substitui as sugestões anteriores de ElevenLabs e Freesound com login. Não bloquear o restante da implementação por uma fonte indisponível. Não contornar restrições de acesso, nem confundir download público com licença de distribuição.

### A. Vozes existentes / acervos

Teste HTTP HEAD executado no computador Gabriel-DESKTOP em 04/12/2026, sem credenciais. HTTP 200 e MIME de áudio indicam disponibilidade no teste, não qualidade, licença ou validação de todo o binário.

| Candidato | URL direta ou página | Estado |
|---|---|---|
| Alcina Dimitrescu (coletânea) | https://five.sh/files/games/resident-evil-village/Audio/alcina-dimitrescu-voice-sounds.mp3 | HTTP 200 audio/mpeg |
| Filhas (coletânea, opcional; não substituir fala já existente) | https://five.sh/files/games/resident-evil-village/Audio/dimitresku-daughters-voice-sounds.mp3 | HTTP 200 audio/mpeg |
| Lady — Stupid Man Thing | https://www.myinstants.com/media/sounds/stupid-man-thing.mp3 | HTTP 200 audio/mpeg; confirmar conteúdo e licença |
| Nemesis — 244 WAV, remake | https://sounds.spriters-resource.com/media/assets/461/475788.zip?updated=1756722324 | HTTP 403 no PC; NÃO depender deste ZIP. Página de referência: https://sounds.spriters-resource.com/pc_computer/residentevil3remake/asset/475788/ |
| S.T.A.R.S. remake | https://www.101soundboards.com/sounds/24360518-nemesis-stars-resident-evil-3-remake | Página retornou URL temporária assinada, mas HEAD do áudio retornou 403; não tratar como download confirmado. Se GET público normal falhar, abandonar fonte. |
| Nehelenia | assets/sfx/risada-nehelenia.mp3 | Reutilizar arquivo local. Não repetir risada em cada evento. |

Acervos de terceiros de franquias são candidatos para análise: não há autorização de distribuição confirmada. Se a licença ou a autorização necessária não puder ser estabelecida, preservar os áudios já existentes, não incorporar o material externo ao jogo, usar efeitos licenciados ou falas próprias sem imitar o ator original. Não usar a frase de um clipe para evento diferente do significado real. Preferir vocais curtos sem música ou vozes de outros personagens. Não usar uma URL externa no runtime.

### B. Efeitos sonoros licenciados — arquivos diretos, sem login

Fonte Mixkit: https://mixkit.co/license/modal/sfxFree/ (licença gratuita de efeitos sonoros, inclui uso em jogos, sujeita aos termos; não redistribuir como coleção de sons). URLs extraídas do botão oficial de download; todos os 14 WAV abaixo retornaram HTTP 200 audio/wav no HEAD executado no computador. São candidatos identificados pelo título, não foram escutados nem baixados integralmente nesta auditoria.

| Uso proposto | Título original | URL de download |
|---|---|---|
| Nemesis — irritação / Horda | Aggressive beast roar | https://assets.mixkit.co/active_storage/sfx/13/13.wav |
| Nemesis — derrota/Ômega (selecionar trechos distintos) | Giant monster roar | https://assets.mixkit.co/active_storage/sfx/1972/1972.wav |
| Zumbi — abatimento ou entrada, conforme audição | Zombie monster growl | https://assets.mixkit.co/active_storage/sfx/1973/1973.wav |
| Nemesis — repelido | Monster growl | https://assets.mixkit.co/active_storage/sfx/1966/1966.wav |
| Zumbi — despertar | Single zombie breath | https://assets.mixkit.co/active_storage/sfx/2233/2233.wav |
| Nehelenia — fragmentação do espelho | Glass break with hammer thud | https://assets.mixkit.co/active_storage/sfx/759/759.wav |
| Banqueiro — moedas | Coins handling | https://assets.mixkit.co/active_storage/sfx/1939/1939.wav |
| Matriarca — folhas na morte | Dry leaves rustling | https://assets.mixkit.co/active_storage/sfx/2430/2430.wav |
| Dominadora — impacto metálico, não é som literal de corrente | Metal hammer hit | https://assets.mixkit.co/active_storage/sfx/833/833.wav |
| Impacto terminal (opcional, não reutilizar em tudo) | Heavy electric shockwave impact | https://assets.mixkit.co/active_storage/sfx/2599/2599.wav |
| Banqueiro — contrato cortado (candidato) | Paper quick slice | https://assets.mixkit.co/active_storage/sfx/2384/2384.wav |
| Banqueiro — contrato cortado (alternativa) | Scissors cutting paper | https://assets.mixkit.co/active_storage/sfx/2378/2378.wav |
| Banqueiro — formalização | Signing on a paper | https://assets.mixkit.co/active_storage/sfx/2368/2368.wav |
| Banqueiro — amassar contrato | Quick paper crumple sound | https://assets.mixkit.co/active_storage/sfx/2996/2996.wav |

Páginas de proveniência: https://mixkit.co/free-sound-effects/monster/ ; https://mixkit.co/free-sound-effects/glass/ ; https://mixkit.co/free-sound-effects/coin/ ; https://mixkit.co/free-sound-effects/forest/ ; https://mixkit.co/free-sound-effects/metal/ ; https://mixkit.co/free-sound-effects/impact/ ; https://mixkit.co/free-sound-effects/paper/ . Para corrente, cristal/pedra e galhos, buscar outros candidatos públicos e registrar link direto e licença, ou adaptar efeitos licenciados se a audição justificar. Não chamar pancada metálica de corrente quebrando se não for reconhecível. Para os rugidos, distinguir claramente o som genérico licenciado de um áudio oficial do Nemesis.

### C. Vozes novas — gerar localmente, sem conta

Preferência para atuação expressiva: Qwen3-TTS, execução local, código/modelo público Apache 2.0, idioma Portuguese, instrução de prosódia.
- https://github.com/QwenLM/Qwen3-TTS
- https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign (página HTTP 200 no PC; pesos ainda não baixados)
- https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-Base (consistência com referência sintética própria)
- alternativa mais leve: https://huggingface.co/Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice (falantes predefinidos; confirmar naturalidade do PT-BR)
- alternativa leve offline: https://huggingface.co/hexgrad/Kokoro-82M ; perfis PT-BR pf_dora, pm_alex, pm_santa. Uma única voz feminina não garante distinção entre personagens; não forçar duas mulheres com a mesma voz sem validação.
- Piper local https://github.com/OHF-Voice/piper1-gpl ; perfil masculino faber https://huggingface.co/rhasspy/piper-voices/tree/main/pt/pt_BR/faber/medium ; verificar licença por modelo e dependência, não usar modelos restritos para distribuição.

Codex: verificar Python verdadeiro (Get-Command encontrou apenas alias WindowsApps no teste), CUDA, versão do driver e GPU. Não assumir ambiente pronto. Criar venv/cache isolado de produção de áudio, sem modificar dependências runtime do jogo. Instalar somente ferramentas públicas necessárias, sem credenciais, sem serviços pagos e sem executar scripts remotos desconhecidos. Testar qwen-tts conforme documentação oficial, com atenção SDPA se FlashAttention não estiver disponível no Windows. Se o ambiente/modelo não funcionar, usar alternativa local; não pedir login nem substituir por voz robótica sem qualidade.

Fluxo recomendado: gerar uma referência sintética ORIGINAL por personagem com VoiceDesign, usando português brasileiro; usar a referência própria e transcrição no Base com create_voice_clone_prompt para manter identidade nas frases. Não clonar vozes de atores, personagens licenciados nem pessoas reais. Criar um timbre masculino grave elegante (Banqueiro), feminino firme e imperioso (Dominadora), feminino sereno e sobrenatural (Matriarca); Nehelenia pode receber voz original distinta apenas se coerente com risada, mantendo opção sem fala. Testar 2–3 amostras por voz; selecionar com critérios de dicção, ausência de artefatos, emoção, consistência. Se não houver capacidade de escuta/avaliação semântica, registrar clipes como candidatos e não alegar aprovação auditiva. Não exigir aprovação manual de cada frase: escolher o melhor viável e apresentar lote no laboratório para validação final. Não produzir vozes novas da Lady com clonagem do áudio original; priorizar clipes autorizados ou reação física.

Usar roteiros, gatilhos e IDs das matrizes das seções anteriores. Primeiro conjunto: morte, duas punições, quebra de proteção/Posse, pressão/fase para cada chefe original; Nemesis com vocalizações distintas para repelido, abatido, reanimado e terminal; Lady com reação contextual adicional somente se material utilizável; Nehelenia com vidro e risada preservada.

### D. Procedimento obrigatório de aquisição e entrega

1. Usar download HTTP público normal, por exemplo curl.exe -fL --retry 2 --connect-timeout 10 --max-time 120 -o arquivo.part URL. Não gravar diretamente em assets. Validar status, tamanho, MIME/magic bytes, decodificação, duração e hash; rejeitar HTML, erro 403/404, arquivos vazios ou corrompidos. Renomear .part só após validação. Não contornar autenticação, captcha ou paywall.
2. Cache bruto separado (.cache/boss-audio-sources), preservar originais. Recortar por tempo real, remover silêncio excessivo, aplicar fade breve. Converter WAV a MP3 com FFmpeg disponível ou pacote Python local imageio-ffmpeg em ambiente isolado; ffmpeg não apareceu no PATH no teste. Não registrar WAV como MP3 nem usar áudio remoto em runtime.
3. Registrar apenas clipes finais reais em assets/sfx/boss-voices/<bossId>/<cue>.mp3 ou assets/sfx/boss-effects/<bossId>/<cue>.mp3. Manifesto: sourceUrl, sourcePage, license, author, language, transcript, durationMs, sha256, status, path, originalOrDerived, trimStart/End, gain. Documentar licenças e fontes; não afirmar que arquivo externo de franquia está licenciado sem evidência.
4. Aplicar normalização e testes da seção 7 ao MP3 final decodificado. Preservar masters. Comparar mixagem e prioridades. Não criar nenhum Audio() apontando a arquivo ausente.
5. Se fonte bloqueada ou licença/qualidade insuficiente, selecionar alternativa gratuita licenciada, reutilizar asset local adequado, ou deixar fallback visual/legenda. Não devolver ao usuário uma lista de downloads para fazer. Completar tudo o que for possível autonomamente; relatar apenas bloqueios reais.
6. Entregar o jogo local funcional, lista de arquivos e prévias no laboratório. Nenhum commit, push, deploy ou compra.

## 7. Especificação técnica de áudio e eventos

- Implementar `boss-reaction-presenter` / registro de cues separado por chefe, no padrão de isolamento do projeto. Usar eventos autoritativos confirmados, `actionId`, `intentId` e transições reais; estado cosmético local e cancelável. Não acrescentar RNG ao motor nem consumir o PRNG de cartas/BOTs. Evitar depender de `Date.now()` para decidir gameplay; relógio local só para apresentação/cooldown. Não modificar regras, estado persistente ou rede salvo necessidade documentada de campo puramente informativo e compatível.
- Evento de aumento de recurso não implica necessariamente erro. Resolver `appliedDangerDelta`, `bloomApplied`, `healApplied`, `exposureSuccess`, campos do evento/objetivo e transições de entidade conforme implementação real. Não interpretar texto da interface. Não inventar um `success` genérico que os seis chefes não usam.
- Dedupe por partida + chefe + evento + família de cue; registrar eventos já presentes ao abrir/reconectar, sem tocar passado. Usar transição `diedAt`/`transitionEventId`/revivals para entidade. Não bloquear o motor por espera de áudio.
- Prioridade: resultado definitivo > fase/morte da filha/renascimento/especial já existentes (respeitar ordem atual e não cortar a fala da filha) > perda de subordinado/quebra rara > punição > pressão/desespero > reação de dano comum. Em eventos simultâneos, escolher uma fala; efeitos físicos curtos podem acompanhar sem sobrepor fala principal. Se fim de partida durante fala não terminal, cancelar/fade e prosseguir. Não atrasar resultado esperando MP3 indefinidamente.
- Proposta inicial: no máximo 1 fala contextual por rodada e intervalo global de 12–18 s (começar com 15 s); repetir mesma cue no mínimo após 3 rodadas. Morte, vitória e transições críticas existentes não ficam bloqueadas pelo cooldown comum. Sem fila de falas antigas acumuladas; descartar contexto obsoleto. Voz de dano opcional apenas quando evento existente relevante e não houver prioridade maior. Não incentivar sons de dor exagerados em todo dano.
- Estado de pressão: cruzar de baixo para >=80% do limite real, uma vez; reversão <=55% depois do aviso, uma vez. Matriarca usa uma Flor faltando e redução de duas; Dominadora usa estados reais de cada jogador. HP baixo: <=10%, apenas vivo, uma vez, suprimir se terminal/renascimento ou fase simultânea. Valores são proposta de apresentação, não regras.
- Ajustar `js/audio-balance.js` pelo método central já usado. Começar com efeito -22 dB RMS ativo, voz proposta -20 dB RMS ativo (validar metodologia central; não chamar LUFS), música -28 dB, carta -30 dB. Limite pico individual -3 dBFS, máximo ganho +12 dB; medir soma real de canais para evitar clipping, não confiar apenas no pico por arquivo. Se necessário reduzir camadas ou usar ganho mestre/limitador apropriado, sem mexer em masters. Comparar voz vs som atual em partida real. Medir duração, silêncio inicial/final, picos, hashes e ganho. Se converter WAV/OGG para MP3, medir arquivo final decodificado, não o original. Proposta de formato: MP3 mono 44,1/48 kHz 128–160 kbps para fala, estéreo somente quando necessário; preservar original.
- Ducking temporário de música durante fala (~4–6 dB, ataque 100–180 ms, retorno 250–400 ms), sujeito a ouvir; restaurar ganho exato quando terminar, falhar, mutar, trocar partida ou cancelar. Não aplicar ganho duas vezes. Não alterar volume global salvo via controles existentes. Manter áudio espacial/eco leve, evitar fala ininteligível e extremos de panorama. Priorizar voz sobre efeitos de recurso sem eliminar feedback informativo. Não tocar música/áudio se mutado ou não desbloqueado.
- Configuração proposta: Vozes dos chefes (desligado/essencial/equilibrado/imersivo), padrão equilibrado; só adicionar se compatível com configuração existente. Essencial: fase/fim/perda rara; equilibrado: punições relevantes + pressão; imersivo: mais contextos com cooldown; desligado: novos diálogos não tocam, preservar SFX e atuais configurações. Definir explicitamente se as falas existentes da Lady entram no toggle; recomendação preservar comportamento atual até migração aprovada. Legendas independentes, usar UI existente quando possível. Não misturar botão de voz com mute geral.

## 8. Testes e entrega ao Codex

### Fase 1 — estrutura e protótipo

1. Inspecionar `git status`, preservar alterações locais. Registrar HEAD atual e identificar novos eventos/campos conforme fontes. Criar tabela real cue → evento/predicado → asset/estado → prioridade. Não editar motor para implementar cosmética se sinais suficientes existem.
2. Prototipar mortes de Nehelenia e Nemesis com assets locais, efeitos licenciados disponíveis ou fallback silencioso. Mostrar captura/vídeo no laboratório antes de expandir; testar resultado terminal real, não apenas HP zero.
3. Aplicar aos seis chefes, tratar Matriarca com renascimento e Lady com retrato da fase atual. Implementar perdas de subordinados, começando por repelido/abatido/reanimado do Nemesis. Testar Nehelenia separadamente.
4. Adicionar falas após seleção real, com manifesto. Rodar auditoria central de áudio, apresentar comparação de ganho/duração/pico, conferir por escuta humana. Adicionar apresentação de vitória do chefe depois de aprovar derrota definitiva. Sem arquivos fantasmas nem links remotos em runtime.

### Matriz mínima de aceitação

- Cada um dos seis: morte final por dano de canastra e Ataque Final quando possível; vitória do chefe por condição real; HP baixo; punição real vs sucesso, restrição sem aumento de recurso e aumento passivo; não tocar frase de falha em sucesso.
- Matriarca: morte com renascimento disponível não dispara cinemática terminal; segunda morte definitiva dispara uma vez. Cura + Flor não duplica sons existentes.
- Nemesis: entrada, repelido com HP máximo, abatido com cadáver, reanimação, novo abatimento; perda simultânea de dois; sem animar falsa morte após refresh. Horda falha mantém zumbi, não tocar retirada. Ômega termina como hoje.
- Lady: morte de cada filha, duas juntas, áudio bloqueado e mute; BPM sobe conforme comportamento existente; fase e morte simultâneas; retrato final correto. Nehelenia: escolhas erradas nos dois caminhos, sem risada duplicada; capanga perdido vs retirado; vidro com sincronização.
- Multiplayer e BOT: eventos novos reproduzidos uma vez por cliente; reconexão, carregamento de partida finalizada, re-render, undo, rematch, troca de modo, cancelamento, timeout e asset faltante; nenhuma alteração da sequência do jogo ou do resultado. Respeitar movimento reduzido, performance-lite, som desabilitado. Não criar listeners/timers órfãos nem bloquear turnos.
- Browser nas resoluções 1920×1080, 1376×1032, 1024×768, 390×844; legibilidade, cliques, foco, modal de resultado, overlay não interceptando mesa em reações não terminais. Conferir ausência de cortes/estiramento do retrato. Teste com áudio e sem áudio. Sem flash repetitivo.
- Rodar testes relevantes de `boss-isolation-architecture`, `boss-engine`, `boss-special`, `dimitrescu-castle`, Nemesis/Nehelenia e browser de apresentação existentes, além dos novos testes. `git diff --check`. Comparar simulação pareada antes/depois com mesmas sementes (resultado, HP, perigo, turnos e decisões idênticos); não confundir alteração de ganho de áudio com balanceamento de dificuldade.
- Entregar relatório por chefe: o que já existia, alterações, novos assets reais, links/licenças, valores medidos, testes e limitações. Separar itens pendentes de áudio e propostas de UI ainda não implementadas. Não publicar ou commitar.

## 9. Pedido de execução para Codex

Leia integralmente este dossiê. A seção 6 v2 é obrigatória: execute pessoalmente a aquisição, geração local e integração de áudios sem login, pagamentos ou intervenção manual do usuário. Se uma fonte falhar, tente alternativa pública licenciada e continue o restante. Faça inventário dos eventos e áudios atuais antes de editar. Preserve todo comportamento existente e as alterações locais. Implemente em etapas: primeiro estrutura cosmética e morte definitiva, depois perdas de subordinados, depois punições e reações, finalmente vitória do chefe. Use as definições de cada chefe e a arquitetura de especiais como referência, sem duplicar efeitos, sem alterar as regras ou o BOT. Não introduza arquivos de som não obtidos/validados. Se clipe estiver pendente, entregue fallback visual/legenda e registre o arquivo faltante no manifesto. Balanceie os sons novos com o pipeline já existente, mantendo o áudio das filhas e a sincronização do ECG da Lady. Execute testes unitários e de navegador, além de comparação pareada de regras. Entregue relatório real de implementação e pendências. Não faça commit, push ou deploy.

## 10. Estado deste dossiê

Auditoria de código realizada no computador autorizado. As propostas, limiares de apresentação, durações, prioridades, roteiros e nomes de novos arquivos são sugestões de implementação, não funcionalidades já presentes. Não foram modificados arquivos do jogo nesta auditoria. Não foram baixados nem escutados os acervos externos e não foi confirmada autorização para distribuir vozes originais das franquias. A fonte de vozes adicionais da Nehelenia permanece pendente. Verificar mapeamento exato dos eventos de capangas da Nehelenia e de certas habilidades antes da implementação. O usuário não deve fazer downloads, criar contas nem aprovar clipes individualmente para desbloquear a execução. Nesta revisão foram testadas URLs via HTTP HEAD no PC, sem baixar/escutar os binários. A geração local de voz ainda não foi executada. Nenhuma ferramenta paga foi acionada.