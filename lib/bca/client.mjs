import { parseBalance } from './balance.mjs';
import { parseMutation } from './mutation.mjs';

async function readPage(page, account, parser) {
  for (const frame of page.frames()) {
    try {
      const html = await frame.content();
      return parser(html, account);
    } catch {
      continue;
    }
  }

  throw new Error('Halaman rekening tidak ditemukan');
}

export async function readBalance(page, account) {
  const result = await readPage(
    page, account, parseBalance
  );

  return {
    ok: true,
    ...result,
    currency: 'IDR'
  };
}

export async function readMutation(page, account) {
  return readPage(page, account, parseMutation);
}
