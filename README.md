# SignRelay

A Telegram bot that relays messages between signers and non-signers, using the Sign-Speak API.

- Send a video of American Sign Language (under 20 MB) and get English back.
- Type English (up to 300 characters) and get a signing avatar video.
- Send a voice note in English or Igbo (up to 1 minute) and get a signing avatar video. Needs `OPENROUTER_API_KEY`; recordings are sent to OpenRouter.
- Works in private chats and groups.

## Try it
[Watch the demo video](https://youtube.com/shorts/L5e_bRlnj0k)

The free server sleeps when idle. First open https://signrelay.onrender.com/api/health and wait until it shows `"telegram":true` (about a minute). Then message [@signrelay_bot](https://t.me/signrelay_bot). Send `/voice ig` again if you want Igbo, as the choice is cleared after sleep.

## Voice and languages (optional)
Send `/voice en`, `yo`, `ig` or `ha` to also hear signing translations as audio (YarnGPT). For `yo`, `ig` and `ha`, the reply also shows the text in that language under the English. `/voice off` stops it. The choice is forgotten when the server restarts.

English audio needs `YARNGPT_API_KEY`. Yoruba, Igbo and Hausa also need `OPENROUTER_API_KEY`. Text is sent to those services.

English and Igbo voice notes need only `OPENROUTER_API_KEY`. The bot shows what it heard and the English it will sign.

The default model is `google/gemini-3-flash-preview`; set `OPENROUTER_MODEL` to change it.

## Run
1. Create a bot with [@BotFather](https://t.me/BotFather).
2. Copy `.env.example` to `.env` and fill in the two keys and `PUBLIC_URL`.
3. `npm install && npm start`

## Deploy on Render
New, then Blueprint, pick this repo, and enter `SIGNSPEAK_API_KEY` and `TELEGRAM_BOT_TOKEN`.

## Groups
In @BotFather use `/setprivacy` and choose Disable, then add the bot. It then sees all group messages and sends the videos and text it translates to Sign-Speak, so tell members first.

## Limits
Translations can be wrong, so check anything important. Signing is ASL only; typed messages are English only. The server does not store messages.
