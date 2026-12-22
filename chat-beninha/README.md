# Chat da Beninha

Projeto de portfólio e escola fullstack de Vanessa Silva (Nessinha), formada em Análise e Desenvolvimento de Sistemas e profissional de vendas consultivas.

Chat em forma de app instalável (PWA) que acolhe pessoas interessadas em benefícios previdenciários, qualifica com uma pergunta por vez, captura contato com consentimento e oferece ligação ou videochamada agendada.

## Tecnologias
HTML, CSS e JavaScript no navegador; funções serverless na Vercel (`api/agenda.js`) para consultar disponibilidade e criar evento com Google Meet; banco PostgreSQL/Supabase via função `submit_lead`.

## Segurança
Este repositório é uma cópia limpa para portfólio: sem segredos, tokens, chaves reais, dados de leads ou telefones. Credenciais do Google e demais segredos vivem somente em variáveis de ambiente da Vercel. Antes de rodar, configure `API`/`KEY` no `index.html` e as variáveis `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` e `GOOGLE_REFRESH_TOKEN` no servidor. Rotas de autorização OAuth não foram publicadas.
