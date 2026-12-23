<script setup>
import { computed, onMounted, watch, watchEffect } from 'vue';
import { useData } from 'vitepress';
import { useVersions } from './versions.mjs';

const props = defineProps({ place: { type: String, default: 'top' } });
const { page, site, localeIndex } = useData();
const { current, latest, root, homeOf, say } = useVersions();
const published = /^\d+\.\d+$/.test(current);
const newer = computed(() => published && latest.value !== null && latest.value !== current);

// From 960 pixels wide VitePress fixes its bars, and moves them down by this height, the
// one setting it has for a line above them. Below that the line stands above the page's
// text instead, where the bars scroll away with it.
watchEffect(() => {
  if (typeof document === 'undefined' || props.place !== 'top') return;
  document.documentElement.classList.toggle('tropis-older-version', newer.value);
});

// Every version shows the newest release notes: the page of an older version opens
// the one under latest/, once the published list says there is one, in the reader's
// language where the newest version has it.
function toLatestNotes() {
  const notes = `${localeIndex.value === 'root' ? '' : `${localeIndex.value}/`}release-notes.md`;
  if (published && latest.value !== null && page.value.relativePath === notes
    && site.value.base !== `${root}latest/`) {
    window.location.replace(`${homeOf(latest.value, 'latest')}release-notes.html`);
  }
}
if (props.place === 'top') {
  onMounted(toLatestNotes);
  watch([latest, () => page.value.relativePath], toLatestNotes);
}
</script>

<!-- target="_self" keeps VitePress's router, which knows only this version's pages, from
     taking the click: without it the link does nothing. -->
<template>
  <div v-if="newer" class="tropis-newer" :class="place" role="note">
    {{ say('olderVersion') }} <a :href="homeOf(latest)" target="_self">{{ say('readNewest') }}</a>.
  </div>
</template>

<style scoped>
.tropis-newer {
  background: var(--vp-c-warning-soft);
  color: var(--vp-c-text-1);
  font-size: 14px;
  line-height: 24px;
}
.tropis-newer.top {
  position: relative;
  z-index: var(--vp-z-index-layout-top);
  box-sizing: border-box;
  height: 40px;
  overflow: hidden;
  padding: 8px 16px;
  text-align: center;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.tropis-newer.page {
  margin-bottom: 24px;
  padding: 8px 16px;
  border-radius: 8px;
}
/* Where VitePress gives the page no margin of its own. */
.tropis-newer.wide {
  margin: 16px 24px;
}
@media (max-width: 959px) {
  .tropis-newer.top {
    display: none;
  }
}
@media (min-width: 960px) {
  .tropis-newer.page {
    display: none;
  }
}
.tropis-newer a {
  color: var(--vp-c-brand-1);
  text-decoration: underline;
}
</style>

<style>
@media (min-width: 960px) {
  .tropis-older-version {
    --vp-layout-top-height: 40px;
  }
}
</style>
