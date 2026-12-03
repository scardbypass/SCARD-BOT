const { jidNormalizedUser } = require('baileys');
const db = require('../lib/database');
const seen = new Set();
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
  await reply('Anti foto: '+(enabled?'🟢 ON — deteksi foto/video sekali lihat. Media biasa diabaikan.':'🔴 OFF'));
  return true;
}
async function handle(sock,msg,updateType) {
  const chat = msg.key.remoteJid || '';
  if (updateType !== 'notify' || msg.key.fromMe || !chat.endsWith('@g.us') || !db.getSetting(key(chat),false)) return false;
  const m = msg.message;
  if (!m) return false;
  const wrapped = m.viewOnceMessage?.message || m.viewOnceMessageV2?.message || m.viewOnceMessageV2Extension?.message;
  const media = wrapped || m;
  const type = media.imageMessage && (wrapped || media.imageMessage.viewOnce) ? 'foto' :
    media.videoMessage && (wrapped || media.videoMessage.viewOnce) ? 'video' : null;
  if (!type) return false;
  const id = chat+':'+msg.key.id;
  if (!msg.key.id || seen.has(id)) return false;
  seen.add(id);
  if (seen.size > 1000) seen.delete(seen.values().next().value);
  try {
    await sock.sendMessage(chat,{text:'Silakan kirim ulang sebagai '+type+' biasa.'},{quoted:msg});
    return true;
  } catch { console.warn('[ANTI FOTO] Notice failed'); return false; }
}
module.exports={command,handle};
