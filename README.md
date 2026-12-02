# SOS Estudante

Aplicativo mobile (Expo / React Native, foco em Android) que conecta doações de
uniformes e materiais escolares a estudantes da rede pública.

Projeto acadêmico de portfólio. Os dados de exemplo são fictícios.

Trabalho **"SOS Estudante: plataforma de gestão de coletas e distribuição de
uniformes e materiais escolares"**, apresentado no **4º Summit UMC**
(Universidade de Mogi das Cruzes, 4 a 6 de novembro de 2026), categoria
**Inovação**.

## Funcionalidades

- **Quatro perfis:** aluno, doador, voluntário e administrador, cada um com sua
  tela inicial e permissões. O perfil técnico `collector` aparece como
  **Voluntário** no app; o administrador (`admin`) só nasce por promoção no
  banco.
- **Aluno:** valida a matrícula (com CadÚnico), escolhe roupas e materiais em
  grade de 2 colunas, solicita itens (até 3 pedidos em andamento) e acompanha o
  pedido até a retirada com um código de 4 dígitos.
- **Doador:** cadastro validado pelo administrador; registra doações e agenda a
  entrega em pontos de coleta próximos; vê as necessidades abertas, de forma
  anônima, e demonstra interesse em ajudar (US05).
- **Voluntário:** triagem de doações, controle de estoque, aprovação e
  separação de pedidos e entrega com código, foto e comprovante.
- **Administrador:** valida matrículas de alunos e cadastros de doadores e
  voluntários (aprovar, pedir correção ou recusar com motivo), cadastra pontos
  de coleta, responde atendimentos e acompanha o painel e o mapa de impacto.
- **Mapa e ajuda:** mapa real (OpenStreetMap) com os pontos de coleta, zoom e
  marcadores em gota; Central de ajuda com orientações de LGPD, histórico de
  atividades e tela Sobre.
- **Conta:** login por e-mail ou Google (OAuth + PKCE), completar cadastro para
  quem entra pelo Google, recuperação de senha por link, documentos privados e
  foto de perfil.
- **Modo demonstração:** explora todos os fluxos sem banco de dados.

## Aplicativo no ar

| O quê | Onde |
|---|---|
| Versão web | https://sos-estudante-nine.vercel.app (deploy automático a cada push na `main`) |
| Aplicativo Android (APK) | gerado pelo EAS Build, perfil `preview`; o link de download é passado pelo PO |
| Quadro do projeto | [GitHub Projects: SOS Estudante - Kanban](https://github.com/users/celiorobertomello05/projects/3) |

As contas de acesso (aluno, doador, voluntário e administrador) são criadas no
banco e passadas pelo PO; **nenhuma senha fica no repositório**.

## Stack

Expo SDK 58 · React Native 0.88 · React 19 · TypeScript estrito · Supabase
(Postgres, Auth, Storage, RLS) · EAS Build e EAS Update · Vercel (web) · GitHub
Actions · Leaflet/OpenStreetMap.

## Destaques técnicos

- **Segurança no servidor:** RLS em todas as tabelas, escritas sensíveis só
  por RPC `SECURITY DEFINER`, permissões por coluna e buckets privados. Ver
  [SECURITY.md](SECURITY.md).
- **Regras de negócio puras** em `src/domain/` (limite anual, carência,
  elegibilidade, reserva de estoque), testadas sem React nem Supabase.
- **Camadas:** telas → store → services → lib. As telas nunca falam com o
  Supabase diretamente.
- **Layout responsivo** com grade por largura útil e tokens de tema.
- **CI:** tipos, lint, testes, export Android, `pnpm audit`, gitleaks e CodeQL.
- **Dependências:** alertas do Dependabot tratados com `overrides` do pnpm (ver
  `package.json`); `cross-spawn` fica na linha 7, porque a 8 quebra o export
  Android do Expo.

## Estrutura

```
src/
  application/  ponto de entrada (fontes, provedores, roteador)
  navigation/   rotas tipadas, histórico e botão voltar do Android
  store/        estado central (modo Supabase ou demonstração)
  services/     autenticação, dados (RPC) e arquivos privados
  domain/       modelos, rótulos e regras de negócio
  screens/      telas por área (auth, home, doações, estoque, pedidos…)
  components/   peças visuais reutilizáveis (ui/ com um componente por arquivo)
  theme/        cores, fontes, medidas e layout
supabase/
  migrations/   tabelas, RLS, funções e buckets
  fixtures/     roteiro de testes das RPCs
  seed.sql      catálogo de exemplo (pontos e estoque)
tests/          testes de caracterização (node --test)
```

## Rodar sem banco (demonstração)

1. `pnpm install` (pnpm 10.34.3, o mesmo do CI).
2. Copie `.env.example` para `.env` e defina `EXPO_PUBLIC_ENABLE_DEMO_MODE=true`.
3. `npx expo start -c` e abra no Expo Go.

Código de retirada dos pedidos de exemplo: `4827`. Sem Supabase e sem essa
flag, o app mostra um erro de configuração em vez de entrar na demonstração.

## Conectar a um Supabase próprio

1. Crie um projeto no Supabase e aplique, em ordem, os arquivos de
   `supabase/migrations/`. Opcional: `supabase/seed.sql` para o catálogo de
   exemplo (dados fictícios). Os pontos de coleta reais são cadastrados pela
   equipe no app, em Painel › Cadastrar ponto de coleta.
2. No `.env`, preencha `EXPO_PUBLIC_SUPABASE_URL` e a chave pública
   `EXPO_PUBLIC_SUPABASE_ANON_KEY` (nunca a `service_role`).
3. Authentication → URL Configuration: adicione `sosestudante://auth/reset` e
   `sosestudante://auth/callback`.
4. Google (opcional): ative em Authentication → Providers. O botão só aparece
   no app com o provedor ativo.
5. O primeiro coletor é ativado no painel (`profiles.status = 'active'`); os
   demais são aprovados pela equipe no próprio app.

O login Google precisa do app instalado (build de desenvolvimento), porque o
retorno usa o esquema `sosestudante://`.

## Rodar no celular (equipe)

1. Instale Node 22+ e pnpm 10.34.3; clone o repositório e rode `pnpm install`.
2. Crie o arquivo `.env.local` na raiz com `EXPO_PUBLIC_SUPABASE_URL` e
   `EXPO_PUBLIC_SUPABASE_ANON_KEY` (os valores são passados pelo PO, fora do Git).
3. No celular Android, instale o APK de desenvolvimento (link enviado pelo PO).
4. Celular e computador na mesma rede Wi-Fi. Rode
   `pnpm expo start --dev-client --clear` e, no app, toque em
   "Enter URL manually" e digite `http://<IP do computador>:8081`.

Se o app mostrar "Sem conexão" com internet funcionando, confira o endereço do
banco no log do terminal: variáveis `EXPO_PUBLIC_*` definidas no Windows vencem
o `.env.local`. Apague-as (ou atualize) e abra um terminal novo.

## Build (EAS)

`eas.json` tem três perfis: `development` (dev client, com demonstração),
`preview` (APK interno, canal `preview`) e `production` (AAB, canal
`production`). `preview` e `production` forçam `EXPO_PUBLIC_ENABLE_DEMO_MODE=false`.
A URL e a chave pública do Supabase ficam como variáveis do projeto no EAS
(ambiente `preview`).

```
npx eas-cli build --profile preview --platform android      # APK instalável
npx eas-cli build --profile development --platform android  # dev client
```

**Atualização pelo ar (EAS Update):** o app instalado a partir deste build
recebe mudanças de código sem novo APK, com `npx eas-cli update --channel
preview`. Mudou algo nativo (plugin, permissão, SDK)? Gere um APK novo.

## Web (Vercel)

O projeto `sos-estudante` na Vercel está ligado a este repositório: cada push
na `main` gera o deploy de produção (`vercel.json`: `expo export --platform
web`, saída `dist`, reescrita de rotas para `index.html`). As imagens usam Git
LFS, então o projeto tem "Git LFS" ligado nas configurações.

## Comandos

```
pnpm run test:characterization
pnpm run typecheck
pnpm run lint
pnpm run export:android
```

## Autores

Willian Oliveira dos Santos · Celio Roberto Cunha Mello Neto · Diego Victorio
Benetti de Sousa · Gustavo Yuji Saiki · Hudson Alves dos Santos · Vanessa Gomes
Albuquerque

## Quem trabalhou em quê

Distribuição registrada no quadro do projeto (detalhes e critérios de aceite em
cada item):

| Pessoa | Áreas |
|---|---|
| Celio ([@celiorobertomello05](https://github.com/celiorobertomello05)) | PO e liderança técnica; banco, RLS e funções; deploy (Vercel, EAS); segurança e dependências; perfil Administrador |
| Willian ([@Willian-0liveira](https://github.com/Willian-0liveira)) | Backend e banco; validação de contas (doadores e voluntários); correção de acentos no servidor; revisão de segurança; builds |
| Diego ([@DiegoBenetti14](https://github.com/DiegoBenetti14)) | Telas do aluno e do doador; papel Voluntário na interface; mapa e grade de itens; testes de ponta a ponta |
| Gustavo ([@gustavosaiki](https://github.com/gustavosaiki)) | Cadastro e validação do aluno; solicitação de uniformes; estoque e fotos de perfil; testes de ponta a ponta |
| Hudson ([@hudalves](https://github.com/hudalves)) | Apresentação, vídeo de demonstração e validação funcional com o PO |

## Licença

Todos os direitos reservados. O código está público apenas para portfólio e
avaliação acadêmica; uso, cópia ou redistribuição dependem de autorização dos
autores. Ver [LICENSE](LICENSE).
