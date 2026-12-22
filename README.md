# Cadastro de Leads da Beninha

Projeto fullstack de estudo e portfólio de **Vanessa Silva**, construído com a assistente de IA **Beninha** como parte do aprendizado de Análise e Desenvolvimento de Sistemas aplicado a vendas e CRM. Não é um substituto do CRM oficial de trabalho: é uma escola prática para entender, por dentro, como um cadastro de leads funciona.

## O que o projeto faz

- Cadastra leads com nome, telefone, benefício, etapa, origem, data do parto/nascimento e observações
- Lista os leads salvos, com busca e filtro por etapa
- Atualiza dados e etapa de um lead
- Exclui um lead
- Guarda tudo em banco de dados, então os registros continuam lá ao fechar e abrir de novo
- **Alerta de parto chegando:** mamães com parto previsto nos próximos 30 dias aparecem no topo, da data mais perto para a mais longe, com selo colorido por urgência (vermelho até 7 dias, âmbar até 15, rosa até 30); data que acabou de passar pede conferência se o bebê já nasceu
- **Página de captação geral:** formulário para todos os benefícios (salário-maternidade, BPC/LOAS, aposentadoria, restituição INSS acima do teto e outro), com nome e WhatsApp obrigatórios e consentimento para contato; data do parto só no salário-maternidade. Quem preenche cai no banco como lead Novo, com origem `captacao`
- **Botão de WhatsApp em cada lead:** abre a conversa no número cadastrado já com mensagem de apresentação pronta para revisar
- **Versão pública da captação:** página aberta na internet (`captacao-publica/index.html`) publicada na Vercel, gravando em banco PostgreSQL (Supabase) numa tabela privada de leads em que o visitante só consegue inserir — ninguém de fora lê os dados

## Etapa por etapa

### 1. Front-end — a tela que a pessoa vê

A tela é feita em **React com TypeScript**, sobre a base de HTML, CSS e JavaScript:

- HTML monta a estrutura: título, formulário, botões e lista (`client/src/App.tsx`)
- CSS veste a página: cores, espaçamento e formato (`client/src/theme.css`)
- JavaScript/TypeScript movimenta: clicar em cadastrar, buscar e filtrar

TypeScript é o JavaScript com tipos: ele avisa o erro antes de o código rodar.

### 2. API — a ponte entre tela e servidor

A tela não fala direto com o banco. Ela faz pedidos padronizados pela API (`client/src/api.ts`): cadastrar, listar, atualizar e excluir lead. É o garçom levando o pedido da mesa para a cozinha e trazendo a resposta.

### 3. Backend — quem recebe, confere e decide

O servidor (`server/src/actions.ts`) recebe cada pedido da API, valida os dados (nome obrigatório, telefone com DDD, benefício e etapa dentro das opções) e só então grava ou busca no banco.

### 4. Banco de dados — a memória do projeto

O banco é **SQLite**, da família SQL, com a tabela `leads` definida em `server/src/schema.ts` e as migrações em `drizzle/`. Cada lead vira uma linha: id, nome, telefone, benefício, etapa, origem, data, observações e datas de criação/atualização.

> O arquivo do banco com dados reais **não** está neste repositório. Aqui fica só o código e a estrutura da tabela.

### 5. A versão pública — captação na internet

O projeto de estudo roda no ambiente da Beninha, mas a página de captação ganhou uma versão pública de verdade: um HTML único (`captacao-publica/index.html`) publicado na **Vercel**, que envia o formulário para um banco **PostgreSQL no Supabase**. A tabela de leads é privada: a chave pública (publishable) que aparece no código só permite **inserir** um novo lead pela função `submit_lead` — ler, alterar ou apagar dados de fora não é possível. É a mesma arquitetura das etapas anteriores, trocando o SQLite local pelo PostgreSQL na nuvem: tela → API → backend → banco.

### 6. Como rodar

Este código foi construído no ambiente da Beninha (Muse), que fornece o SDK de ações (`@hatch/space-sdk`) ligando front-end, API e banco. Para estudar, leia nesta ordem:

1. `server/src/schema.ts` — a tabela do banco
2. `server/src/actions.ts` — a API e o backend
3. `client/src/api.ts` — a ponte da tela para o servidor
4. `client/src/App.tsx` — a tela em React

### 7. O que foi aprendido (lições 1 a 11)

1. Front-end tem três peças: HTML monta, CSS veste, JavaScript movimenta
2. Tags do HTML abrem e fecham, como caixinhas: `<h1>`, `<p>`, `<button>`
3. CSS é sempre: quem muda, o que muda, como fica
4. JavaScript escuta o clique (`onclick`) e faz acontecer
5. Backend é o garçom e a cozinha: recebe, confere, guarda e responde
6. Banco de dados é a memória: tabela organizada que acha rápido depois
7. API é a conversa padronizada entre sistemas
8. O caminho de um clique: tela → API → backend → banco → tela
9. Formulário: `<input>` é onde a pessoa escreve
10. Prática: formulário de teste funcionando na conversa
11. Projeto real: cadastro salvo no banco, fechando e abrindo de novo

## Tecnologias

TypeScript · React · SQLite · Drizzle ORM · Zod · Tailwind CSS · Vercel · PostgreSQL (Supabase)

## Autoria

Projeto de estudo de Vanessa Silva, desenvolvido em parceria com a Beninha, sua assistente de IA, em dezembro de 2026.


## Projetos irmãos neste repositório

- `chat-beninha/` — Chat da Beninha em forma de app instalável (PWA): qualificação previdenciária uma pergunta por vez, captura com consentimento e agendamento de videochamada. Cópia limpa, sem segredos.
- `painel-leads-beninha/` — Painel Leads da Beninha (PWA): login, busca, etapas, alerta de parto e notificações push. Cópia limpa, sem segredos nem dados de leads.
