# SignRelay

A Telegram bot that relays messages between signers and non-signers, using the Sign-Speak API.

- Send a video of American Sign Language (under 20 MB) and get English back.
- Type English (up to 300 characters) and get a signing avatar video.
- Works in private chats and groups.

## Run
1. Create a bot with [@BotFather](https://t.me/BotFather).
2. Copy `.env.example` to `.env` and fill in the two keys and `PUBLIC_URL`.
3. `npm install && npm start`

## Deploy on Render
New, then Blueprint, pick this repo, and enter `SIGNSPEAK_API_KEY` and `TELEGRAM_BOT_TOKEN`.

## Groups
In @BotFather use `/setprivacy` and choose Disable, then add the bot. It then sees all group messages and sends the videos and text it translates to Sign-Speak, so tell members first.

## Limits
Translations can be wrong, so check anything important. ASL and English only. The server does not store messages.
