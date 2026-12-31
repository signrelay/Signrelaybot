import { createHash, randomUUID } from 'node:crypto'
import express from 'express'
import { NAMES } from './voice.js'

const HELP = 'Use /voice en, yo, ig or ha to also hear translations. Send a short video of American Sign Language (under 20 MB) to get English, ' +
  'or type English (up to 300 characters) to get a signing avatar. Translations can be wrong. ' +
  'You can also send a voice note in English or Igbo (up to 1 minute) to get a signing avatar. ' +
  'Videos and text are sent to Sign-Speak. Recordings are sent to OpenRouter.'

const GROUP_HELP = 'I help signers and non-signers talk here. Signing videos get an English reply, and ' +
  'English messages and English or Igbo voice notes get a signing video. Videos and messages I handle are sent to Sign-Speak, ' +
  'and recordings are sent to OpenRouter. Translations can be wrong.'

/** Telegram bot for private chats and groups, served by webhook. */
export function telegram({ token, url, sign, videoInput, model, dailySign, dailyReply, voice, listen })  {
  const router = express.Router()
  if (!token) return router
  const secret = createHash('sha256').update(token).digest('hex')

  async function call(method, body) {
    const form = body instanceof FormData
    const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: form ? {} : { 'Content-Type': 'application/json' },
      body: form ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    })
    const data = await r.json().catch(() => ({}))
    if (!data.ok) throw new Error(`Telegram ${method} ${r.status}`)
    return data.result
  }
  const say = (chat_id, text) => call('sendMessage', { chat_id, text })

  const chosen = new Map() // chat -> voice language, forgotten on restart

  async function setVoice(chat, lang) {
    if (lang === 'off') { chosen.delete(chat); return say(chat, 'Voice is off.') }
    if (!voice?.languages.includes(lang))
      return say(chat, voice ? `Use /voice ${voice.languages.join(', ')} or off.` : 'Voice is not set up on this bot.')
    chosen.set(chat, lang)
    return say(chat, 'Voice is on. Signing translations will also be sent as audio.')
  }

  async function speakReply(chat, text, lang, message_id) {
    try {
      const audio = await voice.speak(text, lang)
      const form = new FormData()
      form.append('chat_id', String(chat))
      form.append('reply_parameters', JSON.stringify({ message_id, allow_sending_without_reply: true }))
      form.append('audio', new Blob([audio], { type: 'audio/mpeg' }), 'voice.mp3')
      await call('sendAudio', form)
    } catch (e) {
      console.error('Voice', e.message)
      await say(chat, 'The voice is unavailable right now.')
    }
  }

  // Daily caps protect the API credit: per chat and for everyone together
  let day = ''
  const used = new Map()
  function allow(kind, chat, total) {
    const today = new Date().toISOString().slice(0, 10)
    if (today !== day) { day = today; used.clear() }
    const mine = used.get(`${kind}:${chat}`) ?? 0
    const all = used.get(kind) ?? 0
    if (mine >= (chat < 0 ? 30 : 10) || all >= total) return false
    used.set(`${kind}:${chat}`, mine + 1).set(kind, all + 1)
    return true
  }

  async function finished(path, job) {
    for (let i = 0; i < 90; i++) {
      if (job.status === 'completed') return job
      if (['failed', 'cancelled', 'expired'].includes(job.status)) break
      await new Promise((r) => setTimeout(r, 2000))
      job = await sign(`${path}/${job.id}`)
    }
    throw new Error('Translation did not finish')
  }

  const start = (path, body) => sign(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
    body: JSON.stringify(body),
  })

  async function toEnglish(chat, clip, { message_id }) {
    if (clip.file_size > 20e6) return say(chat, 'That video is over 20 MB. Send a shorter clip.')
    if (!allow('sign', chat, dailySign)) return say(chat, 'The daily limit is reached. Try again tomorrow.')
    await say(chat, 'Translating your signing…')
    const file = await call('getFile', { file_id: clip.file_id })
    const r = await fetch(`https://api.telegram.org/file/bot${token}/${file.file_path}`, { signal: AbortSignal.timeout(60_000) })
    if (!r.ok) throw new Error('Video download failed')
    const input = await videoInput(Buffer.from(await r.arrayBuffer()), clip.mime_type || 'video/mp4')
    const job = await finished('/sign/translations', await start('/sign/translations', { model, input }))
    const lang = job.text ? chosen.get(chat) : undefined
    let local = ''
    if (lang && lang !== 'en') {
      local = await voice.translate(job.text, lang).catch((e) => { console.error('Voice', e.message); return '' })
    }
    const extra = !lang || lang === 'en' ? '' : `\n\n${NAMES[lang]}: ${local || 'translation unavailable right now.'}`
    await call('sendMessage', {
      chat_id: chat,
      reply_parameters: { message_id, allow_sending_without_reply: true },
      text: job.text ? `${job.text}${extra}\n\n(Machine translation. Check it before relying on it.)` : 'No signing was recognised.',
    })
    const spoken = lang === 'en' ? job.text : local
    if (spoken) await speakReply(chat, spoken, lang, message_id)
  }

  async function toSign(chat, text, { message_id }) {
    if (text.length > 300) return say(chat, 'Keep it under 300 characters.')
    if (!allow('reply', chat, dailyReply)) return say(chat, 'The daily limit is reached. Try again tomorrow.')
    await say(chat, 'Making the sign language video…')
    const job = await finished('/sign/generations',
      await start('/sign/generations', { model: 'slg.3.md', avatar: 'default-female', input: { text } }))
    const r = await fetch(job.output.url, { signal: AbortSignal.timeout(60_000) })
    if (!r.ok) throw new Error('Avatar download failed')
    const form = new FormData()
    form.append('chat_id', String(chat))
    form.append('caption', text)
    form.append('reply_parameters', JSON.stringify({ message_id, allow_sending_without_reply: true }))
    form.append('video', new Blob([await r.arrayBuffer()], { type: 'video/mp4' }), 'sign.mp4')
    await call('sendVideo', form)
  }

  const FORMATS = { 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/wav': 'wav', 'audio/x-wav': 'wav' }

  async function fromSpeech(chat, clip, message) {
    const { message_id } = message
    if (!listen) return say(chat, 'Audio translation is not set up on this bot.')
    const format = FORMATS[clip.mime_type || 'audio/ogg']
    if (!format) return say(chat, 'Send a voice note, MP3, M4A or WAV.')
    if (clip.file_size > 5e6 || clip.duration > 60) return say(chat, 'Keep recordings under 1 minute and 5 MB.')
    if (!allow('listen', chat, dailyReply)) return say(chat, 'The daily limit is reached. Try again tomorrow.')
    const file = await call('getFile', { file_id: clip.file_id })
    const r = await fetch(`https://api.telegram.org/file/bot${token}/${file.file_path}`, { signal: AbortSignal.timeout(60_000) })
    if (!r.ok) throw new Error('Audio download failed')
    const speech = await listen(Buffer.from(await r.arrayBuffer()), format)
    if (!speech) return say(chat, 'I could not hear English or Igbo speech.')
    await call('sendMessage', {
      chat_id: chat,
      reply_parameters: { message_id, allow_sending_without_reply: true },
      text: `Heard: ${speech.heard.slice(0, 1000)}\n\nEnglish: ${speech.english.slice(0, 1000)}`,
    })
    await toSign(chat, speech.english, message)
  }

  async function handle(message) {
    const type = message?.chat?.type
    if (!['private', 'group', 'supergroup'].includes(type) || message.from?.is_bot) return
    const group = type !== 'private'
    const chat = message.chat.id
    const { text, video, video_note, document } = message
    const clip = video || video_note || (document?.mime_type?.startsWith('video/') ? document : null)
    const speech = message.voice || message.audio || (document?.mime_type?.startsWith('audio/') ? document : null)
    try {
      const command = text?.match(/^\/voice(?:@\w+)?(?:\s+(\w+))?/)
      if (command) await setVoice(chat, command[1]?.toLowerCase())
      else if (clip) await toEnglish(chat, clip, message)
      else if (speech) await fromSpeech(chat, speech, message)
      else if (text && !text.startsWith('/') && text.trim()) await toSign(chat, text.trim(), message)
      // In a group, stay quiet about stickers, photos and other chatter
      else if (!group) await say(chat, HELP)
      else if (/^\/(start|help)\b/.test(text ?? '') || message.new_chat_members?.some((m) => String(m.id) === token.split(':')[0]))
        await say(chat, GROUP_HELP)
    } catch (e) {
      console.error('Bot', e.message)
      await say(chat, 'Something went wrong. Please try again.').catch(() => {})
    }
  }

  router.post('/api/telegram', express.json({ limit: '100kb' }), (req, res) => {
    if (req.get('x-telegram-bot-api-secret-token') !== secret) return res.sendStatus(401)
    res.sendStatus(200) // answer at once so Telegram does not send it again
    handle(req.body?.message)
  })

  if (url) {
    call('setWebhook', { url: `${url}/api/telegram`, secret_token: secret, allowed_updates: ['message'] })
      .then(() => console.log('Telegram webhook set'), (e) => console.error(e.message))
  }
  return router
}
