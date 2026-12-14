<script setup>
import { useVersions } from './versions.mjs';

const { current, versions, latest, root } = useVersions();
// Each version lives under its own address, <root><version>/, so a choice opens that
// version's first page.
function open(event) {
  window.location.href = `${root}${event.target.value}/`;
}
</script>

<template>
  <div class="tropis-version">
    <select :value="current" aria-label="Documentation version" @change="open">
      <option v-if="!versions.includes(current)" :value="current">{{ current }}</option>
      <option v-for="v in versions" :key="v" :value="v">{{ v }}{{ v === latest ? ' (latest)' : '' }}</option>
    </select>
  </div>
</template>

<style scoped>
.tropis-version {
  display: flex;
  align-items: center;
  margin-left: 12px;
}
.tropis-version select {
  min-height: 32px;
  padding: 2px 8px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 6px;
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  font-size: 14px;
}
</style>
