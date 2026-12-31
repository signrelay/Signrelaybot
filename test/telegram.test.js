import { test } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { createHash } from 'node:crypto'
import { telegram } from '../server/telegram.js'

test('video becomes English, text becomes a sign video, strangers are refused', async () => {
  const real = globalThis.fetch
  const sent = []
  globalThis.fetch = async (input, init) => {
    const url = String(input)
    if (url.startsWith('http://127.0.0.1')) return real(input, init)
    if (url.includes('/file/bot') || url === 'https://x/v.mp4') return new Response('video')
    sent.push({ method: url.split('/').pop(), body: init.body })
    return Response.json({ ok: true, result: { file_path: 'a.mp4' } })
  }
  const sign = async (path) => ({ id: '1', status: 'completed', text: 'Hello', output: path.includes('generations') ? { url: 'https://x/v.mp4' } : undefined })
  const app = express().use(telegram({ token: 't', sign, videoInput: async () => ({}), voice: { languages: ['en', 'yo'], translate: async () => 'Bawo', speak: async () => new ArrayBuffer(1) }, listen: async (audio, format) => { assert.equal(format, 'ogg'); return { heard: 'Ụtụtụ ọma', english: 'Good morning' } }, model: 'm', dailySign: 5, dailyReply: 5 }))
  const server = app.listen(0)
  const post = (message, secret = createHash('sha256').update('t').digest('hex')) =>
    real(`http://127.0.0.1:${server.address().port}/api/telegram`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': secret },
      body: JSON.stringify({ message }),
    })
  const settle = () => new Promise((r) => setTimeout(r, 100))
  try {
    assert.equal((await post({}, 'wrong')).status, 401)
    const chat = { id: 1, type: 'private' }
    await post({ chat, video: { file_id: 'f', file_size: 10 } })
    await settle()
    assert.match(sent.at(-1).body, /Hello/)
    await post({ chat, text: 'Thank you' })
    await settle()
    assert.equal(sent.at(-1).method, 'sendVideo')
    await post({ chat, text: '/voice yo' })
    await settle()
    await post({ chat, video: { file_id: 'f', file_size: 10 }, message_id: 3 })
    await settle()
    assert.equal(sent.at(-1).method, 'sendAudio')
    assert.match(sent.at(-2).body, /Yoruba: Bawo/)
    const group = { id: -5, type: 'supergroup' }
    await post({ chat: group, text: 'Hi', message_id: 2 })
    await settle()
    assert.equal(sent.at(-1).method, 'sendVideo')
    await post({ chat, voice: { file_id: 'a', file_size: 10, duration: 2, mime_type: 'audio/ogg' }, message_id: 4 })
    await settle()
    assert.equal(sent.at(-1).method, 'sendVideo')
    assert.equal(sent.at(-1).body.get('caption'), 'Good morning')
    const count = sent.length
    await post({ chat: group, sticker: {} })
    await settle()
    assert.equal(sent.length, count)
  } finally {
    server.close()
    globalThis.fetch = real
  }
})
