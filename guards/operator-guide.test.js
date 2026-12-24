// Level: integration
/**
 * Tests scripts/operator-guide.mjs: what it finds missing, behind or the project's own, what
 * it writes and what it records, in throwaway projects beside a throwaway Tropis whose tags
 * hold earlier templates. Reads files beside it, never FRAMEWORK_ROOT.
 */
import {
  copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { onOffer, paragraphs, sections, standing, written } from '../scripts/operator-guide.mjs';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const GIT_ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
const run = (cwd, command, ...args) => spawnSync(command, args, { cwd, encoding: 'utf8', env: GIT_ENV });
const git = (cwd, ...args) => {
  const r = run(cwd, 'git', '-c', 'user.name=t', '-c', 'user.email=t@example.test', ...args);
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
};

const EARLIER = `# {{PROJECT_NAME}} — the guide

Hello.

## Setup

Install it.

    npm ci

## Pipeline

It runs in stages.

It ends in one check.
`;
const TEMPLATE = `# {{PROJECT_NAME}} — the guide

Hello.

## Setup

Install it.

    npm ci

It came from \`{{BLUEPRINT_URL}}\`.

## Testing

Write the
strategy.

## Pipeline

It runs in five stages.

It ends in one check.

A deploy follows.
`;
const GUIDE = `# Harbour — the guide

Hello.

## Setup

Install
it.

    npm ci

It came from \`https://example.com/t\`.

## Pipeline

Ask Sam first.

It runs in stages.

Ours has no deploy.

It ends in one check.

The check is called gate.

## Friday

We never deploy.


Two blank lines above.
`;
const fill = (p) => p.replace('{{PROJECT_NAME}}', 'Harbour').replace('{{BLUEPRINT_URL}}', 'https://example.com/new');
const TEXTS = { guide: GUIDE, template: TEMPLATE, earlier: [EARLIER] };
const at = (all, name) => all.find((s) => s.name === name);

describe('what is on offer', () => {
  // covers unit: operator-guide-follows-its-template#1
  it('is each section the guide lacks and each whose text is behind, with what is new', () => {
    const all = standing(TEXTS);
    expect(all.map((s) => [s.name, s.state])).toEqual([
      ['opening', 'current'], ['Setup', 'current'], ['Testing', 'missing'], ['Pipeline', 'behind'],
    ]);
    expect(onOffer(all).map((s) => s.name)).toEqual(['Testing', 'Pipeline']);
    expect(at(all, 'Pipeline').news).toEqual(['It runs in five stages.', 'A deploy follows.']);
  });

  // covers unit: operator-guide-follows-its-template#3
  it("tells the project's own text from an earlier release's, and counts both as its own without the releases", () => {
    const own = ['Ask Sam first.', 'Ours has no deploy.', 'The check is called gate.'];
    expect(at(standing(TEXTS), 'Pipeline').own).toEqual(own);
    expect(at(standing({ ...TEXTS, earlier: [] }), 'Pipeline').own)
      .toEqual([own[0], 'It runs in stages.', own[1], own[2]]);
  });

  // covers unit: operator-guide-follows-its-template#5
  it('is nothing for a guide that holds everything, filled in and wrapped in its own way', () => {
    expect(onOffer(standing({ guide: fill(TEMPLATE).replace('Write the\nstrategy.', 'Write the strategy.'), template: TEMPLATE }))).toEqual([]);
  });

  it('reads no heading and no paragraph break inside a code fence', () => {
    const text = '## A\n\nSee:\n\n```\n## not a heading\n\nstill code\n```\n\n## B\n\nx\n';
    expect(sections(text).map((s) => s.name)).toEqual(['opening', 'A', 'B']);
    expect(paragraphs(text)).toEqual(['## A', 'See:', '```\n## not a heading\n\nstill code\n```', '## B', 'x']);
  });
});

describe('text that looks like Tropis\'s and is not', () => {
  const one = (guide, template, earlier = []) => ({ guide, template, earlier, fill });
  const earlier = '## A\n\nRun:\n\n    npm test\n\nOld.\n\n## B\n\nFirst.\n';
  const template = '## A\n\nRun:\n\n    npm test\n\n## B\n\nFirst.\n\nSecond.\n';

  // covers unit: operator-guide-follows-its-template#3
  it('stays when Tropis ships it in another section', () => {
    const texts = one('## B\n\nBefore you push, run:\n\n    npm test\n\nWait for Sam.\n\nFirst.\n', template, [earlier]);
    expect(at(standing(texts), 'B').own).toEqual(['Before you push, run:\n\n    npm test', 'Wait for Sam.']);
    expect(written(texts, 'B')).toBe('## B\n\nBefore you push, run:\n\n    npm test\n\nWait for Sam.\n\nFirst.\n\nSecond.\n');
  });

  // covers unit: operator-guide-follows-its-template#3
  it('stays when the project repeats it in its own section', () => {
    const texts = one('## A\n\nRun:\n\n    npm test\n\nOld.\n\nThen again:\n\n    npm test\n', template, [earlier]);
    expect(at(standing(texts), 'A')).toMatchObject({ gone: ['Old.'], own: ['Then again:\n\n    npm test'] });
    expect(written(texts, 'A').match(/npm test/g)).toHaveLength(2);
  });

  // covers unit: operator-guide-follows-its-template#3
  it('keeps a command with the instruction that leads into it, before Tropis\'s own copy or without one', () => {
    const top = 'Before you push, run:\n\n    npm test\n\nThen wait for Sam.\n\n';
    const both = one(`## A\n\n${top}Run:\n\n    npm test\n`, `${template.split('## B')[0]}New.\n`);
    expect(written(both, 'A')).toBe(`## A\n\n${top}Run:\n\n    npm test\n\nNew.\n`);
    const alone = one(`## B\n\n${top}First.\n`, '## B\n\nFirst.\n\nThe check:\n\n    npm test\n');
    expect(written(alone, 'B')).toBe(`## B\n\n${top}First.\n\nThe check:\n\n    npm test\n`);
    const unled = one('## A\n\nOurs.\n\n    npm test\n\nRun:\n\n    npm test\n', `${template.split('## B')[0]}New.\n`);
    expect(written(unled, 'A')).toBe('## A\n\nOurs.\n\n    npm test\n\nRun:\n\n    npm test\n\nNew.\n');
  });

  // covers unit: operator-guide-follows-its-template#5
  it('may introduce Tropis\'s one copy of a command, which is then neither offered nor doubled', () => {
    const now = '## A\n\n    npm ci\n\nThen more.\n';
    const guide = '## A\n\nCopy the settings, **then run:**\n\n    npm ci\n\nThen more.\n';
    expect(at(standing(one(guide, now)), 'A')).toMatchObject({ state: 'current', own: ['Copy the settings, **then run:**\n\n    npm ci'] });
    expect(written(one(guide, now), 'A')).toBe(guide);
  });

  // covers unit: operator-guide-follows-its-template#3
  it('keeps every command its lead-in introduces, and stays next to what it introduces', () => {
    const steps = 'Before you push:\n\n    npm run x\n\n    npm run y\n';
    const old = '## B\n\nFirst.\n\n    npm run x\n\nThen:\n\n    npm run y\n';
    expect(written(one(`## B\n\nFirst.\n\n${steps}`, template, [old]), 'B')).toBe(`## B\n\nFirst.\n\n${steps}\nSecond.\n`);
    const list = one('## B\n\nFirst.\n\nNot for us:\n\n- a\n', '## B\n\nFirst.\n\nSecond.\n\n- a\n');
    expect(written(list, 'B')).toBe('## B\n\nFirst.\n\nSecond.\n\nNot for us:\n\n- a\n');
  });

  // covers unit: operator-guide-follows-its-template#5
  it('may add a command beside Tropis\'s, under its sentence', () => {
    for (const code of ['    lint\n\n    npm test', '    npm test\n\n    lint']) {
      const texts = one(`## A\n\nRun:\n\n${code}\n`, '## A\n\nRun:\n\n    npm test\n');
      expect(at(standing(texts), 'A')).toMatchObject({ state: 'current', own: [`Run:\n\n${code}`] });
    }
  });

  // covers unit: operator-guide-follows-its-template#1
  it('is not a command an earlier release gave under that sentence and this one does not', () => {
    const old = '## A\n\nRun:\n\n    npm test\n\n    npm old\n';
    const now = '## A\n\nRun:\n\n    npm test\n';
    expect(at(standing(one(old, now, [old])), 'A')).toMatchObject({ state: 'behind', own: [] });
    expect(written(one(old, now, [old]), 'A')).toBe(now);
  });

  // covers unit: operator-guide-follows-its-template#5
  it('is settled by one write wherever it stands, and never comes between a command and its lead-in', () => {
    const old = '## A\n\nThe report.\n\nThe board. Then run the checks:\n\n    npm test\n\nThey check.\n';
    const now = '## A\n\nThe report.\n\nThe page.\n\nMore. Then run the checks:\n\n    npm test\n\nThey check.\n\n    npm ci\n';
    const blocks = ['Before a release of ours:\n\n    npm test\n\n    npm run e2e', 'Ours:', '    npm test', '### Ours', 'Ours.\n\n    npm ci'];
    const body = sections(old)[1].body;
    for (const block of blocks) {
      for (let i = 0; i <= body.length; i += 1) {
        const guide = `${['## A', ...body.slice(0, i), block, ...body.slice(i)].join('\n\n')}\n`;
        const texts = one(guide, now, [old]);
        const out = written(texts, 'A');
        expect([block, i, onOffer(standing({ ...texts, guide: out }))]).toEqual([block, i, []]);
        expect(written({ ...texts, guide: out }, 'A')).toBe(out);
        expect(out).toContain(block);
        expect(out).toContain('More. Then run the checks:\n\n    npm test\n');
      }
    }
  });

  // covers unit: operator-guide-follows-its-template#3
  it('takes no new text of Tropis\'s under a heading of its own at a section\'s end', () => {
    const texts = one('## B\n\nFirst.\n\nA note.\n\n### Ours\n\nSam.\n', template);
    expect(written(texts, 'B')).toBe('## B\n\nFirst.\n\nA note.\n\nSecond.\n\n### Ours\n\nSam.\n');
  });

  // covers unit: operator-guide-follows-its-template#5
  it('may stand in another order than Tropis\'s without being offered or doubled', () => {
    const texts = one('## B\n\nSecond.\n\nFirst.\n', template);
    expect(at(standing(texts), 'B').state).toBe('current');
    expect(written(texts, 'B')).toBe('## B\n\nSecond.\n\nFirst.\n');
  });

  // covers unit: operator-guide-follows-its-template#1
  it('is on offer to take out when only an earlier release has it there', () => {
    const texts = one('## A\n\nRun:\n\n    npm test\n\nOld.\n\n## B\n\nFirst.\n\nSecond.\n', template, [earlier]);
    expect(onOffer(standing(texts)).map((s) => [s.name, s.news, s.gone])).toEqual([['A', [], ['Old.']]]);
    expect(onOffer(standing({ ...texts, guide: written(texts, 'A') }))).toEqual([]);
  });

  it('is no code fence when backticks follow on its line, and code differs by its indentation', () => {
    expect(sections('## A\n\n```x``` is it\n\n## B\n').map((s) => s.name)).toEqual(['opening', 'A', 'B']);
    const yaml = (indent) => `## A\n\n\`\`\`yaml\na:\n${indent}b: 1\n\`\`\`\n`;
    expect(onOffer(standing(one(yaml('  '), yaml('    ')))).map((s) => s.name)).toEqual(['A']);
  });

  it("gives no second title to a guide whose own is not its first line", () => {
    const texts = one('<!-- c -->\n\n# Our own guide\n\n## A\n\nx\n', TEMPLATE);
    expect(written(texts, 'opening')).toBe('<!-- c -->\n\n# Our own guide\n\nHello.\n\n## A\n\nx\n');
  });
});

describe('a section written', () => {
  // covers unit: operator-guide-follows-its-template#2
  it('goes in before the next section the guide has, and leaves the rest as it was', () => {
    const out = written({ ...TEXTS, fill }, 'Testing');
    expect(out).toBe(GUIDE.replace('## Pipeline', '## Testing\n\nWrite the\nstrategy.\n\n## Pipeline'));
  });

  // covers unit: operator-guide-follows-its-template#3
  it("replaces only an earlier release's text, and keeps the project's own where it stood", () => {
    const out = written({ ...TEXTS, fill }, 'pipeline');
    expect(at(sections(out), 'Pipeline').body).toEqual([
      'Ask Sam first.', 'It runs in five stages.', 'Ours has no deploy.', 'It ends in one check.',
      'The check is called gate.', 'A deploy follows.',
    ]);
    expect(out.endsWith('## Friday\n\nWe never deploy.\n\n\nTwo blank lines above.\n')).toBe(true);
  });

  // covers unit: operator-guide-follows-its-template#2
  it("keeps the guide's own filling of a paragraph it has, and fills a new one", () => {
    expect(written({ ...TEXTS, fill }, 'Setup')).toContain('`https://example.com/t`');
    const without = GUIDE.replace('It came from `https://example.com/t`.\n\n', '');
    expect(written({ ...TEXTS, guide: without, fill }, 'Setup')).toContain('It came from `https://example.com/new`.');
  });

  it('keeps the line endings of a guide written with carriage returns', () => {
    const out = written({ ...TEXTS, guide: GUIDE.replace(/\n/g, '\r\n'), fill }, 'Testing');
    expect(out.replace(/\r\n/g, '')).not.toContain('\n');
    expect(out.replace(/\r\n/g, '\n')).toBe(written({ ...TEXTS, fill }, 'Testing'));
  });
});

/** A project with the guide and the current template installed, and a Tropis whose one tag holds the earlier. */
function inProject(files, check) {
  const parent = mkdtempSync(join(tmpdir(), 'operator-guide-'));
  const [root, tropis] = [join(parent, 'project'), join(parent, 'tropis')];
  const write = (base, rel, text) => {
    mkdirSync(dirname(join(base, rel)), { recursive: true });
    writeFileSync(join(base, rel), text);
  };
  try {
    write(tropis, 'templates/README.md', EARLIER);
    git(tropis, 'init', '-q');
    git(tropis, 'add', '-A');
    git(tropis, 'commit', '-qm', 'x');
    git(tropis, 'tag', 'v0.1.0');
    const all = {
      '.tropis/README.md': GUIDE,
      '.tropis/templates/operator-guide.md': TEMPLATE,
      '.tropis/project.json': '{ "name": "Harbour", "public": true }\n',
      '.tropis/installed.json': '{ "version": "v0.2.0", "source": "https://example.com/new", "files": {} }\n',
      ...files,
    };
    for (const [rel, text] of Object.entries(all)) if (text !== null) write(root, rel, text);
    mkdirSync(join(root, '.tropis/scripts'), { recursive: true });
    for (const f of ['operator-guide.mjs', 'propose-upstream.mjs', 'installed-files.js', 'today.js']) {
      copyFileSync(join(repo, 'scripts', f), join(root, '.tropis/scripts', f));
    }
    return check({
      tropis,
      write: (rel, text) => write(root, rel, text),
      read: (rel) => (existsSync(join(root, rel)) ? readFileSync(join(root, rel), 'utf8') : null),
      guide: (...args) => run(parent, process.execPath, join(root, '.tropis/scripts/operator-guide.mjs'), ...args),
    });
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
}
const SETTINGS = '.tropis/project.json';

describe('operator-guide.mjs', () => {
  // covers integration: operator-guide-follows-its-template#1
  // covers integration: operator-guide-follows-its-template#2
  it('lists the sections with what is new, says how to offer them, and writes nothing', () => inProject({}, (p) => {
    const r = p.guide('--releases', p.tropis);
    expect(r.stderr).toBe('');
    expect(r.stdout).toContain('does not say: 2.');
    expect(r.stdout).toContain('Testing — not in the guide, 1 paragraph\n  + Write the strategy.');
    expect(r.stdout).toContain('Pipeline — 2 paragraphs new or reworded, 1 paragraph of an earlier release to take out\n  + It runs in five stages.\n  + A deploy follows.\n'
      + "  the project's own text there, kept by write: 3 paragraphs\n    Ask Sam first.");
    expect(r.stdout).toContain(`write "<section>" --releases ${p.tropis}`);
    expect(p.read('.tropis/README.md')).toBe(GUIDE);
    expect(p.guide('show', 'pipeline', '--releases', p.tropis).stdout).toContain('A deploy follows.');
  }));

  // covers integration: operator-guide-follows-its-template#3
  // covers integration: operator-guide-follows-its-template#5
  it('writes the sections taken, names what it kept, and then offers nothing', () => inProject({}, (p) => {
    const r = p.guide('write', 'Testing', 'Pipeline', '--releases', p.tropis);
    expect(r.stderr).toBe('');
    expect(r.stdout).toContain("Kept as the project's own in Pipeline; read each where it now stands:\n  Ask Sam first.\n");
    expect(r.stdout).toContain('Taken out of Pipeline, as text of an earlier release:\n  It runs in stages.\n');
    const guide = p.read('.tropis/README.md');
    expect(guide).not.toContain('It runs in stages.');
    for (const own of ['Ask Sam first.', 'Ours has no deploy.', 'The check is called gate.', 'We never deploy.']) expect(guide).toContain(own);
    expect(p.guide('--releases', p.tropis).stdout).toContain('has every section and paragraph');
  }));

  // covers integration: operator-guide-follows-its-template#4
  it('offers a section left again once the template changes it, and one the project writes never', () => inProject({}, (p) => {
    expect(p.guide('leave', 'Testing', '--why', 'We test elsewhere.').status).toBe(0);
    expect(p.guide('leave', 'pipeline', '--always').status).toBe(0);
    const settings = JSON.parse(p.read(SETTINGS));
    expect(settings).toMatchObject({
      name: 'Harbour', public: true, operatorGuide: { Testing: { why: 'We test elsewhere.' }, Pipeline: { left: 'always' } },
    });
    const quiet = p.guide().stdout;
    expect(quiet).toContain('has every section and paragraph');
    expect(quiet).toContain('Left until Tropis changes them: Testing.');
    expect(quiet).toContain('Written by the project itself: Pipeline.');
    p.write('.tropis/templates/operator-guide.md', TEMPLATE.replace('strategy.', 'strategy down.').replace('A deploy follows.', 'Two follow.'));
    const again = p.guide().stdout;
    expect(again).toContain('does not say: 1.');
    expect(again).toContain('Testing — not in the guide');
  }));

  // covers integration: a-better-local-version-is-proposed-to-tropis#4
  it("has the agent raise proposing the project's own text when it is better, and shows the reason next time", () => inProject({}, (p) => {
    const how = p.guide().stdout.replace(/\s+/g, ' ');
    expect(how).toContain("Where they keep the project's own text because it is better, see *When the project's own version is better* below first");
    expect(how).toContain("Where that wording is better than Tropis's, see *When the project's own version is better* below");
    expect(how).toContain('recommend queueing it for Tropis');
    expect(how).toContain('Queue nothing without their yes');
    expect(how).not.toContain('left before');
    p.guide('leave', 'Testing', '--why', 'Ours is clearer; queued for Tropis.');
    expect(p.guide().stdout).not.toContain('left before');
    p.write('.tropis/templates/operator-guide.md', TEMPLATE.replace('strategy.', 'strategy down.'));
    expect(p.guide().stdout).toContain('Testing — not in the guide, 1 paragraph\n  left before, because: Ours is clearer; queued for Tropis.\n');
  }));

  it('drops the record of a section written after all', () => inProject({}, (p) => {
    p.guide('leave', 'Testing');
    p.guide('write', 'Testing');
    expect(JSON.parse(p.read(SETTINGS))).toEqual({ name: 'Harbour', public: true });
  }));

  it('offers nothing to a project that removed its guide', () => inProject({ '.tropis/README.md': null }, (p) => {
    const r = p.guide();
    expect([r.status, r.stdout]).toEqual([0, 'This project has no .tropis/README.md, so there is nothing to compare.\n']);
  }));

  it.each([
    [['show', 'Nothing'], 'no section "Nothing". The sections are: opening; Setup; Testing; Pipeline.'],
    [['write'], 'usage: '],
    [['write', 'Testing', '--always'], 'usage: '],
    [['--releases', '/nowhere'], '/nowhere is not a git checkout of Tropis.'],
  ])('refuses %j and changes nothing', (args, message) => inProject({}, (p) => {
    const r = p.guide(...args);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(`operator-guide: ${message}`);
    expect(p.read('.tropis/README.md')).toBe(GUIDE);
  }));

  it('is the template setup installs', () => {
    expect(readFileSync(join(repo, 'scripts/set-up-project.sh'), 'utf8'))
      .toContain('cp "$BP/templates/README.md" "$PROJECT/.tropis/templates/operator-guide.md"');
  });
});
