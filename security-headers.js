'use strict';
const CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'";
function headers(req) {
  const result = {
    'Content-Security-Policy': CSP,
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Cross-Origin-Opener-Policy': 'same-origin'
  };
  if (
    req.socket?.encrypted ||
    String(req.headers['x-forwarded-proto'] || '').toLowerCase() === 'https' ||
    (process.env.PUBLIC_ORIGIN || '').split(',').some(x => x.trim().toLowerCase().startsWith('https://'))
  )
    result['Strict-Transport-Security'] = 'max-age=31536000';
  return result;
}
function apply(req, res) {
  for (const [name, value] of Object.entries(headers(req))) res.setHeader(name, value);
}
module.exports = { headers, apply };
