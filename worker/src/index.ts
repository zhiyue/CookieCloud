import { Hono } from 'hono';
import { cors } from 'hono/cors';
import CryptoJS from 'crypto-js';

type Bindings = {
  COOKIE_STORE: KVNamespace;
  API_ROOT?: string;
};

const app = new Hono<{ Bindings: Bindings }>();
app.use('*', cors());

// GET / — Hello World
app.get('/', (c) => {
  const api_root = c.env.API_ROOT ? c.env.API_ROOT.trim().replace(/\/+$/, '') : '';
  return c.text('Hello World!' + `API ROOT = ${api_root}`);
});

// GET /health — health check
app.get('/health', (c) => {
  return c.json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    uptime: Math.floor(Date.now() / 1000),
  });
});

// POST /update — store encrypted cookie data
app.post('/update', async (c) => {
  try {
    const body = await c.req.json<{ encrypted?: string; uuid?: string; crypto_type?: string }>();
    const { encrypted, uuid, crypto_type = 'legacy' } = body;

    if (!encrypted || !uuid) {
      return c.text('Bad Request', 400);
    }

    const content = JSON.stringify({ encrypted, crypto_type });
    await c.env.COOKIE_STORE.put(uuid, content);

    // Verify write by reading back
    const verify = await c.env.COOKIE_STORE.get(uuid);
    if (verify === content) {
      return c.json({ action: 'done' });
    } else {
      return c.json({ action: 'error' });
    }
  } catch (error) {
    console.error('update error:', error);
    return c.text('Internal Serverless Error', 500);
  }
});

// GET/POST /get/:uuid — retrieve and optionally decrypt cookie data
app.all('/get/:uuid', async (c) => {
  try {
    const uuid = c.req.param('uuid');
    const crypto_type_query = c.req.query('crypto_type');

    if (!uuid) {
      return c.text('Bad Request', 400);
    }

    const raw = await c.env.COOKIE_STORE.get(uuid);
    if (raw === null) {
      return c.text('Not Found', 404);
    }

    let data: { encrypted: string; crypto_type?: string };
    try {
      data = JSON.parse(raw);
    } catch {
      return c.text('Internal Serverless Error', 500);
    }

    if (!data) {
      return c.text('Internal Serverless Error', 500);
    }

    // Check if a password was passed in the request body
    let password: string | undefined;
    try {
      const body = await c.req.json<{ password?: string }>();
      password = body?.password;
    } catch {
      // No JSON body or no password field — that's fine
      password = undefined;
    }

    if (password) {
      const useCryptoType = crypto_type_query || data.crypto_type || 'legacy';
      const parsed = cookieDecrypt(uuid, data.encrypted, password, useCryptoType);
      return c.json(parsed);
    } else {
      return c.json(data);
    }
  } catch (error) {
    console.error('get error:', error);
    return c.text('Internal Serverless Error', 500);
  }
});

// 404 handler
app.notFound((c) => {
  const url = new URL(c.req.url);
  return c.json(
    {
      error: 'Not Found',
      message: `The requested URL ${url.pathname} was not found on this server.`,
      path: url.pathname,
      method: c.req.method,
      timestamp: new Date().toISOString(),
    },
    404
  );
});

// Error handler
app.onError((err, c) => {
  console.error('Unhandled Error:', err);
  return c.text('Internal Serverless Error', 500);
});

/**
 * Decrypt cookie data.
 * Mirrors the cookie_decrypt function in api/app.js exactly.
 */
function cookieDecrypt(
  uuid: string,
  encrypted: string,
  password: string,
  cryptoType: string = 'legacy'
): unknown {
  if (cryptoType === 'aes-128-cbc-fixed') {
    // Standard AES-128-CBC with fixed zero IV
    const hash = CryptoJS.MD5(uuid + '-' + password).toString();
    const the_key = hash.substring(0, 16);
    const fixedIv = CryptoJS.enc.Hex.parse('00000000000000000000000000000000'); // 16 zero bytes
    const options = {
      iv: fixedIv,
      mode: CryptoJS.mode.CBC,
      padding: CryptoJS.pad.Pkcs7,
    };
    const decrypted = CryptoJS.AES.decrypt(
      encrypted,
      CryptoJS.enc.Utf8.parse(the_key),
      options
    ).toString(CryptoJS.enc.Utf8);
    return JSON.parse(decrypted);
  } else {
    // Legacy algorithm
    const the_key = CryptoJS.MD5(uuid + '-' + password).toString().substring(0, 16);
    const decrypted = CryptoJS.AES.decrypt(encrypted, the_key).toString(CryptoJS.enc.Utf8);
    return JSON.parse(decrypted);
  }
}

export default app;
