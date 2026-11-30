# Amigo Secreto

Site estático (GitHub Pages) para os amigos secretos da família:
https://fltonii.github.io/amigo-secreto/

A página inicial lista os eventos. Cada evento tem o próprio endereço, por exemplo
https://fltonii.github.io/amigo-secreto/familia-tonial-2026/. Lá cada pessoa toca no próprio nome,
confirma e vê quem tirou. O site lembra a pessoa em cada celular, separadamente para cada evento.

## Como os eventos são organizados

Tudo fica em `src/events/`:

- `<id>.ts`: o evento (`id`, `name`, `participants`, `priceLimit`). O `id` vai na URL: só letras
  minúsculas, números e hífen (ex.: `familia-tonial-2026`). Não use `assets` nem `painel`: esses nomes são
  reservados (arquivos do site e painel do dono). A ordem de `participants` é a ordem na tela.
- `<id>.pairs.generated.ts`: o sorteio desse evento, gerado por `pnpm sortear <id>`. Fica em base64
  só para não ficar legível de cara no código-fonte; não é segredo de verdade. Não edite à mão.
- `index.ts`: a lista de eventos, na ordem em que aparecem na página inicial.

O `pnpm build` gera uma página `dist/<id>/index.html` para cada evento, o `dist/painel/index.html` e um
`dist/404.html` de reserva.

## Rodar localmente

Precisa de Node 22+ e pnpm.

```sh
pnpm install
pnpm dev        # desenvolvimento
pnpm build && pnpm preview   # versão final em http://localhost:4173/amigo-secreto/
```

Outros comandos:

- `pnpm verificar`: confere o sorteio de todos os eventos (todos dão e recebem um presente, ninguém tira
  a si mesmo, nenhum evento sem sorteio). Não mostra os pares. O deploy é bloqueado se falhar.
- `pnpm test`: testes.
- `pnpm lint`: lint.

## Quem já abriu

Quando alguém vê o próprio resultado, o site avisa um Cloudflare Worker (pasta `api/`) só com o evento e o
nome de quem abriu (nunca quem tirou). O Worker guarda isso num KV (`ABERTURAS`): primeira vez, última vez e
quantas vezes. O painel do dono mostra, por evento, quem já abriu e quem ainda não:
https://fltonii.github.io/amigo-secreto/painel/ (não tem link nas páginas públicas; pede a senha do painel,
que é o `ADMIN_TOKEN` do Worker, e lembra dela no aparelho).

Cada celular/navegador ganha um id aleatório (`amigo-secreto:dispositivo` no localStorage, que "Não sou X" não
apaga), e a primeira pessoa confirmada nele em cada evento vira a dona do aparelho. Se outra pessoa for aberta no
mesmo aparelho, o painel mostra isso em "Olharam o resultado de outras pessoas 👀" (e "visto no celular de …" ao
lado do nome) e não conta como essa pessoa ter aberto o próprio resultado.

Sem `VITE_API_URL` no build, o site não faz nenhuma chamada e o painel diz que não está configurado.

Publicar o Worker (uma vez, com uma conta Cloudflare):

```sh
cd api && pnpm install
npx wrangler kv namespace create ABERTURAS   # cole o id mostrado em api/wrangler.toml
npx wrangler secret put ADMIN_TOKEN          # a senha do painel
npx wrangler deploy                          # mostra a URL, ex.: https://amigo-secreto-api.<conta>.workers.dev
```

Depois coloque essa URL (sem barra no fim) em `VITE_API_URL` no passo `pnpm build` de
`.github/workflows/deploy.yml` e faça push.

Localmente: `cp api/.dev.vars.example api/.dev.vars`, `cd api && pnpm dev` (Worker em
http://localhost:8787, KV local) e, na raiz, `cp .env.example .env.local` antes do `pnpm dev`.
Testes do Worker: `cd api && pnpm test`. O `api/` tem instalação própria; não entra no `pnpm install` da raiz.

## Criar um evento novo

1. Crie `src/events/<id>.ts` copiando `src/events/familia-tonial-2026.ts` e mude `id`, `name`,
   `participants` e `priceLimit`. Use um `id` novo, nunca reaproveite o de um evento antigo.
2. Em `src/events/index.ts`, importe o arquivo e acrescente o evento na lista `EVENTS`.
3. `pnpm sortear <id>` (grava `src/events/<id>.pairs.generated.ts`).
4. `pnpm verificar`
5. Commit (os dois arquivos novos e o `index.ts`) e push para `main`. O GitHub Actions publica sozinho.
6. Mande o link `https://fltonii.github.io/amigo-secreto/<id>/` para os participantes.

## Refazer o sorteio de um evento

> ⚠️ **Refazer o sorteio muda o resultado de todo mundo naquele evento.** Quem já viu o próprio amigo
> secreto vai passar a ver outro nome. Só faça isso antes de mandar o link, ou avisando todo mundo.

Por segurança, `pnpm sortear <id>` se recusa a rodar se o evento já tem sorteio. Para refazer de propósito:

1. Se mudou alguém na lista, edite `participants` em `src/events/<id>.ts`.
2. `pnpm sortear <id> --refazer`
3. `pnpm verificar`
4. Commit e push para `main`.

O `pnpm build` nunca refaz o sorteio; o deploy só publica o que está commitado.
Se a lista de participantes de um evento mudar sem refazer o sorteio, `pnpm verificar` falha e o deploy é bloqueado.
