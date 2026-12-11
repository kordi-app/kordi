# Kordi account QA

Run `pnpm qa:account` from the client when testing changes to login or session handling,
the harbor ledger, wearable items, or the live world presence needed to fish and trade.
For guest-only controls or rendering changes, use the relevant existing `pnpm e2e <file>`
scenario instead. Ordinary `pnpm e2e` still runs without an API.

## Run the account check

Use installed client dependencies, Docker, Java 21 (or a configured Gradle toolchain), and
Playwright Chromium (`pnpm exec playwright install chromium`). The API checkout defaults to
`../server` or `./kordi-server`. Use `KORDI_SERVER_DIR` for another location. The test uses
port 3468 for the local web app. Spring and the provider fixture get random loopback ports.
On macOS, Chromium uses Metal to keep the time-sensitive fishing interaction responsive
without opening a browser window. Set `KORDI_QA_SOFTWARE_GL=1` to use software rendering.

The separate Gradle test starts disposable MySQL, runs the real Spring app, and runs
headless Playwright against a local production build. It uses a local OAuth provider instead
of Google. The real OAuth callback, session cookies, WebSocket tickets, harbor rules, and
database migrations still run. A fresh browser has to log in again, with no cookies or
storage from the first session. The test checks both the saved API state and what the bag
shows. At the front pier the browser aims at a swimming fish and checks the landing marker
before casting. It avoids fish still in their post-catch cooldown. The test fishes until the haul covers the sailor outfit and a 12-piece bait pack. It buys the pack at the tackle shop, buys the outfit at the tailor, and checks both purchases from a fresh session.

## Triage a failure

1. Start with the first failed named step in `test-results/account-run.log`. The HTML report
   is in `playwright-report/account/`. On failure, screenshots and traces are in
   `test-results/account/`. Open a trace locally with `pnpm exec playwright show-trace <trace.zip>`.
2. If Playwright did not reach the UI, check the API test output in
   `server/build/test-results/accountBrowserQa/` (under the actual API checkout). Separate
   startup or migration failures from a failed sign-in. If the UI reached a harbor action,
   note the HTTP status or receipt, the resulting wallet or wardrobe value, and the expected value.
3. Report the first broken step and one concrete piece of evidence. If a scenario passed,
   say what it covered. Don't treat a skipped test or a failed startup as a pass. Don't copy
   full cookies, tokens or an unredacted browser trace into a PR or status message.
