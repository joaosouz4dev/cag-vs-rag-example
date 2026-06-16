# CAG x RAG: exemplo minimo

Exemplo minimo em Node.js (ESM) que demonstra **CAG (Cache-Augmented Generation)**: carregar a base de conhecimento inteira no contexto e usar **prompt caching** (`cache_control` da Anthropic) para reaproveitar essa base entre perguntas, sem reprocessar tudo a cada chamada.

Acompanha o artigo [CAG x RAG: quando cache de contexto vence retrieval](https://joaovictorsouza.dev/blog/cag-vs-rag-cache-contexto).

## CAG vs RAG

**RAG (Retrieval-Augmented Generation)** quebra a base em pedacos, gera embeddings, guarda num banco vetorial e, a cada pergunta, recupera os trechos mais relevantes para injetar no prompt. E a escolha certa quando a base e grande demais para caber no contexto.

**CAG (Cache-Augmented Generation)** vira o jogo: coloca a base **inteira** no prompt de uma vez e usa prompt caching para que esse bloco grande seja processado uma vez e reaproveitado nas perguntas seguintes. Nao ha pipeline de retrieval, nem banco vetorial, nem risco de recuperar o trecho errado. O modelo enxerga tudo.

| Aspecto              | RAG                                  | CAG                                       |
| -------------------- | ------------------------------------ | ----------------------------------------- |
| Infraestrutura       | Embeddings + banco vetorial          | Nenhuma alem da chamada ao modelo         |
| Risco de recuperacao | Pode trazer o trecho errado          | Modelo ve a base inteira                  |
| Tamanho da base      | Funciona com bases enormes           | Limitado pela janela de contexto          |
| Custo recorrente     | Busca vetorial a cada pergunta       | Leitura de cache (~0.1x do input)         |
| Complexidade         | Alta                                 | Baixa                                     |

## Quando usar cada um

**Use CAG quando:**

- A base cabe confortavelmente na janela de contexto (politicas, FAQ, manuais, documentacao de um produto).
- As perguntas mudam, mas a base e a mesma entre elas (atendimento, suporte, Q&A sobre um documento).
- Voce quer evitar a complexidade de manter embeddings e um banco vetorial.

**Use RAG quando:**

- A base e grande demais para o contexto (milhoes de tokens, varios documentos enormes).
- O conteudo muda o tempo todo e indexar incrementalmente faz sentido.
- Voce precisa citar a fonte exata de um corpus muito grande.

Na pratica, muitos casos de "chat sobre meus documentos" sao pequenos o bastante para CAG, e a simplicidade compensa.

## Como o prompt cache reduz custo

O prompt caching da Anthropic e um **match de prefixo**. Marcamos a base de conhecimento (conteudo estavel e grande) com `cache_control: { type: 'ephemeral' }` e deixamos a pergunta (conteudo volatil) depois desse ponto.

- A **primeira** chamada **cria** o cache: voce paga um premio (~1.25x) sobre os tokens cacheados, reportado em `cache_creation_input_tokens`.
- As **proximas** chamadas, dentro da janela de TTL, **leem** do cache: ~0.1x do custo de input, reportado em `cache_read_input_tokens`, com menor latencia. So a pergunta nova e processada a preco cheio.

Quanto mais perguntas voce faz sobre a mesma base, mais o custo medio por pergunta cai. Esse e o nucleo economico do CAG.

## Como rodar

Pre-requisitos: Node.js 18+ e uma chave de API da Anthropic.

```bash
npm install
cp .env.example .env
# edite .env e coloque sua ANTHROPIC_API_KEY

# faca uma pergunta (a base inteira vai no contexto, cacheada)
npm run ask -- "Qual a politica de reembolso para assinatura anual?"

# rode de novo (mesma base, pergunta diferente) para ver o cache sendo LIDO
npm run ask -- "Quantos dispositivos o plano Free sincroniza?"
```

A saida imprime a resposta e os tokens de `usage`, incluindo `cache_creation_input_tokens` e `cache_read_input_tokens`, para voce ver o cache em acao. Rode duas vezes seguidas dentro da janela de TTL: a primeira cria o cache, a segunda le dele.

## Nota do artigo

Este repositorio e o exemplo pratico do artigo [CAG x RAG: quando cache de contexto vence retrieval](https://joaovictorsouza.dev/blog/cag-vs-rag-cache-contexto). A base de conhecimento em `data/knowledge-base.md` e ficticia (produto NimbusNote) e foi mantida pequena de proposito, para caber no contexto e ilustrar bem o cenario ideal de CAG.
