'use strict';
const fs = require('fs');
const MAX_SIZE = 10 * 1024 * 1024;
function append(file, line) {
  let size = 0;
  try {
    size = fs.statSync(file).size;
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  if (size > MAX_SIZE) {
    for (let i = 5; i >= 1; i--) {
      const source = i === 1 ? file : file + '.' + (i - 1);
      try {
        fs.renameSync(source, file + '.' + i);
      } catch (e) {
        if (e.code !== 'ENOENT') throw e;
      }
    }
  }
  fs.appendFileSync(file, line, { mode: 0o600 });
}
module.exports = { append, MAX_SIZE };
