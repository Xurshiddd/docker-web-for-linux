'use strict';

// Only explicitly reviewed routes are available to non-admin roles.
// Unknown routes, including new write endpoints, are admin-only.
const rules = [
  { method: 'GET', path: /^\/api\/tokens$/, roles: ['operator', 'viewer'] },
  { method: 'POST', path: /^\/api\/tokens$/, roles: ['operator', 'viewer'] },
  { method: 'DELETE', path: /^\/api\/tokens\/[0-9a-f-]{36}$/, roles: ['operator', 'viewer'] },
  { method: 'GET', path: /^\/api\/auth\/(?:me|sessions)$/, roles: ['operator', 'viewer'] },
  {
    method: 'POST',
    path: /^\/api\/auth\/(?:password|sudo|logout|sessions\/revoke|sessions\/revoke-others)$/,
    roles: ['operator', 'viewer']
  },
  { method: 'GET', path: /^\/api\/(?:status|monitoring|storage|stats)$/, roles: ['operator', 'viewer'] },
  {
    method: 'GET',
    path: /^\/api\/host\/(?:summary|history|processes|ports|services|timers)$/,
    roles: ['operator', 'viewer']
  },
  { method: 'GET', path: /^\/api\/containers\/[a-f0-9]{12,64}\/inspect$/, roles: ['operator', 'viewer'] },
  { method: 'GET', path: /^\/api\/(?:containers|projects)\/[^/]+\/logs$/, roles: ['operator'] },
  { method: 'POST', path: /^\/api\/(?:containers|projects)\/[^/]+\/(?:start|stop|restart)$/, roles: ['operator'] },
  { method: 'POST', path: /^\/api\/backups$/, roles: ['operator'] },
  { method: 'POST', path: /^\/api\/backups\/schedules\/[a-f0-9-]{36}\/run$/, roles: ['operator'] }
];

function allowed(role, method, pathname) {
  if (role === 'admin') return true;
  if (!['operator', 'viewer'].includes(role)) return false;
  return rules.some(rule => rule.method === method && rule.path.test(pathname) && rule.roles.includes(role));
}

module.exports = { allowed, rules };
