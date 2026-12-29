# Security

## What it protects

- The server listens on `127.0.0.1` only. It checks the Host and Origin headers and needs a custom header for every change, so a website you visit cannot use your agent.
- The agent sees one folder that you pick. Hidden files, `.env` files, links that lead outside, whole drives and your home folder are refused.
- Writing a file and keeping a memory need your click every time. An old file is backed up before it is replaced.
- There is no tool for running commands, opening websites or sending messages.
- The page loads nothing from the internet, and links or images in an answer are shown as plain text.
- Trading scripts are read by a small interpreter with a fixed list of words. They are never run as code, cannot see anything but prices, and stop after two seconds.
- Spreadsheets made by the agent can only hold plain sums. Links, outside data and programs in formulas are written as text.
- With a passcode, model and exchange keys are encrypted (scrypt and AES-256-GCM), and the app answers nothing until it is unlocked. Wrong guesses are slowed down.
- An exchange key is only accepted with a passcode, and only when it cannot withdraw. Every order outside practice needs a click, is limited, and is dropped if the price moved more than 1% or two minutes passed.
- An order without a reply is looked up by its own number. It is never sent twice.
- Ollama cloud models are blocked, because they look local but send your chat to a server.
- The gate decides with fixed rules, never with a model. Requests are handled one at a time, so two of them cannot spend the same limit. Other agents need a key, reach only the gate tools and cannot approve. Only a fingerprint of that key is stored.

## What it does not protect

- With an online service, your chat and the file text the agent reads are sent to that service.
- Without a passcode, model keys are plain text in `.cypherstead/keys.json`. Chats, memory and practice orders are always plain files. Anyone who can use your account on this computer can read them.
- When trading is on, coin names and orders are sent to Binance.
- Text in a file can still try to mislead the model. Read what it asks to save before you click yes.
- Another program running under your account can reach the agent. Without a passcode it could also approve gate requests.
- The gate cannot stop an agent that signs with its own wallet key without asking.
- The key that signs gate receipts is a plain file in `.cypherstead`. Someone with access to your account could make new receipts with it. It is not a wallet key.
- Test runs and lookups send the addresses and the amount to the public Robinhood Chain server.

## The version in the browser

- Files, chats and keys stay in the storage of your browser on this device. They are not sent to our server. Clearing the data of the site deletes them.
- Without a passcode, the key of your model service is plain text in that storage.
- The page is delivered by our web server. If you do not want to trust that, use the app on your PC.

## Reporting a problem

Open a private security advisory on the repository page. Please do not post it as a public issue first.
