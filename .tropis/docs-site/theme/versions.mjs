import { ref, onMounted } from 'vue';
import { useData } from 'vitepress';

let list = null;
const read = () => {
  list ??= fetch('/versions.json', { cache: 'no-cache' })
    .then((response) => (response.ok ? response.json() : {}))
    .catch(() => ({}));
  return list;
};

/**
 * The version this page belongs to, from the build, and the published versions, read
 * from /versions.json at the site's root when the page opens: a version published long
 * ago learns of every later one without being rebuilt. Where the file is missing, as in
 * a preview, the list stays empty and nothing is said about newer versions. Read
 * once per page load, whichever component asks first.
 */
export function useVersions() {
  const { theme } = useData();
  const current = theme.value.tropisVersion;
  const versions = ref([]);
  const latest = ref(null);
  onMounted(async () => {
    const published = await read();
    if (Array.isArray(published.versions)) versions.value = published.versions;
    if (typeof published.latest === 'string') latest.value = published.latest;
  });
  return { current, versions, latest };
}
