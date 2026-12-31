# SignRelay

A Telegram bot that relays messages between signers and non-signers, using the Sign-Speak API.

- Send a video of American Sign Language (under 20 MB) and get English back.
- Type English (up to 300 characters) and get a signing avatar video.
- Send a voice note in English or Igbo (up to 1 minute) and get a signing avatar video. Needs `OPENROUTER_API_KEY`; recordings are sent to OpenRouter.
- Works in private chats and groups.

## Voice (optional)
Send `/voice en`, `yo`, `ig` or `ha` to also get signing translations as audio (YarnGPT), and `/voice off` to stop. Set `YARNGPT_API_KEY`, plus `OPENROUTER_API_KEY` for Yoruba, Igbo and Hausa. Text is sent to those services.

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
