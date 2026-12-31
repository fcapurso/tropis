// Shared machinery: no part of this file is project-owned.
/**
 * Reads a zip, a gzip or a tar whole or not at all, for a search that may call a file read
 * only when every byte of it was seen. Node.js alone.
 *
 * `openArchive(data, budget)` answers null for data that is none of the three, and
 * otherwise `{ entries, text }`: each entry with its `name` and a `read()` that unpacks it,
 * and `text`, what the archive says outside its entries (names, comments, extra fields).
 * Whatever cannot be accounted for throws `Unreadable`, on opening or in `read()`: bytes
 * between entries, an encrypted entry, a method other than store and deflate, a zip64 or a
 * sparse tar, a size that does not match, or more unpacked bytes than `budget.left`.
 *
 * An `Unreadable`'s message is written here and never quotes the data.
 */
import { gunzipSync, inflateRawSync } from 'node:zlib';

export class Unreadable extends Error {}

const LOCAL = 0x04034b50;
const CENTRAL = 0x02014b50;
const END = 0x06054b50;
const DESCRIPTOR = 0x08074b50;
const BLOCK = 512;

/** Unpacks with `unpack`, within the budget, and refuses input that was not all used. */
function unpacked(unpack, data, budget) {
  let result;
  try {
    result = unpack(data, { info: true, maxOutputLength: Math.max(1, budget.left) });
  } catch (error) {
    throw new Unreadable(error?.code === 'ERR_BUFFER_TOO_LARGE'
      ? 'it unpacks to more than can be searched' : 'its compressed data is damaged');
  }
  if (result.engine.bytesWritten !== data.length) throw new Unreadable('it holds data after its compressed part');
  budget.left -= result.buffer.length;
  return result.buffer;
}

function endOfZip(data) {
  const lowest = Math.max(0, data.length - 22 - 0xffff);
  for (let at = data.length - 22; at >= lowest; at -= 1) {
    if (data.readUInt32LE(at) === END && at + 22 + data.readUInt16LE(at + 20) === data.length) return at;
  }
  throw new Unreadable('it is a damaged zip, or one with data after its end');
}

function zipEntries(data) {
  const end = endOfZip(data);
  const count = data.readUInt16LE(end + 10);
  const size = data.readUInt32LE(end + 12);
  const start = data.readUInt32LE(end + 16);
  if (count === 0xffff || size === 0xffffffff || start === 0xffffffff) throw new Unreadable('it is a zip64');
  if (data.readUInt32LE(end + 4) !== 0 || data.readUInt16LE(end + 8) !== count) throw new Unreadable('it is one part of a split zip');
  if (start + size !== end) throw new Unreadable('it holds data outside its entries');
  const entries = [];
  const text = [data.toString('utf8', end + 22)];
  let at = start;
  for (let i = 0; i < count; i += 1) {
    if (at + 46 > end || data.readUInt32LE(at) !== CENTRAL) throw new Unreadable('its list of entries is damaged');
    const nameEnd = at + 46 + data.readUInt16LE(at + 28);
    const next = nameEnd + data.readUInt16LE(at + 30) + data.readUInt16LE(at + 32);
    if (next > end) throw new Unreadable('its list of entries is damaged');
    entries.push({
      flags: data.readUInt16LE(at + 8),
      method: data.readUInt16LE(at + 10),
      packed: data.readUInt32LE(at + 20),
      size: data.readUInt32LE(at + 24),
      offset: data.readUInt32LE(at + 42),
      name: data.toString('utf8', at + 46, nameEnd),
    });
    text.push(data.toString('utf8', at + 46, nameEnd), data.toString('latin1', nameEnd, next));
    at = next;
  }
  if (at !== end) throw new Unreadable('its list of entries is damaged');
  return { entries, text, start };
}

/** Whether a data descriptor of the entry fills exactly the bytes from `at` to `next`. */
function descriptorFills(data, at, next, entry) {
  const signed = next - at === 16 && data.readUInt32LE(at) === DESCRIPTOR;
  if (!signed && next - at !== 12) return false;
  const sizes = at + (signed ? 8 : 4);
  return data.readUInt32LE(sizes) === entry.packed && data.readUInt32LE(sizes + 4) === entry.size;
}

function openZip(data, budget) {
  const { entries, text, start } = zipEntries(data);
  const inOrder = [...entries].sort((a, b) => a.offset - b.offset);
  let at = 0;
  inOrder.forEach((entry, i) => {
    const next = inOrder[i + 1]?.offset ?? start;
    if (entry.offset !== at || at + 30 > start || data.readUInt32LE(at) !== LOCAL) throw new Unreadable('it holds data outside its entries');
    const nameEnd = at + 30 + data.readUInt16LE(at + 26);
    const from = nameEnd + data.readUInt16LE(at + 28);
    const to = from + entry.packed;
    if (to > next) throw new Unreadable('its entries overlap');
    if (to !== next && !((entry.flags & 8) && descriptorFills(data, to, next, entry))) throw new Unreadable('it holds data outside its entries');
    if (entry.flags & 1) throw new Unreadable('it is encrypted');
    if (entry.method !== 0 && entry.method !== 8) throw new Unreadable('it is compressed in a way the check cannot read');
    text.push(data.toString('utf8', at + 30, nameEnd), data.toString('latin1', nameEnd, from));
    entry.data = data.subarray(from, to);
    at = next;
  });
  if (at !== start) throw new Unreadable('it holds data outside its entries');
  return {
    text: text.join('\n'),
    entries: entries.map(({ name, method, size, data: packed }) => ({
      name,
      read() {
        let out = packed;
        if (method === 8) out = unpacked(inflateRawSync, packed, budget);
        else budget.left -= packed.length;
        if (budget.left < 0) throw new Unreadable('it unpacks to more than can be searched');
        if (out.length !== size) throw new Unreadable('an entry is not the size it says');
        return out;
      },
    })),
  };
}

function openGzip(data, budget) {
  return {
    // The header can hold a file name and a comment, each ended by a zero byte.
    text: data.toString('latin1', 10, Math.min(data.length, 10 + 1024)).replace(/[^\x20-\x7e]+/g, '\n'),
    entries: [{ name: 'its content', read: () => unpacked(gunzipSync, data, budget) }],
  };
}

const isZero = (data) => data.every((byte) => byte === 0);

function openTar(data) {
  const entries = [];
  const text = [];
  let at = 0;
  while (at + BLOCK <= data.length) {
    const header = data.subarray(at, at + BLOCK);
    if (isZero(header)) {
      if (!isZero(data.subarray(at))) throw new Unreadable('it holds data after its end');
      return { entries, text: text.join('\n') };
    }
    const sum = header.reduce((total, byte, i) => total + (i >= 148 && i < 156 ? 32 : byte), 0);
    const octal = (from, to) => {
      const digits = header.toString('latin1', from, to).replace(/[\0 ]+$/, '').trim();
      if (!/^[0-7]+$/.test(digits)) throw new Unreadable('it is a damaged tar');
      return parseInt(digits, 8);
    };
    if (octal(148, 156) !== sum) throw new Unreadable('it is a damaged tar');
    if (header[156] === 0x53) throw new Unreadable('it is a sparse tar');
    const size = octal(124, 136);
    const from = at + BLOCK;
    const next = from + Math.ceil(size / BLOCK) * BLOCK;
    if (next > data.length) throw new Unreadable('it is a tar cut short');
    const words = header.toString('utf8').replace(/\0+/g, '\n');
    text.push(words, data.toString('latin1', from + size, next).replace(/\0+/g, ''));
    const content = data.subarray(from, from + size);
    entries.push({ name: header.toString('utf8', 0, 100).replace(/\0.*$/s, ''), read: () => content });
    at = next;
  }
  if (at !== data.length) throw new Unreadable('it is a tar cut short');
  return { entries, text: text.join('\n') };
}

/**
 * @param {Buffer} data
 * @param {{ left: number }} budget unpacked bytes still allowed, lowered as entries are read
 * @returns {{ entries: { name: string, read: () => Buffer }[], text: string } | null}
 */
export function openArchive(data, budget) {
  if (data.length >= 4) {
    const start = data.readUInt32LE(0);
    if (start === LOCAL || (start === END && data.length >= 22)) return openZip(data, budget);
  }
  if (data.length >= 18 && data[0] === 0x1f && data[1] === 0x8b) return openGzip(data, budget);
  if (data.length >= BLOCK && data.toString('latin1', 257, 262) === 'ustar') return openTar(data);
  return null;
}
