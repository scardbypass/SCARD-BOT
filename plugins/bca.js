let running = false;
module.exports = {
  commands: ['bca'],
  registered: true,
  ownerOnly: true,
  menu: 'bca',
  async run({msg, reply, args = [], isOwner}) {
    if (msg?.key?.fromMe || isOwner !== true || !/@(?:s\.whatsapp\.net|lid)$/.test(msg?.key?.remoteJid || '')) return;
    const tokens = args.map(x => String(x).toLowerCase());
    const [action, account, ...period] = tokens;
    const balance = !tokens.length || (tokens.length === 1 && /^(all|[1-9]\d*)$/.test(action));
    const help = tokens.length === 1 && action === 'help';
    const status = tokens.length === 1 && action === 'status';
    const mutation = action === 'mutasi';
    if (!balance && !help && !status && !mutation) return;
    if (help) return reply('🏦 *Menu rekening*\n• bca\n• bca 1\n• bca status\n• bca mutasi\n• bca mutasi 1 10\n• bca mutasi all 7d\n• bca mutasi all 30d\nPDF belum terhubung.');
    if (status) return reply('🏦 *Status rekening*\nKonfigurasi: ' + (process.env.BCA_ENABLED === 'true' ? 'aktif' : 'nonaktif') + '\nAdapter saldo tersedia; login belum diuji.');
    if (process.env.BCA_ENABLED !== 'true') return reply('⚠️ Layanan BCA belum diaktifkan.');
    if (running) return reply('⚠️ Pengecekan sedang berjalan.');
    running = true;
    const send = async text => {
      try { await reply(text); return true; }
      catch { console.warn('[BCA] WhatsApp reply failed; no resend'); return false; }
    };
    try {
    if (balance) {
      const env = {...process.env};
      if (action && action !== 'all') {
        if (!['1','2','3'].includes(action) || env['BCA_'+action+'_ENABLED'] !== 'true') return reply('Rekening tidak aktif atau tidak tersedia.');
        for (const key of Object.keys(env)) {
          const m = /^BCA_(\d+)_ENABLED$/.exec(key);
          if (m && m[1] !== action) env[key] = 'false';
        }
      }
      try {
        const {checkBca} = await import('../lib/bca/service.mjs');
        const {fetchBalance} = await import('../lib/bca/live-balance.mjs');
        return await send(await checkBca(env, fetchBalance, () => send('⏳ Sedang melakukan pengecekan saldo BCA...')));
      } catch {
        return send('⚠️ Modul saldo gagal dijalankan. Periksa dependency VPS.');
      }
    }
    if (mutation) {
      if (tokens.includes('pdf')) return reply('⚠️ PDF mutasi belum terhubung.');
      const selection=account||'all';
      const dayToken=period.find(x=>/^\d+d$/.test(x));
      const days=dayToken?Number(dayToken.slice(0,-1)):1;
      const limits=period.filter(x=>x!==dayToken);
      const limit=limits.length?Number(limits[0]):5;
      if(!/^(all|[123])$/.test(selection)||period.length>2||limits.length>1||!Number.isInteger(days)||days<1||days>31||!Number.isInteger(limit)||limit<1||limit>20)return reply('Gunakan bca mutasi [all/1/2/3] [1-20] [1d-31d].');
      try{
        const {statement}=await import('../lib/bca/statement.mjs');
        if (!await send('⏳ Sedang mengambil mutasi BCA...')) return;
        return await send(await statement(process.env,selection,limit,days));
      }catch{return send('⚠️ Modul mutasi gagal dijalankan.');}
    }
    }finally{running=false;}
  }
};
