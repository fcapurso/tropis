// Prints this repository's open pull requests as one JSON array, the shape
// `absorb-flush.mjs list` reads on stdin: number, title, url, headRefName,
// headRepository (the head's `owner/name`, or null once its fork is gone) and files
// (path, additions, deletions). It is the only part of /absorb-flush that reads
// GitHub, and it only reads. It goes through `gh api` alone, REST rather than the
// GraphQL every `gh pr` command uses, so it runs the same from the maintainer's
// computer and from a Claude Code cloud session, whose proxy refuses GraphQL. It
// pages by hand, 100 a page until a short page, because a cloud session also refuses
// the next-page link `gh api --paginate` follows. Not shipped to projects.
// Tested by guards/absorb-flush.test.js.
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const PER_PAGE = 100;

/**
 * Turns the pulls the API returned, and the files of each, into the listing.
 * @param {object[]} pulls elements of `GET repos/{owner}/{repo}/pulls`
 * @param {Map<number, object[]>} filesByNumber elements of `GET …/pulls/<n>/files`
 * @returns {{ number: number, title: string, url: string, headRefName: string,
 *   headRepository: string | null,
 *   files: { path: string, additions: number, deletions: number }[] }[]}
 */
export function toListing(pulls, filesByNumber) {
  return pulls.map((pull) => ({
    number: pull.number,
    title: pull.title,
    url: pull.html_url,
    headRefName: pull.head.ref,
    headRepository: pull.head.repo ? pull.head.repo.full_name : null,
    files: (filesByNumber.get(pull.number) || []).map((file) => ({
      path: file.filename,
      additions: file.additions,
      deletions: file.deletions,
    })),
  }));
}

class ApiFailure extends Error {}

function firstLine(text) {
  return String(text || '').split('\n').find((line) => line.trim() !== '');
}

/** @returns {object[]} one page, or throws ApiFailure */
function page(apiPath) {
  const r = spawnSync('gh', ['api', apiPath], { encoding: 'utf8' });
  let parsed = null;
  if (r.status === 0) {
    try {
      parsed = JSON.parse(r.stdout);
    } catch {
      parsed = null;
    }
  }
  if (r.status !== 0 || !Array.isArray(parsed)) {
    const why = (r.error && r.error.message)
      || firstLine(r.stderr) || firstLine(r.stdout) || '(no output)';
    throw new ApiFailure(`open-pulls: gh api ${apiPath} failed: ${why}`);
  }
  return parsed;
}

function allPages(base) {
  const all = [];
  for (let n = 1; ; n++) {
    const sep = base.includes('?') ? '&' : '?';
    const items = page(`${base}${sep}per_page=${PER_PAGE}&page=${n}`);
    all.push(...items);
    if (items.length < PER_PAGE) return all;
  }
}

function main() {
  try {
    const pulls = allPages('repos/{owner}/{repo}/pulls?state=open');
    const filesByNumber = new Map();
    for (const pull of pulls) {
      filesByNumber.set(pull.number, allPages(`repos/{owner}/{repo}/pulls/${pull.number}/files`));
    }
    process.stdout.write(`${JSON.stringify(toListing(pulls, filesByNumber))}\n`);
  } catch (error) {
    if (!(error instanceof ApiFailure)) throw error;
    process.stderr.write(`${error.message}\n`);
    process.exit(1);
  }
}

const ranDirectly = (() => {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();

if (ranDirectly) main();
