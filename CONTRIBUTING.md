# Helping out

1. Open an issue first if the change is large.
2. Run `npm test`. It needs Node 22 and nothing else.
3. Keep it free of runtime packages. If something needs one, say why in the issue.
4. Text on a page needs English and Chinese, written as `L('English', '中文')`.
5. A new claim in the README needs a test, and a line in [docs/CLAIMS.md](docs/CLAIMS.md).

A new tool goes in `src/tools.mjs`. If it changes anything on the computer or sends anything out, it must have `ask: true` and a preview that shows exactly what will happen.

Found a security problem? See [SECURITY.md](SECURITY.md), and please do not open a public issue for it.
