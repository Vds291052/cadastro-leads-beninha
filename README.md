# Cadastro de Leads da Beninha

Projeto fullstack de estudo e portfólio de **Vanessa Silva**, construído com a assistente de IA **Beninha** como parte do aprendizado de Análise e Desenvolvimento de Sistemas aplicado a vendas e CRM. Não é um substituto do CRM oficial de trabalho: é uma escola prática para entender, por dentro, como um cadastro de leads funciona.

## O que o projeto faz

- Cadastra leads com nome, telefone, benefício, etapa, origem, data do parto/nascimento e observações
- Lista os leads salvos, com busca e filtro por etapa
- Atualiza dados e etapa de um lead
- Exclui um lead
- Guarda tudo em banco de dados, então os registros continuam lá ao fechar e abrir de novo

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

### 5. Como rodar

Este código foi construído no ambiente da Beninha (Muse), que fornece o SDK de ações (`@hatch/space-sdk`) ligando front-end, API e banco. Para estudar, leia nesta ordem:

1. `server/src/schema.ts` — a tabela do banco
2. `server/src/actions.ts` — a API e o backend
3. `client/src/api.ts` — a ponte da tela para o servidor
4. `client/src/App.tsx` — a tela em React

### 6. O que foi aprendido (lições 1 a 11)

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

TypeScript · React · SQLite · Drizzle ORM · Zod · Tailwind CSS

## Autoria

Projeto de estudo de Vanessa Silva, desenvolvido em parceria com a Beninha, sua assistente de IA, em dezembro de 2026.
