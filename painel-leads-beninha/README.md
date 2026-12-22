# Leads da Beninha (painel PWA)

Projeto de portfólio e escola fullstack de Vanessa Silva (Nessinha), formada em Análise e Desenvolvimento de Sistemas e profissional de vendas consultivas.

Painel instalável (PWA) para acompanhar leads captados pelo Chat da Beninha: login, busca, filtro por benefício, etapas, alerta de parto próximo, botão de WhatsApp e notificações push.

## Tecnologias
HTML, CSS e JavaScript; autenticação e banco PostgreSQL/Supabase; função serverless na Vercel (`api/notify.js`) para Web Push com VAPID.

## Segurança
Cópia limpa para portfólio: sem segredos, tokens, chaves reais, dados de leads ou telefones. Configure `API`/`KEY`/`VAPID_PUBLIC` no `index.html` e as variáveis VAPID somente no servidor (Vercel). Nunca publique a chave privada VAPID.
