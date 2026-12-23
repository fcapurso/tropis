import { computed, ref, onMounted } from 'vue';
import { useData } from 'vitepress';
import { versionHome } from './home.mjs';

let list = null;
const read = (root) => {
  list ??= fetch(`${root}versions.json`, { cache: 'no-cache' })
    .then((response) => (response.ok ? response.json() : {}))
    .catch(() => ({}));
  return list;
};

/**
 * The version this page belongs to, from the build, and the published versions, read
 * from versions.json at the site's root when the page opens: a version published long
 * ago learns of every later one without being rebuilt. Where the file is missing, as in
 * a preview, the list stays empty and nothing is said about newer versions. Read
 * once per page load, whichever component asks first. `root` is the path the site is
 * served under, `userDocs.root`, which every path from the site's root starts with.
 * `homeOf` is a version's first page, from home.mjs, and `say` one of the site's own words.
 */
export function useVersions() {
  const { theme, localeIndex } = useData();
  const current = theme.value.tropisVersion;
  const root = theme.value.tropisRoot ?? '/';
  const versions = ref([]);
  const latest = ref(null);
  const languages = ref({});
  onMounted(async () => {
    const published = await read(root);
    if (Array.isArray(published.versions)) versions.value = published.versions;
    if (typeof published.latest === 'string') latest.value = published.latest;
    if (published.languages) languages.value = published.languages;
  });
  const homeOf = (version, folder) => versionHome({
    root, version, folder, language: localeIndex.value, languages: languages.value,
  });
  // The site's own words, translated by the language's language.json. The English here is
  // the same as LABELS in user-docs-languages.mjs.
  const labels = computed(() => ({
    version: 'Documentation version',
    latest: 'latest',
    olderVersion: 'This is the documentation for version {version}. Version {latest} is the newest:',
    readNewest: 'read the documentation for {latest}',
    olderVersionShort: 'Version {version}.',
    readNewestShort: 'Read {latest}, the newest',
    ...theme.value.tropisLabels,
  }));
  const say = (label) => labels.value[label].replaceAll('{version}', current).replaceAll('{latest}', latest.value ?? '');
  return { current, versions, latest, root, homeOf, say };
}
