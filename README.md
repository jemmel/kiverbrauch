# AI usage

Stream Deck plugin for the logo and the used quota of Claude, ChatGPT, Grok, and agy (Antigravity).

Windows 10 or later. Stream Deck 6.5 or later.

## Keys

**Provider logo** shows the provider's mark. The key title is yours to set.

**Usage** shows how much of the limit is used. One window is drawn as a ring, two windows as bars. The footer shows when the fuller window resets. If a refresh fails, the last numbers stay and the footer marks them as outdated.

Press either key to refresh that provider at once.

A usage key is queried only while it is on screen. Keys for the same provider share one request. Claude is checked every 2 minutes. ChatGPT, Grok, and agy are checked every 5 minutes.

In the property inspector you pick the provider. On a usage key you also pick the window (5 hours, week, or both). For agy you pick Gemini, or Claude and GPT. Grok shows the one period from `grok usage`, a week on current plans.

To use your own mark, add `logos/claude.svg`, `logos/chatgpt.svg`, `logos/grok.svg`, or `logos/agy.svg` in the plugin folder. PNG works too.

## Sign-in

Each provider is read with the sign-in that tool already has. This plugin stores no credentials and does not refresh tokens.

| Provider | Tool, already signed in | What is read |
| --- | --- | --- |
| Claude | [Claude Code](https://code.claude.com) | The same report as `/usage` |
| ChatGPT | [Codex CLI](https://github.com/openai/codex), with a ChatGPT subscription | The same windows as `/status` |
| Grok | [Grok CLI](https://x.ai/cli) | The plan limit from `grok usage` |
| agy | [Antigravity CLI](https://antigravity.google/docs/cli/install) | `agy -p /quota` |

An API key without subscription windows is reported as no data. `grok usage` needs the Grok CLI's background service.

## Install

Download [de.janemmel.kiverbrauch.streamDeckPlugin](https://github.com/jemmel/kiverbrauch/releases/download/v1.0.1/de.janemmel.kiverbrauch.streamDeckPlugin) and open it. Stream Deck installs the plugin.

Restart the Stream Deck app. The actions are in the category **AI**.

## From source

The folder must be named `de.janemmel.kiverbrauch.sdPlugin`.

```powershell
git clone https://github.com/jemmel/kiverbrauch.git "$env:APPDATA\Elgato\StreamDeck\Plugins\de.janemmel.kiverbrauch.sdPlugin"
cd "$env:APPDATA\Elgato\StreamDeck\Plugins\de.janemmel.kiverbrauch.sdPlugin"
pnpm install
```

Restart the Stream Deck app.

## Language

The plugin follows the language of the Stream Deck app: German, English, Spanish, French, Japanese, Korean, and Chinese (simplified and traditional).

## Try one provider

From the plugin folder, with that tool already signed in:

```powershell
pnpm claude
pnpm chatgpt
pnpm grok
pnpm agy
```

## License

The project's own code is dedicated under [CC0 1.0](LICENSE).

The four logo paths in `bin/images.js` come from `@lobehub/icons-static-svg` 1.107.0 and stay under the MIT license, Copyright (c) 2023 LobeHub.

The names and logo shapes of Claude, ChatGPT, Grok, and agy/Antigravity belong to their owners.
