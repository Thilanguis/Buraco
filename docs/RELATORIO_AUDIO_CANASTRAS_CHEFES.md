# Áudio das canastras e reações de dano

## Duplicação e fim de partida

O rastreio instrumentou `HTMLMediaElement.play()` e os eventos nativos `playing` e `ended` no Edge. Cada registro contém arquivo, tempo monotônico, comando ou evento de combate e pilha de chamadas. O teste usa os comandos reais do DevTools e os trechos de reprodução da aplicação, com estado e arquivos servidos localmente.

No primeiro clique da Limpa, `unlockAudio()` fazia cinco chamadas de Limpa quase simultâneas, para os perfis padrão, Resident, Lunar e WWE. Resident aparecia duas vezes porque Dimitrescu usa a mesma instância. No perfil Dimitrescu, as cinco chamadas chegaram a `playing`. O caminho de renderização, medido separadamente, não repetia a mesma conquista em quatro renderizações consecutivas. A correção usa o gesto para ativar o contexto de áudio sem tocar os MP3. O histórico de conquistas por partida evita repetir um arquivo se um snapshot intermediário esconde temporariamente o jogo e a versão seguinte o restaura.

A análise PCM dos quatro arquivos de Limpa encontrou durações de 1,272 a 4,440 segundos e correlação máxima de 0,127 a 0,262 entre janelas de 200 ms separadas. Esse teste não apontou uma cópia exata de trecho sustentado como causa da repetição reproduzida no navegador. Os arquivos originais de canastra foram preservados.

`fim` agora resolve para `assets/sfx/fim-de-jogo.mp3`. A função de encerramento convencional emite no máximo uma vez por partida, a partir da confirmação local ou do snapshot confirmado. Uma partida já encerrada ao carregar apenas estabelece a referência para deduplicação. Modos Chefe silenciam esse caminho genérico e conservam a sequência própria de resultado.

## Reações dos seis chefes

| Chefe | Real | Ás-a-Ás |
| --- | --- | --- |
| Banqueiro | Fôlego abrupto de indignação | Vocal mais grave de dor e perda de compostura |
| Dominadora | Exclamação curta de raiva | Grito mais longo com timbre rebaixado |
| Matriarca Esmeralda | Suspiro sobrenatural com eco curto | Grito espectral mais longo, com duas reflexões |
| Lady Dimitrescu | Exclamação de dor com timbre grave | Vocalização diferente, mais longa e grave |
| Rainha Nehelenia | Suspiro com reverberação | Reação mais alta em tom e com cauda mais longa |
| Nemesis | Rosnado curto e grave | Rugido distinto, sustentado |

São 12 efeitos vocais não verbais derivados de WAVs públicos. O [manifesto](manifesto-audio-imersao-chefes.json) registra fontes, filtros, recortes, hashes e ganhos. O Edge decodificou todos. As durações dos MP3 finais ficaram entre 0,77 e 1,40 segundo. A avaliação foi técnica, sem aprovação humana de interpretação vocal. [Licença de efeitos sonoros do Mixkit](https://mixkit.co/license/modal/sfxFree/)

A reação exige um evento canônico de evolução ou formação de Real ou Ás-a-Ás com bônus incremental, alvo principal e dano efetivo. Cartas comuns, Suja e Limpa usam somente o feedback já existente. Dano totalmente absorvido, golpe em subordinado, Renascimento e dano letal não disparam a vocalização de ferimento principal. Permanecem as reações próprias dos zumbis, a fala das filhas e o ECG. O painel antigo ainda exibe a reação de cura. A escolha determinística das provocações gravadas no motor foi preservada para manter a trajetória da partida e os saves.

O impacto existente continua durante a conquista. A nova reação aguarda `ended`, `pause` ou `error` no áudio da canastra e inicia o destaque no evento `playing` da vocalização. Se o arquivo de conquista travar, após oito segundos fica apenas o visual da reação. A cinemática letal aguarda a conquista dentro da mesma janela, com o momento de impacto interno preservado. A maior Ás-a-Ás medida, Resident, durou 6,609 segundos. A espera é exclusivamente cosmética e não bloqueia transações. No Laboratório, **Dano de Canastra Real** e **Dano de Canastra Ás-a-Ás** estão disponíveis para cada chefe.

## Validação

- Edge com os dez temas de mesa e as quatro categorias, em modos normais e de chefe. Foram 40 chamadas no total para as 40 conquistas do DevTools, incluindo as repinturas e as entradas repetidas. Foram testados separadamente o encerramento convencional e a ausência do som genérico no modo Chefe.
- Edge com 12 golpes canônicos nos seis chefes, incluindo a evolução de Real para Ás-a-Ás. Os 12 rastros mostram o fim da canastra antes do início da reação. No cenário letal do Banqueiro, a ordem foi canastra e áudio terminal, com ausência de clipe de dor e do áudio genérico.
- Testes do motor cobrem as quatro categorias, cartas comuns, evoluções, absorção integral pelo Vínculo, alvos subordinados, Renascimento e golpes letais nos seis chefes. As integrações de HUD da imersão passaram em quatro tamanhos de tela.
- Suíte completa com **1.793 testes, 1.789 aprovados, zero falhas e quatro pulados históricos**. Os quatro continuam protegidos pelas verificações de versão do experimento arquivado.

Os registros de reprodução estão em `.cache/auditoria-canastras/antes.json`, `.cache/auditoria-canastras/depois.json`, `.cache/auditoria-canastras/pcm.json` e `.cache/auditoria-canastras/dor-edge.jsonl`. O teste local pode ser repetido com `node tests/canastra-audio.browser.mjs` usando o Playwright e o Edge. A matriz usa um transporte de snapshots local controlado e não grava partidas reais no Firebase.
