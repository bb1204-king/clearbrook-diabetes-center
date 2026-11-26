const https = require('https');
const { URL } = require('url');

const API_BASE = 'https://clearbrook.suishoufu.com';
const REQUEST_TIMEOUT = 8000;

// 只允许小程序需要的接口，避免云函数被当成任意代理使用
const ALLOWED = [
  { method: 'POST', pattern: /^\/api\/login$/ },
  { method: 'POST', pattern: /^\/api\/logout$/ },
  { method: 'GET', pattern: /^\/api\/me$/ },
  { method: 'GET', pattern: /^\/api\/dashboard$/ },
  { method: 'GET', pattern: /^\/api\/patients\/\d+$/ },
  { method: 'GET', pattern: /^\/api\/patients\/\d+\/readings$/ },
  { method: 'POST', pattern: /^\/api\/patients\/\d+\/readings$/ },
  { method: 'GET', pattern: /^\/api\/patients\/\d+\/nutrition$/ },
  { method: 'POST', pattern: /^\/api\/patients\/\d+\/nutrition$/ },
  { method: 'GET', pattern: /^\/api\/patients\/\d+\/insulin$/ },
  { method: 'POST', pattern: /^\/api\/patients\/\d+\/insulin$/ },
  { method: 'GET', pattern: /^\/api\/patients\/\d+\/complications$/ },
  { method: 'GET', pattern: /^\/api\/appointments$/ },
];

function json(status, payload) {
  return { status, data: payload };
}

function request(method, path, body, token) {
  return new Promise((resolve) => {
    const url = new URL(API_BASE + path);
    const payload = body ? JSON.stringify(body) : '';
    const headers = {
      'Content-Type': 'application/json',
      'User-Agent': 'ClearbrookMiniProgram/1.0',
    };
    if (payload) {
      headers['Content-Length'] = Buffer.byteLength(payload);
    }
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    let settled = false;
    let timer = null;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve(value);
    };

    console.log('[api] request', method, url.pathname + url.search);

    const req = https.request(
      {
        hostname: url.hostname,
        port: 443,
        path: url.pathname + url.search,
        method,
        headers,
        timeout: REQUEST_TIMEOUT,
      },
      (res) => {
        let raw = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          raw += chunk;
        });
        res.on('end', () => {
          let data = null;
          try {
            data = raw ? JSON.parse(raw) : null;
          } catch (error) {
            data = { error: { message: raw || '服务端返回了非 JSON 响应' } };
          }
          console.log('[api] response', res.statusCode || 0, method, url.pathname);
          finish({ status: res.statusCode || 0, data });
        });
      }
    );

    timer = setTimeout(() => {
      console.error('[api] timeout', method, url.pathname);
      req.destroy();
      finish(json(504, { error: { message: '连接 Clearbrook 服务超时，请稍后重试' } }));
    }, REQUEST_TIMEOUT);

    req.on('timeout', () => {
      req.destroy(new Error('请求超时'));
    });
    req.on('error', (error) => {
      console.error('[api] error', error.message);
      finish(json(502, { error: { message: `无法连接 Clearbrook 服务：${error.message}` } }));
    });

    if (payload) {
      req.write(payload);
    }
    req.end();
  });
}

exports.main = async (event) => {
  try {
    const method = String(event.method || 'GET').toUpperCase();
    const rawPath = String(event.path || '');
    if (!rawPath.startsWith('/api/')) {
      return json(400, { error: { message: '非法路径' } });
    }

    const url = new URL(API_BASE + rawPath);
    const allowed = ALLOWED.some(
      (rule) => rule.method === method && rule.pattern.test(url.pathname)
    );
    if (!allowed) {
      return json(403, { error: { message: '该接口不在小程序允许范围内' } });
    }

    const body = event.body && typeof event.body === 'object' ? event.body : null;
    return await request(method, url.pathname + url.search, body, event.token);
  } catch (error) {
    return json(500, { error: { message: error.message || '云函数内部错误' } });
  }
};
