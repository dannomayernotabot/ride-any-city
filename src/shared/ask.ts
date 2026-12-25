/** Fetches a file of our own. A connection that breaks is tried again, because the city would stay without its pictures for the whole ride. */
export async function ask<T>(url: string, read: (r: Response) => Promise<T>, how?: RequestInit): Promise<T> {
  // The same clock covers retries and reading the response body. It is long, because these files wait behind the map on a slow line.
  const signal = how?.signal ?? AbortSignal.timeout(40000);
  for (let go = 0; ; go++) {
    let r: Response | null = null;
    try {
      r = await fetch(url, { ...how, signal });
      if (r.ok) return await read(r);
    } catch (e) { if (signal.aborted || go === 4) throw e; }
    if (r && !r.ok && (r.status < 500 || go === 4)) throw new Error(`${r.status} for ${url}`);
    await new Promise((ok) => setTimeout(ok, 300 * 2 ** go));
  }
}

let calm = () => {};
/** Comes true when the first ride has begun. Whatever a start can do without waits for this, so that it does not take anything away from what is needed. */
export const settled = new Promise<void>((ok) => { calm = ok; });
export const settle = () => calm();
