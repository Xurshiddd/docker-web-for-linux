'use strict';

function inspectResources(container) {
  const config = container.HostConfig || {};
  const restart = config.RestartPolicy || {};
  const cpu =
    config.NanoCpus > 0
      ? config.NanoCpus / 1e9
      : config.CpuQuota > 0 && config.CpuPeriod > 0
        ? config.CpuQuota / config.CpuPeriod
        : 0;
  return {
    cpus: cpu,
    memory: config.Memory || 0,
    memorySwap: config.MemorySwap || 0,
    restart: restart.Name || 'no',
    retries: restart.MaximumRetryCount || 0,
    compose: Boolean(container.Config?.Labels?.['com.docker.compose.project'])
  };
}

function updateArgs(id, body, current) {
  if (!/^[a-f0-9]{12,64}$/.test(id) || !body || typeof body !== 'object' || Array.isArray(body)) {
    throw Error('Noto‘g‘ri so‘rov');
  }
  const allowed = ['cpus', 'memory', 'memorySwap', 'restart', 'retries'];
  if (Object.keys(body).some(key => !allowed.includes(key)) || !Object.keys(body).length) {
    throw Error('Resurs maydonlari noto‘g‘ri');
  }
  const args = ['update'];
  if ('cpus' in body) {
    if (
      typeof body.cpus !== 'number' ||
      !Number.isFinite(body.cpus) ||
      body.cpus < 0 ||
      body.cpus > 100000 ||
      !Number.isSafeInteger(body.cpus * 1e9)
    ) {
      throw Error('CPU chegarasi noto‘g‘ri');
    }
    args.push('--cpus', String(body.cpus));
  }
  for (const key of ['memory', 'memorySwap']) {
    if (key in body && (!Number.isSafeInteger(body[key]) || body[key] < (key === 'memorySwap' ? -1 : 0))) {
      throw Error('Xotira chegarasi noto‘g‘ri');
    }
  }
  const memory = body.memory ?? current.memory;
  const swap = body.memorySwap ?? current.memorySwap;
  if ('memory' in body || 'memorySwap' in body) {
    if ((memory !== 0 && memory < 6 * 1024 * 1024) || (swap > 0 && (!memory || swap < memory))) {
      throw Error('Xotira kamida 6 MiB, xotira va swap yig‘indisi esa xotiradan kam bo‘lmasin');
    }
    if ('memory' in body) args.push('--memory', String(memory));
    if ('memorySwap' in body) args.push('--memory-swap', String(swap));
  }
  if ('retries' in body && !('restart' in body)) throw Error('Qayta urinish siyosatini tanlang');
  if ('restart' in body) {
    if (!['no', 'always', 'unless-stopped', 'on-failure'].includes(body.restart))
      throw Error('Qayta ishga tushirish siyosati noto‘g‘ri');
    const retries = body.retries ?? 0;
    if (
      !Number.isSafeInteger(retries) ||
      retries < 0 ||
      retries > 100000 ||
      (body.restart !== 'on-failure' && retries !== 0)
    )
      throw Error('Qayta urinishlar soni noto‘g‘ri');
    args.push('--restart', body.restart === 'on-failure' && retries ? `on-failure:${retries}` : body.restart);
  }
  args.push(id);
  return args;
}

module.exports = { inspectResources, updateArgs };
