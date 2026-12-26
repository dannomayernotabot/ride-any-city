// Added to chunks with lazy imports. Keep Vite's ordinary import and its
// preloads. Older browsers remember a failed URL for the life of the page.
const __files = new Map();
function __load(path, first) {
  const have = __files.get(path);
  if (have) return have;
  let limit;
  const p = new Promise((ok, no) => {
    // If even the second connection hangs, release the caller to try again.
    limit = setTimeout(() => no(Error('Still waiting for ' + path)), 45000);
    let timer, failed = false;
    const done = m => { clearTimeout(timer); ok(m); };
    const miss = e => {
      if (failed) return no(e);
      failed = true;
      if (timer) { clearTimeout(timer); timer = setTimeout(retry, 700); }
    };
    const fresh = () => import(path + '?retry=' + Date.now());
    const retry = () => { timer = undefined; fresh().then(done, miss); };
    // After the first pair, the caller sets the pace. Skip the failed address.
    if (have === null) return void fresh().then(ok, no);
    // Let the original finish too. Whichever comes first supplies every caller.
    timer = setTimeout(retry, 9000);
    first().then(done, miss);
  });
  __files.set(path, p);
  p.then(() => clearTimeout(limit), () => { clearTimeout(limit); __files.set(path, null); });
  return p;
}
