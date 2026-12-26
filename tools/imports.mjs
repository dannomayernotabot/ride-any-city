// Added to chunks with lazy imports. Keep Vite's ordinary import and its
// preloads. Older browsers remember a failed URL for the life of the page.
const __files = new Map();
function __load(path, first) {
  if (__files.has(path)) return __files.get(path);
  const p = new Promise((ok, no) => {
    let timer, failed = false;
    const done = m => { clearTimeout(timer); ok(m); };
    const miss = e => {
      if (failed) return no(e);
      failed = true;
      if (timer) { clearTimeout(timer); timer = setTimeout(retry, 700); }
    };
    const retry = () => {
      timer = undefined;
      import(path + '?retry=' + Date.now()).then(done, miss);
    };
    // Let the original finish too. Whichever comes first supplies every caller.
    timer = setTimeout(retry, 9000);
    first().then(done, miss);
  });
  __files.set(path, p);
  p.catch(() => __files.delete(path));
  return p;
}
