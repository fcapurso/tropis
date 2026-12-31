// Level: unit
/**
 * Tests scripts/workflow-uploads.mjs on invented workflows: which steps count as an upload,
 * what an entry approves, each message, and the command line. Not installed: the installed
 * guard, own-workflow-uploads.test.js, runs the check on a project.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { SHIPPED_PATHS } from '../scripts/installed-files.js';
import {
  allowedUploads, projectFindings, recordFirst, uploadSteps, uploadsOf,
} from '../scripts/workflow-uploads.mjs';

const source = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SETTINGS = '.tropis/project.json';
const NIGHTLY = '.github/workflows/nightly.yml';

let dir;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'workflow-uploads-')); });
afterEach(() => { rmSync(dir, { recursive: true, force: true }); });

const put = (rel, text) => {
  mkdirSync(dirname(join(dir, rel)), { recursive: true });
  writeFileSync(join(dir, rel), text);
};
const settings = (value) => put(SETTINGS, JSON.stringify(value));
const settingsNow = () => JSON.parse(readFileSync(join(dir, SETTINGS), 'utf8'));
const workflow = (rel, jobs) => put(rel, YAML.stringify({ name: 'x', on: 'workflow_dispatch', jobs }));
const KEEP = { name: 'Keep the report', uses: 'actions/upload-artifact@v7', with: { name: 'report', path: 'report/' } };
const nightly = (...steps) => workflow(NIGHTLY, { report: { 'runs-on': 'ubuntu-latest', steps: [{ run: 'npm test' }, ...steps] } });
const ENTRY = {
  file: NIGHTLY, step: 'report / Keep the report', uploads: 'actions/upload-artifact with path: report/', reason: 'test names only',
};

describe('a step that uploads', () => {
  // covers unit: own-workflows-upload-only-what-is-approved#1
  it.each([
    [{ uses: 'actions/upload-artifact@v7', with: { name: 'r', path: 'a/\nb/\n', 'retention-days': 7, 'if-no-files-found': 'ignore' } }, 'actions/upload-artifact with path: a/, b/'],
    [{ uses: 'actions/upload-artifact/merge@0123456789012345678901234567890123456789' }, 'actions/upload-artifact/merge'],
    [{ uses: 'Azure/webapps-deploy@v3', with: { 'app-name': 'a', package: '.', 'publish-profile': 'p' } }, 'Azure/webapps-deploy with app-name: a; package: .; publish-profile: p'],
    [{ uses: 'cloudflare/wrangler-action@v3', with: { apiToken: '${{ secrets.T }}', command: 'pages deploy .' } }, 'cloudflare/wrangler-action with command: pages deploy .'],
    [{ uses: 'jakejarvis/s3-sync-action@v1', with: { args: '--delete' }, env: { SOURCE_DIR: '.', AWS_SECRET_ACCESS_KEY: '${{ secrets.K }}' } }, 'jakejarvis/s3-sync-action with args: --delete env SOURCE_DIR: .'],
    [{ uses: 'codecov/codecov-action@v5', with: { token: 'x' } }, 'codecov/codecov-action'],
    [{ uses: 'appleboy/scp-action@v1', with: { source: 'dist', password: 'x' } }, 'appleboy/scp-action with source: dist'],
    [{ uses: 'actions/upload-artifact@v7', with: { path: '.', 'include-hidden-files': true } }, 'actions/upload-artifact with path: .; include-hidden-files: true'],
    [{ uses: 'Softprops/Action-gh-release@v2', with: { files: 'dist/*' } }, 'Softprops/Action-gh-release with files: dist/*'],
    [{ uses: 'someone/files@v1' }, null],
    [{ uses: 'upload-club/lint@v1' }, null],
    [{ uses: 'actions/download-artifact@v7', with: { path: 'x' } }, null],
    [{ uses: 'actions/cache@v4', with: { path: 'x' } }, null],
    [{ uses: 'actions/github-script@v8', with: { script: 'core.info(1)' } }, null],
    [{ uses: 'example/shared/.github/workflows/upload-report.yml@main' }, 'example/shared/.github/workflows/upload-report.yml'],
  ])('is told by its action: %j', (step, uploads) => {
    expect(uploadsOf(step)).toBe(uploads);
  });

  // covers unit: own-workflows-upload-only-what-is-approved#1
  it.each([
    'gh release create v1 dist/app.zip',
    'gh release upload v1 dist/app.zip',
    'curl -F file=@report.zip https://example.com',
    'curl -sSfT report.zip https://example.com',
    'curl https://example.com --upload-file report.zip',
    'curl https://example.com --form file=@report.zip',
    'curl -X POST --data-binary @report.zip https://example.com',
    'curl -d "@report.json" https://example.com',
    'curl --json @report.json https://example.com',
    'wget --post-file=report.zip https://example.com',
    'wget --method=PUT --body-file=report.zip https://example.com',
    'gh release -R example/app upload v1 dist/app.zip',
    'gh gist create report.txt',
    'aws s3api put-object --bucket b --key k --body report.zip',
    'gsutil rsync report gs://bucket',
    'rclone copy report remote:bucket',
    'azcopy copy report https://example.com',
    "bash -c 'rsync -a . host:/srv'",
    '/usr/bin/scp report.zip host:/srv',
    'aws s3 cp report s3://bucket --recursive',
    'aws s3 --region eu-west-1 cp report s3://bucket',
    'aws --region eu-west-1 s3 sync report s3://bucket',
    'gsutil -m cp -r report gs://bucket',
    'gcloud storage cp report gs://bucket',
    'az storage blob upload-batch -s report -d container',
    'scp report.zip host:/srv',
    'cd out && rsync -a . host:/srv',
  ])('is told by its command: %s', (line) => {
    expect(uploadsOf({ run: `npm ci\n${line}\necho done\n` })).toBe(line);
  });

  // covers unit: own-workflows-upload-only-what-is-approved#1
  it.each([
    'gh release view v1', 'curl -sSf https://example.com -o tool.tgz', 'curl -XPOST https://example.com',
    'curl -X POST -d "{}" https://example.com', '# curl -T report.zip https://example.com', 'aws s3 ls', 'npm run upload-nothing',
    'wget https://example.com/x',
  ])('is not seen in: %s', (line) => {
    expect(uploadsOf({ run: line })).toBe(null);
  });

  it('is shown with its continued lines joined, and each command of the step', () => {
    expect(uploadsOf({ run: 'curl \\\n  -T a.zip \\\n  https://example.com\nscp b host:\n' }))
      .toBe('curl -T a.zip https://example.com; scp b host:');
    expect(uploadsOf({ run: 'curl \\\r\n  -T a.zip https://example.com\r\n' })).toBe('curl -T a.zip https://example.com');
    expect(uploadsOf({ run: 'aws `\n  s3 cp a s3://b\n' })).toBe('aws s3 cp a s3://b');
  });

  // covers unit: own-workflows-upload-only-what-is-approved#1
  it('is approved with the whole script, where the file may stand on another line than the call', () => {
    const script = (file) => ({
      uses: 'actions/github-script@v8',
      with: { script: `// upload\nawait github.rest.repos.uploadReleaseAsset({\n  data: fs.readFileSync('${file}'),\n});\n` },
    });
    const hash = createHash('sha256').update(script('a.zip').with.script.trim()).digest('hex').slice(0, 12);
    expect(uploadsOf(script('a.zip'))).toBe(`actions/github-script: await github.rest.repos.uploadReleaseAsset({ (script ${hash})`);
    expect(uploadsOf(script('.'))).not.toBe(uploadsOf(script('a.zip')));
    expect(uploadsOf({ ...script('a.zip'), env: { FILE: 'a', TOKEN: 'x' } })).toBe(`${uploadsOf(script('a.zip'))} env FILE: a`);
  });

  // covers unit: own-workflows-upload-only-what-is-approved#1
  it('is shown with the variables of the step, though not a secret one', () => {
    expect(uploadsOf({ run: 'gh release upload v1 $FILES', env: { FILES: 'report/', GH_REPO: 'example/app', GH_TOKEN: 'x', name: 'n' } }))
      .toBe('gh release upload v1 $FILES env FILES: report/; GH_REPO: example/app; name: n');
    expect(uploadsOf({ ...KEEP, env: { name: 'n' } })).toBe('actions/upload-artifact with path: report/ env name: n');
  });

  // covers unit: own-workflows-upload-only-what-is-approved#1
  it('is seen under a comment, whatever the comment ends in', () => {
    for (const comment of ['# built by `make`', '# made by \\', '  # a `']) {
      expect(uploadsOf({ run: `${comment}\nscp a host:\n` })).toBe('scp a host:');
    }
    expect(uploadsOf({ run: 'V=`cat v`\nscp a host:\n' })).toBe('scp a host:');
  });

  // covers unit: own-workflows-upload-only-what-is-approved#1
  it('is shown with the folder its command runs in', () => {
    expect(uploadsOf({ run: 'scp -r . host:', 'working-directory': 'report' })).toBe('scp -r . host: in report');
  });

  it.each([
    'token', 'client-secret', 'password', 'passphrase', 'api-key', 'apiKey', 'access_key', 'privateKey',
    'name', 'if-no-files-found', 'retention-days', 'compression-level', 'overwrite',
  ])('is shown without the value of %s', (key) => {
    expect(uploadsOf({ ...KEEP, with: { path: 'a', [key]: 'x' } })).toBe('actions/upload-artifact with path: a');
  });

  it('is shown without a key written into it', () => {
    const key = `ghp_${'aB3dE5gH7jK9'.repeat(3)}`;
    const shown = 'curl -H "Authorization: Bearer <GitHub token>" -T a.zip https://example.com/<GitHub token>';
    expect(uploadsOf({ run: shown.replaceAll('<GitHub token>', key) })).toBe(shown);
    expect(uploadsOf({ uses: 'actions/github-script@v8', with: { script: `upload('${key}')` } })).toContain("upload('<GitHub token>')");
    expect(uploadsOf({ run: 'scp a host:', 'working-directory': key })).toBe('scp a host: in <GitHub token>');
    expect(uploadsOf({ ...KEEP, with: { path: key } })).toBe('actions/upload-artifact with path: <GitHub token>');
  });
});

describe('the steps of a project', () => {
  // covers unit: own-workflows-upload-only-what-is-approved#1
  it('are read from each workflow of its own and named by job and step', () => {
    nightly(KEEP, { id: 'send', run: 'scp a host:' }, { uses: 'actions/upload-artifact@v7' });
    workflow('.github/workflows/a.yaml', { all: { uses: 'example/shared/.github/workflows/upload.yml@v1' }, own: { uses: './.github/workflows/nightly.yml' } });
    expect(uploadSteps(dir, YAML)).toEqual({
      steps: [
        { file: '.github/workflows/a.yaml', step: 'all', uploads: 'example/shared/.github/workflows/upload.yml' },
        { file: NIGHTLY, step: ENTRY.step, uploads: ENTRY.uploads },
        { file: NIGHTLY, step: 'report / send', uploads: 'scp a host:' },
        { file: NIGHTLY, step: 'report / actions/upload-artifact', uploads: 'actions/upload-artifact' },
      ],
      unread: [],
    });
  });

  // covers unit: own-workflows-upload-only-what-is-approved#1
  it('leave out what Tropis ships, whose uploads its own guards check', () => {
    cpSync(join(source, 'templates/github'), join(dir, '.github/workflows'), { recursive: true });
    expect(projectFindings(dir, YAML)).toEqual([]);
    // The same text under a name of the project's own is the project's.
    cpSync(join(source, 'templates/github/tropis-pipeline.yml'), join(dir, '.github/workflows/project-pipeline.yml'));
    expect(uploadSteps(dir, YAML).steps.length).toBeGreaterThan(3);
    expect(SHIPPED_PATHS).toContain('.github/workflows/tropis-pipeline.yml');
  });

  // covers unit: own-workflows-upload-only-what-is-approved#1
  it('include those of a local action a workflow uses, through another one too, each once', () => {
    nightly({ uses: './.github/actions/outer' }, { uses: './.github/actions/outer/' }, { uses: './../elsewhere' }, { uses: './missing' });
    put('.github/actions/outer/action.yml', YAML.stringify({ runs: { using: 'composite', steps: [{ uses: './.github/actions/inner' }] } }));
    put('.github/actions/inner/action.yaml', YAML.stringify({ runs: { using: 'composite', steps: [KEEP, { uses: './.github/actions/outer' }] } }));
    put('.github/actions/unused/action.yml', YAML.stringify({ runs: { using: 'composite', steps: [KEEP] } }));
    expect(uploadSteps(dir, YAML).steps).toEqual([
      { file: '.github/actions/inner/action.yaml', step: 'Keep the report', uploads: ENTRY.uploads },
    ]);
  });

  // covers unit: own-workflows-upload-only-what-is-approved#1
  it('include one that passes its values to a local action or workflow that uploads', () => {
    const uses = './.github/actions/outer';
    nightly({ name: 'Keep', uses, with: { name: 'report/' } }, { uses }, { name: 'By env', uses, env: { DIR: 'x' } });
    workflow('.github/workflows/call.yml', { call: { uses: './.github/workflows/shared.yml', with: { path: 'site/' } }, plain: { steps: [{ uses: './.github/actions/quiet', with: { path: '.' } }] } });
    const passed = { ...KEEP, with: { path: '${{ inputs.path }}' } };
    put('.github/actions/outer/action.yml', YAML.stringify({ runs: { using: 'composite', steps: [{ uses: './.github/actions/middle' }] } }));
    put('.github/actions/middle/action.yml', YAML.stringify({ runs: { using: 'composite', steps: [{ uses: './.github/actions/inner' }] } }));
    put('.github/actions/inner/action.yml', YAML.stringify({ runs: { using: 'composite', steps: [passed] } }));
    put('.github/actions/quiet/action.yml', YAML.stringify({ runs: { using: 'composite', steps: [{ run: 'ls' }] } }));
    workflow('.github/workflows/shared.yml', { keep: { steps: [passed] } });
    expect(uploadSteps(dir, YAML).steps.map(({ step, uploads }) => [step, uploads])).toEqual([
      ['call', './.github/workflows/shared.yml with path: site/'],
      ['report / Keep', './.github/actions/outer with name: report/'],
      ['report / By env', './.github/actions/outer env DIR: x'],
      ['keep / Keep the report', 'actions/upload-artifact with path: ${{ inputs.path }}'],
      ['Keep the report', 'actions/upload-artifact with path: ${{ inputs.path }}'],
    ]);
  });

  it('are none without workflows, and a file that is no YAML or no map stops nothing else', () => {
    expect(uploadSteps(dir, YAML)).toEqual({ steps: [], unread: [] });
    put('.github/workflows/a.yml', 'a: [\n');
    put('.github/workflows/b.yml', '- 1\n');
    put('.github/workflows/c.yml', 'jobs:\n  x:\n    steps: [null, 1, { run: 3 }]\n  y: null\n');
    nightly(KEEP);
    expect(uploadSteps(dir, YAML)).toMatchObject({ steps: [{ file: NIGHTLY }], unread: ['.github/workflows/a.yml'] });
    settings({ allowedUploads: [ENTRY] });
    expect(projectFindings(dir, YAML)).toEqual(['.github/workflows/a.yml: not valid YAML, so what it uploads was not read']);
  });
});

describe('the approval', () => {
  // covers unit: own-workflows-upload-only-what-is-approved#1
  // covers unit: own-workflows-upload-only-what-is-approved#3
  it('is asked for in a message with the workflow, the step and the entry to add', () => {
    nightly(KEEP);
    expect(projectFindings(dir, YAML)).toEqual([
      '.github/workflows/nightly.yml, step "report / Keep the report": uploads files and nobody has approved it '
      + '(actions/upload-artifact with path: report/). Have a person look at what these files can hold, since whoever can '
      + 'read the upload can read them. To approve it, add this entry to the list "allowedUploads" in .tropis/project.json, '
      + 'with the reason, and commit it: {"file":".github/workflows/nightly.yml","step":"report / Keep the report",'
      + '"uploads":"actions/upload-artifact with path: report/","reason":""}',
    ]);
  });

  // covers unit: own-workflows-upload-only-what-is-approved#3
  it('is given by the entry the message prints, once it has a reason', () => {
    nightly(KEEP, KEEP);
    const entry = JSON.parse(projectFindings(dir, YAML)[0].replace(/^.*commit it: /, ''));
    settings({ allowedUploads: [entry] });
    expect(projectFindings(dir, YAML)).toEqual([
      '"allowedUploads" in .tropis/project.json: entry 1 has no reason', expect.stringContaining('nobody has approved it'),
    ]);
    settings({ allowedUploads: [{ ...entry, reason: 'test names only' }] });
    expect(projectFindings(dir, YAML)).toEqual([]);
  });

  // covers unit: own-workflows-upload-only-what-is-approved#1
  it('holds for a new version of the action and other retention, not for another path, step, job or file', () => {
    settings({ allowedUploads: [ENTRY] });
    nightly({ ...KEEP, uses: 'actions/upload-artifact@v8', with: { ...KEEP.with, 'retention-days': 1 } });
    expect(projectFindings(dir, YAML)).toEqual([]);
    for (const step of [{ ...KEEP, with: { path: '.' } }, { ...KEEP, name: 'Another' }]) {
      nightly(step);
      expect(projectFindings(dir, YAML)).toHaveLength(1);
    }
    workflow(NIGHTLY, { other: { steps: [KEEP] } });
    expect(projectFindings(dir, YAML)).toHaveLength(1);
    nightly(KEEP);
    cpSync(join(dir, NIGHTLY), join(dir, '.github/workflows/weekly.yml'));
    expect(projectFindings(dir, YAML)).toEqual([expect.stringMatching(/^\.github\/workflows\/weekly\.yml, /)]);
  });

  // covers unit: own-workflows-upload-only-what-is-approved#3
  it('of the operator guide\'s example job is the entry the guide shows', () => {
    const guide = readFileSync(join(source, 'templates/README.md'), 'utf8');
    put('.github/workflows/after-merge.yml', /```yaml\n(name: after-merge\n[\s\S]*?)```/.exec(guide)[1]);
    expect(projectFindings(dir, YAML)).toHaveLength(1);
    put(SETTINGS, /```json\n(\{ "allowedUploads"[\s\S]*?)```/.exec(guide)[1]);
    expect(projectFindings(dir, YAML)).toEqual([]);
  });

  it('that no step needs any more fails nothing', () => {
    settings({ allowedUploads: [ENTRY] });
    nightly();
    expect(projectFindings(dir, YAML)).toEqual([]);
  });

  it('needs a list of whole entries', () => {
    expect(allowedUploads(null)).toEqual({ allowed: [], faults: [] });
    expect(allowedUploads('{}')).toEqual({ allowed: [], faults: [] });
    expect(allowedUploads('{').faults).toEqual(['"allowedUploads" in .tropis/project.json cannot be read: the file is not valid JSON']);
    expect(allowedUploads('{"allowedUploads":{}}').faults).toEqual(['"allowedUploads" in .tropis/project.json must be a list']);
    const { allowed, faults } = allowedUploads(JSON.stringify({ allowedUploads: [null, { ...ENTRY, file: 3 }, { ...ENTRY, reason: '-' }, ENTRY] }));
    expect(allowed).toEqual([ENTRY]);
    expect(faults).toEqual([
      '"allowedUploads" in .tropis/project.json: entry 1 has no file, no step, no uploads, no reason',
      '"allowedUploads" in .tropis/project.json: entry 2 has no file',
      '"allowedUploads" in .tropis/project.json: entry 3 gives no reason in words',
    ]);
  });
});

describe('the first record', () => {
  // covers unit: own-workflows-upload-only-what-is-approved#2
  it('holds every upload of today once, keeps the other settings, and is written once', () => {
    nightly(KEEP, KEEP);
    settings({ name: 'Example' });
    const { reason, ...step } = ENTRY;
    expect(recordFirst(dir, YAML, 'was there')).toEqual({ steps: [step], unread: [] });
    expect(settingsNow()).toEqual({ name: 'Example', allowedUploads: [{ ...step, reason: 'was there' }] });
    expect(projectFindings(dir, YAML)).toEqual([]);
    nightly({ ...KEEP, with: { path: '.' } });
    expect(recordFirst(dir, YAML, 'was there')).toBe(null);
    expect(projectFindings(dir, YAML)).toHaveLength(1);
  });

  // covers unit: own-workflows-upload-only-what-is-approved#2
  it('is an empty list where there is nothing to record, so that a later one approves nothing', () => {
    mkdirSync(join(dir, '.tropis'));
    expect(recordFirst(dir, YAML, 'was there')).toEqual({ steps: [], unread: [] });
    expect(settingsNow()).toEqual({ allowedUploads: [] });
    nightly(KEEP);
    expect(recordFirst(dir, YAML, 'was there')).toBe(null);
  });
});

describe('the command', () => {
  const run = (...args) => {
    const r = spawnSync('node', [join(dir, '.tropis/scripts/workflow-uploads.mjs'), ...args], { cwd: tmpdir(), encoding: 'utf8' });
    return [r.status, r.stdout, r.stderr];
  };
  const install = (packages = true) => {
    for (const name of ['workflow-uploads.mjs', 'known-keys.mjs', 'installed-files.js', 'load-yaml.mjs']) {
      cpSync(join(source, 'scripts', name), join(dir, '.tropis/scripts', name));
    }
    if (packages) symlinkSync(resolve(source, 'node_modules'), join(dir, '.tropis/node_modules'));
  };

  it('records, then lists what is approved, what is gone and what is not approved', () => {
    install();
    expect(run('list')).toEqual([0, "No step of the project's own workflows uploads files.\n", '']);
    nightly(KEEP);
    expect(run('record')).toEqual([0, `Recorded in ${SETTINGS}, for a person to look at:\n  ${NIGHTLY}, step "${ENTRY.step}": ${ENTRY.uploads}\n`, '']);
    expect(run('record')).toEqual([0, `${SETTINGS} already has a list "allowedUploads", so nothing was recorded.\n`, '']);
    expect(run('list')[1]).toBe(`${NIGHTLY}, step "${ENTRY.step}": ${ENTRY.uploads} — approved: there before this check was; nobody has looked at it yet\n`);
    nightly({ run: 'scp a host:' });
    const [status, stdout, stderr] = run('list');
    expect(status).toBe(1);
    expect(stdout).toContain('approved, and no longer there: remove the entry');
    expect(stderr).toContain('step "report / a step with no name": uploads files and nobody has approved it (scp a host:)');
  });

  it('says its usage, what to install, and settings that are no JSON', () => {
    install(false);
    const usage = [2, '', 'usage: workflow-uploads.mjs list | record\n'];
    expect(run()).toEqual(usage);
    expect(run('list', 'more')).toEqual(usage);
    expect(run('record')).toEqual([1, '', expect.stringContaining('npm --prefix .tropis ci')]);
    symlinkSync(resolve(source, 'node_modules'), join(dir, '.tropis/node_modules'));
    put(SETTINGS, '{');
    expect(run('record')).toEqual([1, '', `workflow-uploads: ${SETTINGS} is not valid JSON\n`]);
    put(SETTINGS, '[]');
    expect(run('record')).toEqual([1, '', `workflow-uploads: ${SETTINGS} must hold an object\n`]);
    expect(existsSync(join(dir, NIGHTLY))).toBe(false);
    rmSync(join(dir, SETTINGS));
    put('.github/workflows/a.yml', 'a: [\n');
    expect(run('record')).toEqual([0, '.github/workflows/a.yml: not valid YAML, so what it uploads was not read\n'
      + `No step of the project's own workflows uploads files; ${SETTINGS} says so.\n`, '']);
  });
});
