import { ref, onMounted } from 'vue';
import { useData } from 'vitepress';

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
 */
export function useVersions() {
  const { theme } = useData();
  const current = theme.value.tropisVersion;
  const root = theme.value.tropisRoot ?? '/';
  const versions = ref([]);
  const latest = ref(null);
  onMounted(async () => {
    const published = await read(root);
    if (Array.isArray(published.versions)) versions.value = published.versions;
    if (typeof published.latest === 'string') latest.value = published.latest;
  });
  return { current, versions, latest, root };
}
