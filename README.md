# diffox console

The web console for [diffox](https://diffox.ai). It runs in the browser and reads and writes through a diffox
server's API (`/api/v1`). No other server stands between the two. The server and the review engine are in
[diffoxai/diffox](https://github.com/diffoxai/diffox).

## What is here

- `src/auth` signs a person in: OAuth 2.1's authorization code with PKCE, the server its own authorization server.
  The browser holds two opaque tokens of the server's and never the GitHub token. It is one sign-in for the whole
  browser: every tab shares it, and it lasts until the person signs out or its time
  passes. `src/auth/session.ts` says why it is not one per tab.
- `src/api` is the client for the server's API. A refusal is thrown as the problem the server named, and a server
  that could not be reached is thrown as that. Neither is ever read as an empty answer.
- `src/app` is the frame around every screen of an account, and `src/pages` the screens.
- `src/i18n` holds the words, in six languages. Every screen is written in Turkish first.
- `src/test/fixtures` holds answers of the server, recorded by its own tests over made-up accounts. The console's tests
  read them.

## Working on it

```bash
npm ci
npm run check    # types, lint, every test, and the build: what CI runs
npm run dev      # the console at http://localhost:5173/console/
```

`npm run dev` needs a server to talk to. Set `VITE_API_BASE` to its API, and add the console's origin to that
server's `DIFFOX_CONSOLE_ORIGINS`, because the server sends a sign-in back only to an origin it knows.

## How a build leaves this repository

Every commit that reaches `main` and passes CI is built there, and its `dist/` is committed to the `builds` branch:
one commit for each commit of `main`, with the source's id in its message and in `build.json`. Nothing is deployed
from here. The server's repository names one `builds` commit by its id, and a release of the server ships exactly
that build.

## Where it is served

The build is made for `/console/` (`BASE` in `vite.config.ts`). The server must answer every path under it with
`index.html`, since the console routes in the browser. [diffox.ai](https://diffox.ai) serves it there, and so does the
server package on PyPI (`diffox[service]`), which carries a build since 0.210.
[Run diffox on your own server](https://github.com/diffoxai/diffox/blob/main/docs/self-hosting.md) goes through it.

The page carries no script of its own (`scripts/check-dist.mjs` refuses a build that does), so the server can allow
the console's own files and nothing else.

## Licence

Apache License 2.0; see [LICENSE](LICENSE). Third-party notices are in [NOTICE](NOTICE), and every build carries the
licence texts of the packages in it as `licenses.txt`. The name "diffox" and the fox logo are not licensed under
Apache-2.0.

## Security

Please report security problems privately, with the Security tab's "Report a vulnerability" or to hello@diffox.ai; see
[SECURITY.md](SECURITY.md).
