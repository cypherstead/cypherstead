# Check it yourself

Every claim we make, the code behind it, and the test that fails if it stops being true. `npm test` runs all of them without a key, a model or any setup. A test also checks that every file and test named here exists.

| Claim | Code | Test |
|---|---|---|
| Nothing is written before you say yes | `src/agent.mjs` | "nothing is written without a yes" |
| It sees one folder and nothing outside it | `src/files.mjs` | "paths outside the folder are refused", "links that lead outside are refused" |
| Other websites cannot use your agent | `src/server.mjs` | "only this page may talk to the server" |
| Models that look local but send chats away are blocked | `src/ollama.mjs` | "cloud models are hidden and refused" |
| Your key only goes to the service you picked | `src/api.mjs` | "an online service works, with its key kept to its own address" |
| Keys are encrypted once you set a passcode | `src/vault.mjs` | "keys need a passcode, may not withdraw, and are encrypted" |
| An exchange order without an answer is never sent twice | `src/trade.mjs` | "an order without an answer is looked up, never sent twice" |
| A strategy test never looks at future prices | `src/strategy.mjs` | "the test on past prices never looks ahead" |
| A pasted trading script can reach prices and nothing else | `src/script.mjs` | "a script cannot reach anything but prices, and mistakes name the line" |
| The gate only passes plain transfers and approvals | `src/gate.js` | "only plain transfers and approvals can be read" |
| An approval works once, for the same bytes only | `src/gate.mjs` | "the owner decides, and a yes works once for the same bytes only" |
| Changed receipts are noticed | `src/gate.mjs` | "receipts show every kind of tampering" |
| Another agent can never approve its own request | `web/service/api.mjs` | "an agent key can never do the owner\'s work" |
| Chain lookups only read | `src/chain.mjs` | "it only ever reads" |
| Holder counts add up to the supply | `src/chain.mjs` | "holders are counted, sorted into kinds and add up to the supply" |
| 3D scenes are real files that other programs can open | `src/scene.mjs` | "every shape makes a whole file of the size that was asked for" |
| The online dashboard encrypts the same way as Node | `web/online/shim/crypto.mjs` | "AES-GCM works both ways with Node and notices a change" |

## Where the AI is

- **The chat model is not ours.** You pick it: one that runs on your PC through Ollama, or an online service with your own key. We did not train it.
- **The scam check is ours.** `src/engine.js` is a small text classifier, trained in front of you from 120 short examples. It has no library behind it. The test "gradient matches finite differences" checks the training maths, and "test data is never trained on" checks the score.
- **The gate uses no AI.** It follows fixed rules, so nobody can talk it into a yes.

## What is not here

- No outside audit has been done.
- The project is new, and few people have used it so far.
- This repository holds no smart contract. The gate never signs or sends a transaction.
- Token holder numbers come from public transfers. For very busy tokens the app says that it could not count everyone.
- Read [SECURITY.md](../SECURITY.md) for what is not protected.

## Check the website

The dashboard at [cypherstead.xyz/app](https://cypherstead.xyz/app/) is built from this repository: `web/online/build.mjs` turns `src` and `public` into a page that runs in your browser. Open the network tab of your browser while you use it. Your chat goes to the model service you picked, not to our server.

The hosted gate at [cypherstead.xyz/hosted.html](https://cypherstead.xyz/hosted.html) runs `web/service`. That one is a server: it stores your rules, requests and receipts, and deletes them seven days after the trial ends.
