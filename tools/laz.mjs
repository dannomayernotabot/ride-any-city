// The fixed-size chunks in USGS Entwine tiles, LAS point formats 0–3.
// LAZ Specification 1.4 R1, sections 9–13, LAStools LiDAR Processing - rapidlasso GmbH
// https://downloads.rapidlasso.de/doc/LAZ_Specification_1.4_R1.pdf
// Each chunk is one arithmetic stream. Even fields we discard have to be read in order.
class Alphabet {
  constructor(n) {
    this.count = new Uint16Array(n).fill(1);
    this.start = new Uint16Array(n);
    this.total = n;
    this.update((n + 6) >> 1);
  }
  update(period = Math.min(8 * (this.count.length + 6), (this.period * 5) >> 2)) {
    const a = this.count;
    if (this.total > 32768) {
      this.total = 0;
      for (let i = 0; i < a.length; i++) this.total += a[i] = (a[i] + 1) >> 1;
    }
    const scale = Math.floor(2 ** 31 / this.total);
    for (let i = 0, sum = 0; i < a.length; sum += a[i++]) this.start[i] = (sum * scale) >>> 16;
    this.left = this.period = period;
  }
}

class Stream {
  constructor(b, at) {
    this.bytes = b;
    this.at = at + 4;
    this.code = b.readUInt32BE(at);
    this.width = 0xffffffff;
  }
  take(start, end) {
    this.code -= start;
    this.width = end - start;
    while (this.width < 0x1000000) {
      if (this.at >= this.bytes.length || !this.width) throw Error('Short LAZ stream');
      this.width *= 256;
      this.code = this.code * 256 + this.bytes[this.at++];
    }
  }
  symbol(model) {
    const a = model.start, unit = this.width >>> 15;
    let l = 0, r = a.length;
    while (r - l > 1) {
      const mid = (l + r) >> 1;
      if (this.code < unit * a[mid]) r = mid; else l = mid;
    }
    this.take(unit * a[l], r === a.length ? this.width : unit * a[r]);
    model.count[l]++; model.total++;
    if (!--model.left) model.update();
    return l;
  }
  bits(n) {
    if (n > 19) return this.bits(16) + 65536 * this.bits(n - 16);
    const step = this.width >>> n, v = Math.floor(this.code / step);
    this.take(v * step, (v + 1) * step);
    return v;
  }
}

// The number of significant bits depends on the predictor. All predictors of
// one field share the remaining bits, including a special model for 0 and 1.
class Difference {
  sizes = []; digits = []; zero = 1; total = 2; prob = 4096; period = 4; left = 4;
  constructor(bits = 32) { this.bits = bits; }
  read(s, context = 0) {
    const k = this.k = s.symbol(this.sizes[context] ??= new Alphabet(this.bits + 1));
    if (k === 32) return -2147483648;
    if (k) {
      let v = s.symbol(this.digits[k] ??= new Alphabet(1 << Math.min(k, 8)));
      if (k > 8) v = v * 2 ** (k - 8) + s.bits(k - 8);
      return v + 1 - (v < 2 ** (k - 1) ? 2 ** k : 0);
    }
    const cut = this.prob * (s.width >>> 13), bit = +(s.code >= cut);
    s.take(bit ? cut : 0, bit ? s.width : cut);
    this.zero += 1 - bit; this.total++;
    if (!--this.left) {
      if (this.total > 8192) {
        this.zero = (this.zero + 1) >> 1;
        this.total = Math.max(this.zero + 1, (this.total + 1) >> 1);
      }
      this.prob = (Math.floor(2 ** 31 / this.total) * this.zero) >>> 18;
      this.left = this.period = Math.min(64, (this.period * 5) >> 2);
    }
    return bit;
  }
}

// Only the time difference decides which symbols follow. No need to rebuild the timestamp.
class Clock {
  steps = new Int32Array(4); misses = new Uint8Array(4); frame = 0; next = 0;
  same = new Alphabet(6); multiple = new Alphabet(516); diff = new Difference();
  skip(s) {
    for (let j = 0; j < 4; j++) {
      const i = this.frame, d = this.steps[i], k = s.symbol(d ? this.multiple : this.same), full = d ? 512 : 2;
      if (k > full) { this.frame = (i + k - full) & 3; continue; }
      if (k === full) {
        this.diff.read(s, 8); s.bits(32);
        this.frame = ++this.next & 3;
        this.steps[this.frame] = this.misses[this.frame] = 0;
      } else if (!d) {
        if (k) this.steps[i] = this.diff.read(s);
      } else if (k !== 511) {
        const c = !k ? 7 : k === 1 ? 1 : k < 10 ? 2 : k < 500 ? 3 : k === 500 ? 4 : k < 510 ? 5 : 6;
        const change = (d * (k > 500 ? 500 - k : k) + this.diff.read(s, c)) | 0;
        if (k === 1) this.misses[i] = 0;
        if ((!k || k === 500 || k === 510) && ++this.misses[i] > 3) { this.steps[i] = change; this.misses[i] = 0; }
      }
      return;
    }
    throw Error('Bad LAZ time');
  }
}

// Five sorted differences. Slot 5 says which end drops out on the next insertion.
function predict(a, change) {
  const v = (a[2] + change) | 0;
  let i = a[5] ? 0 : 4;
  a[5] = v === a[2] ? 1 - a[5] : +(v > a[2]);
  if (i) { while (i && a[i - 1] > v) { a[i] = a[i - 1]; i--; } }
  else while (i < 4 && a[i + 1] < v) { a[i] = a[i + 1]; i++; }
  return a[i] = v;
}

const returns = [15,14,13,12,11,10,9,8, 14,0,1,3,6,10,10,9, 13,1,2,4,7,11,11,10, 12,3,4,5,8,12,12,11,
  11,6,7,8,9,13,13,12, 10,10,11,12,13,14,14,13, 9,10,11,12,13,14,15,14, 8,9,10,11,12,13,14,15];
function chunk(b, count, format, length, point) {
  const s = new Stream(b, length), changed = new Alphabet(64), pulse = [], kind = [], user = [], angle = [];
  const dx = new Difference(), dy = new Difference(), dz = new Difference(), intensity = new Difference(16), source = new Difference(16);
  const xs = [], ys = [], zs = new Int32Array(8), time = format & 1 && new Clock(), rgb = format & 2 && new Alphabet(128), colors = [];
  const extra = Array.from({ length: length - [20,28,26,34][format] }, () => new Alphabet(256));
  let x = b.readInt32LE(0), y = b.readInt32LE(4), z = b.readInt32LE(8), flags = b[14], cls = b[15], u = b[17];
  point(x, y, z, cls, flags);
  for (let i = 1; i < count; i++) {
    const mask = s.symbol(changed);
    if (mask & 32) flags = s.symbol(pulse[flags] ??= new Alphabet(256));
    const m = returns[flags & 63], n = (flags >> 3) & 7, single = +(n === 1), l = Math.abs(n - (flags & 7));
    if (mask & 16) intensity.read(s, Math.min(3, m));
    if (mask & 8) cls = s.symbol(kind[cls] ??= new Alphabet(256));
    if (mask & 4) s.symbol(angle[(flags >> 6) & 1] ??= new Alphabet(256));
    if (mask & 2) u = s.symbol(user[u] ??= new Alphabet(256));
    if (mask & 1) source.read(s);
    x = (x + predict(xs[m] ??= new Int32Array(6), dx.read(s, single))) | 0;
    y = (y + predict(ys[m] ??= new Int32Array(6), dy.read(s, Math.min(20, dx.k & ~1) + single))) | 0;
    z = zs[l] += dz.read(s, Math.min(18, ((dx.k + dy.k) >> 1) & ~1) + single);
    if (time) time.skip(s);
    if (rgb) {
      const bits = s.symbol(rgb);
      if (bits) for (const j of [0, 1, 2, 4, 3, 5]) if ((bits & (1 << j)) && (j < 2 || bits & 64)) s.symbol(colors[j] ??= new Alphabet(256));
    }
    for (const field of extra) s.symbol(field);
    point(x, y, z, cls, flags);
  }
}

export function laz(b, count, point) {
  const start = b.readUInt32LE(96), format = b[104] - 128, length = b.readUInt16LE(105);
  let v = b.readUInt16LE(94);
  while (v < start && b.readUInt16LE(v + 18) !== 22204) v += 54 + b.readUInt16LE(v + 20);
  if (b.toString('ascii', 0, 4) !== 'LASF' || b.readUInt32LE(107) !== count || count > 2000000 || format < 0 || format > 3 ||
      length < [20,28,26,34][format] || length > 128 || v >= start || b.readUInt32LE(v + 54) !== 2 || b.readUInt16LE(v + 92) !== 2) throw Error('Unsupported USGS LAZ format');
  const size = b.readUInt32LE(v + 66), table = Number(b.readBigUInt64LE(start)), chunks = b.readUInt32LE(table + 4);
  if (!size || size === 0xffffffff || Math.ceil(count / size) !== chunks || b.readUInt32LE(table)) throw Error('Bad LAZ chunk table');
  const list = new Stream(b, table + 8), bytes = new Difference();
  let pos = start + 8, span = 0;
  for (let i = 0; i < count; i += size) {
    span += bytes.read(list);
    if (span < length + 4 || pos + span > table) throw Error('Bad LAZ chunk');
    chunk(b.subarray(pos, pos + span), Math.min(size, count - i), format, length, point);
    pos += span;
  }
  if (pos !== table) throw Error('Incomplete LAZ tile');
}
