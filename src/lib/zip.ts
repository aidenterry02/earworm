/**
 * Just enough zip to back up a library. Files are stored uncompressed, because audio already is,
 * and stay on disk as blobs instead of being read into memory all at once.
 */
export interface ZipEntry {
  name: string;
  data: Blob;
}

const MAX_BYTES = 0xffffffff;
const LOCAL = 0x04034b50;
const CENTRAL = 0x02014b50;
const END = 0x06054b50;
/** Marks names as UTF-8. */
const UTF8 = 0x0800;

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1;
  return n;
});

async function checksum(blob: Blob, onBytes: (count: number) => void): Promise<number> {
  let crc = 0xffffffff;
  const reader = blob.stream().getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return (crc ^ 0xffffffff) >>> 0;
    for (let i = 0; i < value.length; i++) crc = CRC_TABLE[(crc ^ value[i]) & 0xff] ^ (crc >>> 8);
    onBytes(value.length);
  }
}

export async function writeZip(entries: ZipEntry[], onBytes: (count: number) => void = () => {}): Promise<Blob> {
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const parts: BlobPart[] = [];
  const directory: BlobPart[] = [];
  let offset = 0;
  let directorySize = 0;

  for (const { name, data } of entries) {
    const path = new TextEncoder().encode(name);
    if (offset + data.size + path.length + 30 > MAX_BYTES) throw new Error('This library is over 4 GB, which is too big for one backup file.');
    const crc = await checksum(data, onBytes);

    // The local header and the directory entry share these 26 bytes.
    const shared = new DataView(new ArrayBuffer(26));
    shared.setUint16(0, 20, true);
    shared.setUint16(2, UTF8, true);
    shared.setUint16(6, time, true);
    shared.setUint16(8, date, true);
    shared.setUint32(10, crc, true);
    shared.setUint32(14, data.size, true);
    shared.setUint32(18, data.size, true);
    shared.setUint16(22, path.length, true);

    const head = new DataView(new ArrayBuffer(4));
    head.setUint32(0, LOCAL, true);
    parts.push(head, shared, path, data);

    const before = new DataView(new ArrayBuffer(6));
    before.setUint32(0, CENTRAL, true);
    before.setUint16(4, 20, true);
    const after = new DataView(new ArrayBuffer(14));
    after.setUint32(10, offset, true);
    directory.push(before, shared, after, path);

    offset += 30 + path.length + data.size;
    directorySize += 46 + path.length;
  }

  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, END, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, directorySize, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...directory, end], { type: 'application/zip' });
}

export interface ZipFile {
  size: number;
  /** Reads the file and checks it against its checksum. */
  read(type: string, onBytes?: (count: number) => void): Promise<Blob>;
}

/** Lists a zip's contents. Throws when it isn't a complete zip file. */
export async function readZip(zip: Blob): Promise<Map<string, ZipFile>> {
  const view = async (from: number, to: number) => new DataView(await zip.slice(from, to).arrayBuffer());

  // The end record can be followed by a comment of up to 64 KB.
  const tail = await view(Math.max(0, zip.size - 65557), zip.size);
  let at = tail.byteLength - 22;
  while (at >= 0 && tail.getUint32(at, true) !== END) at--;
  if (at < 0) throw new Error('Not a zip file, or only part of one.');

  const count = tail.getUint16(at + 10, true);
  const start = tail.getUint32(at + 16, true);
  const directory = await view(start, start + tail.getUint32(at + 12, true));
  const files = new Map<string, ZipFile>();
  let p = 0;
  for (let i = 0; i < count; i++) {
    if (directory.getUint32(p, true) !== CENTRAL) throw new Error('The zip’s list of files is damaged.');
    const method = directory.getUint16(p + 10, true);
    const crc = directory.getUint32(p + 16, true);
    const packed = directory.getUint32(p + 20, true);
    const size = directory.getUint32(p + 24, true);
    const nameLength = directory.getUint16(p + 28, true);
    const offset = directory.getUint32(p + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(directory.buffer, p + 46, nameLength));
    files.set(name, {
      size,
      async read(type, onBytes = () => {}) {
        const local = await view(offset, offset + 30);
        const from = offset + 30 + local.getUint16(26, true) + local.getUint16(28, true);
        const raw = zip.slice(from, from + packed, type);
        // Backups are stored, but one that was unpacked and zipped again will be deflated.
        const data = method === 0 ? raw : await new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw')), { headers: { 'content-type': type } }).blob();
        if (data.size !== size || (await checksum(data, onBytes)) !== crc) throw new Error(`“${name}” is damaged.`);
        return data;
      },
    });
    p += 46 + nameLength + directory.getUint16(p + 30, true) + directory.getUint16(p + 32, true);
  }
  return files;
}
