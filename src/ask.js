import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import Anthropic from '@anthropic-ai/sdk';

// __dirname nao existe em modulos ES; reconstruimos a partir de import.meta.url.
const __dirname = dirname(fileURLToPath(import.meta.url));

// 1. Carrega a base de conhecimento INTEIRA no contexto.
//    Essa e a ideia central do CAG (Cache-Augmented Generation): em vez de
//    recuperar trechos sob demanda (RAG), colocamos toda a base no prompt e
//    deixamos o modelo raciocinar sobre ela.
const knowledgeBase = readFileSync(
  join(__dirname, '..', 'data', 'knowledge-base.md'),
  'utf-8',
);

// A pergunta do usuario vem dos argumentos da linha de comando.
const question = process.argv.slice(2).join(' ').trim();

if (!question) {
  console.error('Uso: npm run ask -- "sua pergunta aqui"');
  process.exit(1);
}

const client = new Anthropic(); // le ANTHROPIC_API_KEY do ambiente (.env)

const SYSTEM_PROMPT = `Voce e o assistente de suporte do NimbusNote.
Responda SOMENTE com base na base de conhecimento fornecida abaixo.
Se a resposta nao estiver na base, diga que nao tem essa informacao.
Seja direto e cite a politica ou secao relevante quando fizer sentido.

=== BASE DE CONHECIMENTO ===
${knowledgeBase}
=== FIM DA BASE DE CONHECIMENTO ===`;

const response = await client.messages.create({
  model: 'claude-haiku-4-5-20251001',
  max_tokens: 1024,
  // O system e um array de blocks. A base de conhecimento (conteudo estavel e
  // grande) vai num block com cache_control: { type: 'ephemeral' }.
  //
  // Como funciona o prompt caching:
  //   - A PRIMEIRA chamada CRIA o cache (cache_creation_input_tokens > 0) e
  //     paga um premio de ~1.25x sobre esses tokens.
  //   - As PROXIMAS chamadas com o mesmo prefixo LEEM do cache
  //     (cache_read_input_tokens > 0) por ~0.1x do custo de input e com menor
  //     latencia. So a pergunta (que muda) e processada a preco cheio.
  //
  // Isso e o que torna o CAG barato: a base inteira fica cacheada e e
  // reaproveitada entre perguntas, sem reprocessar tudo a cada vez.
  system: [
    {
      type: 'text',
      text: SYSTEM_PROMPT,
      cache_control: { type: 'ephemeral' },
    },
  ],
  messages: [{ role: 'user', content: question }],
});

const answer = response.content
  .filter((block) => block.type === 'text')
  .map((block) => block.text)
  .join('\n');

console.log('\n=== Pergunta ===');
console.log(question);
console.log('\n=== Resposta ===');
console.log(answer);

// Os campos de usage demonstram o cache em acao.
console.log('\n=== Usage (tokens) ===');
console.log('input_tokens:               ', response.usage.input_tokens);
console.log('cache_creation_input_tokens:', response.usage.cache_creation_input_tokens);
console.log('cache_read_input_tokens:    ', response.usage.cache_read_input_tokens);
console.log('output_tokens:              ', response.usage.output_tokens);
console.log(
  '\nDica: rode o comando duas vezes seguidas. Na 1a chamada voce vera',
);
console.log(
  'cache_creation_input_tokens > 0 (cache criado). Na 2a, dentro da janela',
);
console.log(
  'de TTL, vera cache_read_input_tokens > 0 (cache lido: mais barato e rapido).',
);
