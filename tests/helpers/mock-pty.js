'use strict';
// HTTP testlar terminal ochmaydi; tasodifiy terminal chaqiruvi hostga chiqmasin.
const Module = require('module');
const load = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === 'node-pty') {
    return {
      spawn() {
        throw new Error('Terminal integration testda o‘chirilgan');
      }
    };
  }
  return load.call(this, request, parent, isMain);
};
