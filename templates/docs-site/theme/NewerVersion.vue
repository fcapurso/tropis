<script setup>
import { computed, onMounted, watch, watchEffect } from 'vue';
import { useData } from 'vitepress';
import { useVersions } from './versions.mjs';

const { page, site, localeIndex } = useData();
const { current, latest, root, homeOf, say } = useVersions();
const published = /^\d+\.\d+$/.test(current);
const newer = computed(() => published && latest.value !== null && latest.value !== current);

// VitePress moves its fixed top bar down by this height.
watchEffect(() => {
  if (typeof document === 'undefined') return;
  document.documentElement.style.setProperty('--vp-layout-top-height', newer.value ? '40px' : '0px');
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
onMounted(toLatestNotes);
watch([latest, () => page.value.relativePath], toLatestNotes);
</script>

<!-- target="_self" keeps VitePress's router, which knows only this version's pages, from
     taking the click: without it the link does nothing. -->
<template>
  <div v-if="newer" class="tropis-newer" role="note">
    <span class="wide">{{ `${say('olderVersion')} ` }}</span>
    <span class="narrow">{{ `${say('olderVersionShort')} ` }}</span>
    <a :href="homeOf(latest)" target="_self"><span class="wide">{{ say('readNewest') }}</span><span class="narrow">{{ say('readNewestShort') }}</span></a>.
  </div>
</template>

<style scoped>
.tropis-newer {
  position: relative;
  z-index: var(--vp-z-index-layout-top, 40);
  box-sizing: border-box;
  height: 40px;
  overflow: hidden;
  padding: 8px 16px;
  background: var(--vp-c-warning-soft);
  color: var(--vp-c-text-1);
  font-size: 14px;
  line-height: 24px;
  text-align: center;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.tropis-newer .narrow {
  display: none;
}
/* A phone has no room for the long line, and the bar's height is fixed, so the short
   line keeps the link in view. */
@media (max-width: 640px) {
  .tropis-newer .wide {
    display: none;
  }
  .tropis-newer .narrow {
    display: inline;
  }
}
.tropis-newer a {
  color: var(--vp-c-brand-1);
  text-decoration: underline;
}
</style>

<style>
/* Below this width VitePress's bars are not fixed: they already sit under the line, and
   moving them down as well would leave a gap, and the close button under the open menu. */
@media (max-width: 959px) {
  .VPNav {
    top: 0 !important;
  }
  .VPLocalNav {
    padding-top: 0 !important;
  }
}
</style>
