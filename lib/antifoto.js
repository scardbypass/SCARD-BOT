const { downloadMediaMessage, jidNormalizedUser } = require('baileys');
const db = require('../lib/database');
const seen = new Set();
const last = new Map();
const busy = new Set();
const key = chat => 'antiFoto:' + chat;
const norm = jid => jid ? jidNormalizedUser(jid) : '';
async function command({sock,msg,chat,body,isOwner}) {
  const match = /^\/anti\s+foto(?:\s+(on|off|status))?$/i.exec(body);
  if (!match) return false;
  const reply = text => sock.sendMessage(chat,{text},{quoted:msg});
  if (!chat.endsWith('@g.us')) { await reply('Khusus grup.'); return true; }
  if (!isOwner) {
    const meta = await sock.groupMetadata(chat);
    const ids = [msg.key.participant,msg.key.participantAlt].map(norm).filter(Boolean);
    if (!meta.participants.some(p => p.admin && [p.id,p.lid,p.phoneNumber].map(norm).some(id=>id && ids.includes(id)))) {
      await reply('Khusus admin grup atau owner.'); return true;
    }
  }
  const action = (match[1] || 'status').toLowerCase();
  if (action !== 'status') db.setSetting(key(chat),action === 'on');
  const enabled = db.getSetting(key(chat),false);
  await reply('Anti foto: '+(enabled?'🟢 ON — foto/video biasa dapat dikirim ulang otomatis. Media sekali lihat tidak dibuka.':'🔴 OFF'));
  return true;
}
async function handle(sock,msg,updateType) {
  const chat = msg.key.remoteJid || '';
  if (updateType !== 'notify' || msg.key.fromMe || !chat.endsWith('@g.us') || !db.getSetting(key(chat),false)) return false;
  const m = msg.message;
  if (!m || m.ephemeralMessage || m.viewOnceMessage || m.viewOnceMessageV2 || m.viewOnceMessageV2Extension) return false;
  const type = m.imageMessage ? 'image' : m.videoMessage ? 'video' : null;
  if (!type) return false;
  const media = m[type+'Message'];
  if (media.viewOnce || media.contextInfo?.expiration || media.gifPlayback) return false;
  const size = Number(media.fileLength);
  if (!Number.isFinite(size) || size <= 0 || size > 20*1024*1024) return false;
  const id = chat+':'+msg.key.id;
  if (!msg.key.id || seen.has(id) || busy.size >= 2 || busy.has(chat) || Date.now()-(last.get(chat)||0)<5000) return false;
  seen.add(id); if(seen.size>1000)seen.delete(seen.values().next().value);
  busy.add(chat); last.set(chat,Date.now());
  if(last.size>1000)last.delete(last.keys().next().value);
  try {
    const stream = await downloadMediaMessage(msg,'stream',{});
    const chunks=[]; let total=0;
    for await (const chunk of stream) {
      total+=chunk.length;
      if(total>20*1024*1024) { stream.destroy?.(); return false; }
      chunks.push(chunk);
    }
    if (!db.getSetting(key(chat),false)) return false;
    await sock.sendMessage(chat,{[type]:Buffer.concat(chunks)},{quoted:msg});
    return true;
  } catch { console.warn('[ANTI FOTO] Media reply failed'); return false; }
  finally { busy.delete(chat); }
}
module.exports={command,handle};
