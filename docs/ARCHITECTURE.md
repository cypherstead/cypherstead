# How it fits together

Plain JavaScript, no runtime packages, no build step for the app.

```
public/            the pages. They talk to the server on this computer only
src/server.mjs     routes, checks on every request, the passcode
src/agent.mjs      the loop: ask the model, run a tool, show the result, ask you when needed
src/tools.mjs      every tool the model may call, and which ones need a yes
src/ollama.mjs     models on this computer        src/api.mjs     online services
src/files.mjs      the one folder                 src/make.mjs    Word, Excel, PowerPoint, graphics
src/scene.mjs      3D files                       src/work.mjs    tasks and timed jobs
src/engine.js      the text classifier            src/scam.mjs    the scam check on top of it
src/trade.mjs      practice money and Binance     src/script.mjs  the strategy language
src/chain.mjs      Robinhood Chain, read only     src/gate.mjs    the gate and its receipts
src/store.mjs      files in .cypherstead          src/vault.mjs   encrypted keys

web/online/        the same app inside a browser tab, with small stand-ins for Node
web/service/       the hosted gate: REST, MCP, 30-day trial
web/sdk/           a small client for the hosted gate
```

## One question, step by step

1. The page sends your text to `src/server.mjs`, which checks where the request came from.
2. `src/agent.mjs` builds the instructions, adds what fits of the chat, and asks the model.
3. If the model wants a tool, the agent checks that this assistant may use it. A tool marked `ask` first shows you a preview and waits for your click.
4. The result goes back to the model, at most a fixed number of times, until it answers.

## The online version

`web/online/build.mjs` bundles the same `src` files. Node modules are replaced by the files in `web/online/shim`, and `shim.test.mjs` compares each one with Node itself. Files, chats and keys live in the browser's own storage (IndexedDB). It needs [esbuild](https://esbuild.github.io) to build:

```
npm install --no-save esbuild
node web/online/build.mjs
```

The result is in `web/app`. Trading there is practice money only.

## The hosted gate

`node web/service/server.mjs` starts it. It uses `src/gate.mjs` and `src/chain.mjs` directly, so the rules are the same as in the app. The API is described in `web/openapi.json`.
