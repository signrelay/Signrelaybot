import express from 'express'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { voice, listener } from './voice.js'
import { telegram } from './telegram.js'

const envFile = fileURLToPath(new URL('../.env', import.meta.url))
if (existsSync(envFile)) process.loadEnvFile(envFile)

const {
  SIGNSPEAK_API_KEY: signKey,
  TELEGRAM_BOT_TOKEN: token,
  SIGN_MODEL = 'iris.5.gaze',
  DAILY_SIGN_LIMIT = 200,
  DAILY_REPLY_LIMIT = 200,
  PORT = 3001,
  YARNGPT_API_KEY: yarnKey,
  OPENROUTER_API_KEY: routerKey,
  OPENROUTER_MODEL = 'google/gemini-3-flash-preview',
} = process.env

const SIGN_API = 'https://api.sign-speak.com/v1'

async function sign(path, init = {}) {
  if (!signKey) throw new Error('SIGNSPEAK_API_KEY is not set')
  const r = await fetch(SIGN_API + path, {
    ...init,
    headers: { Authorization: `Bearer ${signKey}`, ...init.headers },
    signal: AbortSignal.timeout(60_000),
  })
  const data = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(`Sign-Speak ${r.status} ${data.error?.message ?? ''}`)
  return data
}

// Inline data is only accepted for small clips, so larger ones are uploaded first
async function videoInput(video, type) {
  if (video.length <= 5e6) return { data: video.toString('base64'), mime_type: type }
  const form = new FormData()
  form.append('purpose', 'input') // must come before the file
  form.append('file', new Blob([video], { type }), type.includes('webm') ? 'clip.webm' : 'clip.mp4')
  let file = await sign('/files', { method: 'POST', body: form })
  for (let i = 0; i < 30 && file.status === 'processing'; i++) {
    await new Promise((r) => setTimeout(r, 2000))
    file = await sign(`/files/${file.id}`)
  }
  if (file.status !== 'ready') throw new Error('The video could not be processed')
  return { file_id: file.id }
}

const app = express()
app.get('/api/health', (req, res) => res.json({ signspeak: Boolean(signKey), telegram: Boolean(token) }))
app.use(telegram({
  token,
  url: process.env.RENDER_EXTERNAL_URL || process.env.PUBLIC_URL,
  sign,
  videoInput,
  listen: listener({ routerKey, model: OPENROUTER_MODEL }),
  voice: voice({ yarnKey, routerKey, model: OPENROUTER_MODEL }),
  model: SIGN_MODEL,
  dailySign: Number(DAILY_SIGN_LIMIT),
  dailyReply: Number(DAILY_REPLY_LIMIT),
}))
app.listen(PORT, () => console.log(`SignRelay on port ${PORT}`))
