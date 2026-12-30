// Shared machinery: no part of this file is project-owned.
/**
 * Decides which pictures, videos and PDFs of a stage's evidence may be uploaded, for
 * evidence-check.mjs. No search can read one, so what counts is what was done when it was
 * made. Node.js alone, and starts nothing.
 *
 * A project's helper takes the pictures of its tests: it covers secrets first, and writes a
 * list, `safe-pictures-<id>.json` at the top of the evidence folder, one for each worker,
 * retry and job. The operator guide documents the format, and any helper may write it:
 *
 *   { "version": 1, "helper": "<name>", "pictures": [{ "path", "sha256" }], "refused": [{ "path", "reason" }] }
 *
 * A PNG, JPEG or WebP stays when a list names the SHA-256 of its bytes, whatever its name,
 * since a report renames its copies. A video stays for a test the project allows, a PDF from
 * a folder it allows, and so does a copy of either. Nothing else of the three kinds stays.
 */
import { createHash } from 'node:crypto';

export const isList = (name) => /^safe-pictures-[^/]+\.json$/.test(name);

/** The picture Playwright's HTML report has in its own page, the same in 1.40 to 1.66: no test took it. */
const OF_THE_REPORT = '9390701ca5565c8fe476e5e3aa6a3322fada1823cb418f3bad9b069f58534229';

const sums = new WeakMap();
/** The SHA-256 of a buffer, worked out once: a file's many forms are each compared with the lists. */
function sha256(data) {
  if (!sums.has(data)) sums.set(data, createHash('sha256').update(data).digest('hex'));
  return sums.get(data);
}
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

/** A picture of one pixel, as pages and Playwright's trace viewer use to fill a space. */
const isOnePixel = (data) => data.length < 200
  && /^(?:GIF8[79]a\x01\0\x01\0|\x89PNG\r\n\x1a\n[^]{4}IHDR\0{3}\x01\0{3}\x01)/.test(data.toString('latin1', 0, 24));

/** Whether a picture is of a kind a list can name, by its first bytes. */
const isListable = (data) => /^(?:\x89PNG\r\n\x1a\n|\xff\xd8\xff|RIFF[^]{4}WEBP)/.test(data.toString('latin1', 0, 12));

/** Whether data is a picture of a kind that nothing else of the check knows: BMP, TIFF, an icon, JPEG 2000 or JPEG XL. */
export function isRarePicture(data) {
  const start = data.toString('latin1', 0, 12);
  return /^(?:BM[^]{4}\0{4}|II\*\0|MM\0\*|\0{3}\x0c(?:jP {2}|JXL )\r\n\x87\n)/.test(start)
    || (/^\0\0[\x01\x02]\0[\x01-\xff]\0/.test(start) && data.length > 22 && data[9] === 0);
}

/**
 * One list's content.
 * @param {string | null} text null when the file is not text
 * @returns {{ pictures: string[], refused: { path: string, reason: string }[] } | { problem: string }}
 */
export function parseList(text) {
  let list;
  try {
    list = JSON.parse(text ?? '');
  } catch {
    return { problem: 'it is not valid JSON' };
  }
  if (!isObject(list)) return { problem: 'it is not a JSON object' };
  if (list.version !== 1) return { problem: 'its version is not 1' };
  const { pictures, refused = [] } = list;
  if (!Array.isArray(pictures) || !pictures.every((entry) => isObject(entry) && typeof entry.path === 'string'
    && typeof entry.sha256 === 'string' && /^[0-9a-f]{64}$/i.test(entry.sha256))) {
    return { problem: 'its "pictures" is not a list of paths, each with a SHA-256' };
  }
  if (!Array.isArray(refused) || !refused.every((entry) => isObject(entry) && typeof entry.path === 'string' && typeof entry.reason === 'string')) {
    return { problem: 'its "refused" is not a list of paths, each with a reason' };
  }
  return { pictures: pictures.map((entry) => entry.sha256.toLowerCase()), refused };
}

/** Whether a file is right in the folder Playwright gives the results of `test`, a retry's included, or in its attachments. */
function isOfTest(name, test) {
  const folders = name.split('/').slice(0, -1);
  if (folders.at(-1) === 'attachments') folders.pop();
  const folder = folders.at(-1) ?? '';
  return folder.startsWith(test) && /^(?:-(?:retry|repeat)\d+)*$/.test(folder.slice(test.length));
}

/**
 * The rule for one stage. `files` are those of its evidence folder.
 * @param {{ folder: string, name: string, kind: string | null, text: () => string | null, data: Buffer }[]} files
 *   `folder`: from the project's root; `name`: from that folder; `kind`: 'a picture', 'a video', 'a PDF' or null.
 * @param {{ videos: { test: string }[], pdfs: { folder: string }[], tooShort: string[] }} given
 *   `tooShort`: the secrets whose value is too short to be covered in a picture.
 * @returns {{ broken: { folder: string, name: string, problem: string }[], refused: { path: string, reason: string }[], showsNothing: (data: Buffer) => boolean, isListed: (data: Buffer) => boolean, against: (kind: string, data: Buffer) => string | null }}
 *   `showsNothing`: it is one pixel, or the picture of Playwright's report. `against` says
 *   why something may not stay, or null.
 */
export function pictureRule(files, { videos, pdfs, tooShort }) {
  const listed = new Set();
  const allowed = new Set();
  const broken = [];
  const refused = [];
  for (const { folder, name, kind, text, data } of files) {
    if (isList(name)) {
      const list = parseList(text());
      if (list.problem) broken.push({ folder, name, problem: list.problem });
      else {
        list.pictures.forEach((sum) => listed.add(sum));
        refused.push(...list.refused);
      }
    } else if ((kind === 'a video' && videos.some(({ test }) => isOfTest(name, test)))
      || (kind === 'a PDF' && pdfs.some((entry) => `${folder}/${name}`.startsWith(`${entry.folder}/`)))) allowed.add(`${kind} ${sha256(data)}`);
  }
  const showsNothing = (data) => isOnePixel(data) || sha256(data) === OF_THE_REPORT;
  const isListed = (data) => isListable(data) && listed.has(sha256(data));
  return {
    broken,
    refused,
    showsNothing,
    isListed,
    against(kind, data) {
      if (kind === 'a video') return allowed.has(`${kind} ${sha256(data)}`) ? null : 'a video of no test the project allows';
      if (kind === 'a PDF') return allowed.has(`${kind} ${sha256(data)}`) ? null : 'a PDF from no folder the project allows';
      if (showsNothing(data)) return null;
      if (!isListable(data)) return 'a picture of a kind no list can name';
      if (tooShort.length > 0) return `a picture, and the value of ${tooShort.join(', ')} is too short to be covered in one`;
      return listed.has(sha256(data)) ? null : 'a picture no list names';
    },
  };
}
