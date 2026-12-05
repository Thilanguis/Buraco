# Imersão audiovisual dos seis chefes

Consulte a [auditoria de áudio e regressões](RELATORIO_AUDITORIA_IMERSAO_AUDIO.md) para a fila, o controle de volume, a investigação das 18 falhas e a validação com dois clientes no emulador.

Implementação e revisão local do [dossiê v2](Dossie_Imersao_Chefes_Buraco_v2.md), sobre a revisão `aaf8121`. A camada de apresentação usa eventos e estados do motor. O estado salvo, o resultado da partida e as decisões do BOT continuam independentes da apresentação.

## Confirmação, prioridades e alvos

- A confirmação registra os eventos. A fila aguarda uma renderização que inclua a atualização e só resolve os alvos no quadro seguinte. Resolvem-se separadamente retrato, subordinado, jogador, carta visível da própria mão, mão do parceiro, jogo, Lixo, Morto e medidores. Uma expulsão confirmada mantém seu zumbi disponível para a saída visual mesmo se o snapshot chegar depois da janela local de 900 ms. Se o alvo específico estiver ausente, a legenda continua disponível e o marcador visual é omitido.
- Eventos comuns têm intervalo de 15 segundos, limite de um por rodada e intervalo de três rodadas para a mesma reação. Importantes e críticos passam por esse limite. Acontecimentos simultâneos do mesmo tipo compartilham uma legenda e podem destacar cada alvo. Efeitos novos usam um canal por vez com prioridade para a reação mais importante. As falas já existentes de fase, filha, Renascimento e Especial conservam prioridade.
- A legenda dura de 2 a 4 segundos, de acordo com o texto. Os marcadores e as legendas deixam os controles clicáveis. As cenas terminais têm botão de pular e aceitam Escape. Movimento reduzido e modo leve apresentam a arte estática.
- A primeira leitura confirma a linha de base sem tocar eventos antigos. Os identificadores vistos continuam registrados no undo. Mudanças de partida e undo cancelam a apresentação e as reações já enfileiradas. As prévias têm instância, temporizadores, estado de frequência e reprodução próprios.

## Cenas e gatilhos

| Chefe | Sinais confirmados e apresentação |
| --- | --- |
| Banqueiro | Auditoria falha exige Dívida efetivamente aplicada. Também há sinais de garantia recolhida, Ágio, Limite de Crédito e Juros cobrados. A derrota usa retração do personagem, contrato rasgado, queda de moedas e carimbo de falência. |
| Dominadora | A desobediência usa a Dominação aplicada. A Coleira destaca a carta local visível ou a mão do jogador, inclusive os dois alvos da Coleira Dupla. A Posse e o rompimento usam o jogo correspondente. Na derrota, as correntes tensionam, os elos se soltam e o retrato inclina e recua. |
| Matriarca | Punições naturais exigem Flor ou, para o Pólen recolhido, cura efetiva. O Casulo rompe no medidor e a Raiz fortalecida usa o jogo correspondente. O Renascimento continua com sua apresentação existente. Na derrota definitiva, o quadro perde cor e vitalidade enquanto as folhas secas se desprendem. |
| Lady Dimitrescu | Marca Carmesim usa Sede aplicada. Caçada, Banquete e Enxame são atribuídos à filha correspondente quando o evento fornece sua origem. A queda da filha conserva a fala original e o sincronismo do ECG. A cinemática terminal usa a arte da fase atual e petrifica de baixo para cima antes da rachadura e das cinzas. |
| Nehelenia | A libertação da Prisão destaca o cooperador libertado. As liberações de capanga mostram o fim da influência. A risada das escolhas falsas segue o fluxo existente. A derrota divide a imagem original em seis fragmentos com recortes complementares e trajetórias diferentes. |
| Nemesis | A punição usa a Infecção efetiva de `nemesisObjective`, cujo cumprimento é um grau numérico e pode ser parcial. O lançamento anterior exigia um booleano e omitia essas reações. A entrada, expulsão com HP cheio, morte por novo `diedAt` e reanimação por aumento de `revivals` são distintas. A expulsão e o abate fazem o próprio Nemesis reagir. A reanimação devolve cor ao zumbi. O Surto Ômega usa a primeira ativação de sua intenção. Na derrota, o impacto antecede a queda e a fumaça fica dentro do quadro. |

## Áudio e laboratório

Abra **DevTools → Laboratório de chefes → Prévia de imersão**. Escolha **Cena e som**, **Só visual** ou **Só áudio**. As prévias incluem as falas originais de morte de filha, as duas transformações da Lady e o Renascimento. Em **Amostras de voz**, escolha chefe e frase e ajuste o volume da amostra. O laboratório local serve os MP3 de `.cache/boss-audio-sources/candidatas/` pelo mesmo servidor do jogo.

- O [manifesto](manifesto-audio-imersao-chefes.json) registra **24 efeitos integrados**. Os novos `repel-reaction.mp3` e `killed-reaction.mp3` usam, respectivamente, um rosnado de retirada e uma sequência de impacto, zumbi e rugido grave. As gravações anteriores foram preservadas. O material de origem usa a [licença de efeitos do Mixkit](https://mixkit.co/license/modal/sfxFree/).
- A normalização mede o PCM do MP3 final em mono a 44,1 kHz. Usa RMS ativo como referência de −22 dB para efeitos e −20 dB para as vozes candidatas, pico amostral de até −3 dBFS e ganho máximo de +12 dB. As duas novas sequências do Nemesis têm 830 ms e 1.370 ms.
- Há **25 amostras locais**. As 19 anteriores são do Banqueiro e da Dominadora. A Matriarca tem três candidatas `ff_siwis`, de base francesa, e a Nehelenia tem três `if_sara`, de base italiana. Ambas usam fonemas e texto em PT-BR, com dicção e atuação pendentes de escuta. Nenhuma candidata está ativa em partida. [Modelo Kokoro e vozes disponíveis](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md)
- O canal preparado para novas falas aceita volume independente e reduz a música em aproximadamente 5 dB durante a reprodução, com entrada de 150 ms e retorno de 330 ms. O ganho é restaurado ao terminar, falhar, mutar ou cancelar a fala. A escuta no laboratório usa seu próprio controle e não abaixa a música da partida.
- As fontes públicas consultadas para Lady Dimitrescu e S.T.A.R.S. não comprovaram permissão de redistribuição dos clipes de franquia. Os áudios originais do projeto e os efeitos licenciados continuam disponíveis. [Política da Capcom sobre conteúdo de jogos](https://press.capcom.com/Video-Policy)

## Verificação

O Edge exercitou as seis cenas em **1920×1080**, **1376×1032**, **1024×768** e **390×844**, com retratos decodificados, conferência das áreas visíveis, som, modo reduzido, skip e reprodução das amostras. Um teste adicional ligou a confirmação, o renderizador de combate e eventos canônicos de Invasão, morte da Cassandra e Ataque Final. Foram testados também âncoras de cartas locais e remotas, jogos, ausência de alvo, prioridade simultânea, isolamento da prévia, undo e modo leve. A regressão específica do HUD do Nemesis passou em cinco resoluções. A auditoria de áudio decodificou os 24 efeitos sem erros. As capturas locais estão em `.cache/devtools-free-control/` e `.cache/boss-immersion-v2/`.

Os testes do motor cobrem eventos canônicos de habilidade nos seis chefes, morte terminal por Ataque Final ou canastra, Renascimento antes de terminal, entrada/expulsão/cadáver/reanimação do Nemesis, duas instâncias cliente, hidratação, duplicação e undo. Foram comparadas 12 partidas BOT + BOT, com as sementes `410501–410506` pareadas com `aaf8121`. Os seis pares tiveram o mesmo baralho, decisões, turnos, HP, recursos e desfecho.

A suíte ampla apresentou **1.783 testes**, com **1.761 aprovados**, **4 pulados** e **18 falhas reproduzidas no HEAD anterior**. A rodada focada após o ajuste de expulsão tardia aprovou **122 testes**. As vozes sintéticas ainda aguardam avaliação auditiva humana. O teste de sincronização usa snapshots locais e instâncias de cliente isoladas. Uma sessão com dois jogadores pelo Firebase de produção permanece pendente.

## Arquivos desta revisão

- Interface e persistência dos efeitos no cache em `app.js`, `index.html`, `styles/boss/immersion.css` e `service-worker.js`.
- Catálogo e apresentação em `js/boss/ui/boss-immersion-cues.js`, `js/boss/ui/boss-reaction-presenter.js` e `js/boss/ui/nemesis-ui.js`.
- Mixagem, manifesto e clipes em `js/audio.js`, `js/audio-balance.js`, `docs/manifesto-audio-imersao-chefes.json` e `assets/sfx/boss-effects/nemesis/`.
- Testes em `tests/boss-immersion.test.mjs`, `tests/boss-immersion.browser.mjs`, `tests/audio-balance.test.mjs`, `tests/devtools-free-control-fixture.mjs` e `tests/devtools-free-control.browser.mjs`.
