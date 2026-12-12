'use strict';

// Returns the source of top-level declarations (function/const/let) by name.
// Relies on Prettier formatting: a declaration starts at column 0 and its body
// is indented, ending with a closing bracket at column 0.
function block(lines, start, label) {
  if (start === -1) throw Error(`Declaration not found: ${label}`);
  let end = start;
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    if (line === '' || /^\s/.test(line)) continue;
    if (/^[}\])]/.test(line)) end = i;
    break;
  }
  return lines.slice(start, end + 1).join('\n');
}

// Top-level statement whose first line starts with the given text.
function statement(source, prefix) {
  const lines = source.split('\n');
  return block(
    lines,
    lines.findIndex(line => line.startsWith(prefix)),
    prefix
  );
}

function extract(source, names) {
  const lines = source.split('\n');
  const out = [];
  for (const name of names) {
    const start = lines.findIndex(line =>
      new RegExp(`^(?:async )?(?:function\\*? ${name}\\(|(?:const|let|var) ${name} =)`).test(line)
    );
    out.push(block(lines, start, name));
  }
  return out.join('\n');
}

module.exports = { extract, statement };
