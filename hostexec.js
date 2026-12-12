'use strict';
const { spawn, execFile } = require('child_process'),
  crypto = require('crypto');
/** Docker socket access already grants host root privileges, so a privileged chroot needs no sudo. */
function hostSpawnArgs(argv, { tty = false } = {}) {
  if (!Array.isArray(argv) || !argv.length || argv.some(x => typeof x !== 'string' || x.includes('\0')))
    throw Error('Host buyrug‘i noto‘g‘ri');
  return [
    'run',
    '--rm',
    tty ? '-it' : '-i',
    '--name',
    `dd-host-${crypto.randomBytes(6).toString('hex')}`,
    '--label',
    'docker-dashboard.hostexec=1',
    '--privileged',
    '--pid=host',
    '--network=host',
    '--ipc=host',
    '--uts=host',
    '-v',
    '/:/host',
    'alpine:3.21',
    'chroot',
    '/host',
    ...argv
  ];
}
function defaultRunner(args, { timeout, input, maxBuffer, onOutput }) {
  return new Promise((resolve, reject) => {
    const child = spawn('docker', args, { stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = [],
      stderr = [],
      size = 0,
      done = false;
    const finish = (err, result) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      err ? reject(err) : resolve(result);
    };
    const name = args[args.indexOf('--name') + 1],
      killContainer = () => {
        child.kill('SIGKILL');
        if (name) execFile('docker', ['rm', '-f', name], () => {});
      };
    const timer = setTimeout(() => {
      killContainer();
      finish(Error('Host buyrug‘i vaqti tugadi'));
    }, timeout);
    for (const [stream, list] of [
      [child.stdout, stdout],
      [child.stderr, stderr]
    ])
      stream.on('data', chunk => {
        if (onOutput) onOutput(chunk.toString());
        size += chunk.length;
        if (size > maxBuffer) {
          killContainer();
          finish(Error('Host buyrug‘i javobi juda katta'));
        } else list.push(chunk);
      });
    child.on('error', e => finish(Error('Host buyrug‘i ishga tushmadi: ' + e.message)));
    child.on('close', code =>
      finish(null, { stdout: Buffer.concat(stdout).toString(), stderr: Buffer.concat(stderr).toString(), code })
    );
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
}
let runner = defaultRunner;
function setRunner(fn) {
  runner = fn || defaultRunner;
}
async function hostExec(argv, { timeout = 30000, input, maxBuffer = 10 * 1024 * 1024, onOutput } = {}) {
  const result = await runner(hostSpawnArgs(argv), { timeout, input, maxBuffer, onOutput });
  if (result.code !== 0)
    throw Error('Host buyrug‘i bajarilmadi: ' + (result.stderr || `kod ${result.code}`).slice(0, 2048));
  return result;
}
module.exports = { hostExec, hostSpawnArgs, setRunner };

// Streaming transfers must also use the same isolated host execution setup.
function hostStream(argv) {
  const args = hostSpawnArgs(argv);
  const child = spawn('docker', args, { stdio: ['pipe', 'pipe', 'pipe'] });
  const name = args[args.indexOf('--name') + 1];
  child.cancel = () => {
    child.kill('SIGKILL');
    execFile('docker', ['rm', '-f', name], () => {});
  };
  return child;
}
module.exports.hostStream = hostStream;
