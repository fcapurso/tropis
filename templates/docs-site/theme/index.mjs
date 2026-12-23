// Tropis's theme for a project's user documentation: VitePress's default theme, with
// a version picker in the top bar and, on a version older than the newest, a line
// saying so. Installed to .tropis/docs-site/theme/ and replaced on update.
import DefaultTheme from 'vitepress/theme';
import { h } from 'vue';
import VersionPicker from './VersionPicker.vue';
import NewerVersion from './NewerVersion.vue';

export default {
  extends: DefaultTheme,
  Layout: () => h(DefaultTheme.Layout, null, {
    'nav-bar-content-after': () => h(VersionPicker),
    'layout-top': () => h(NewerVersion),
    'doc-before': () => h(NewerVersion, { place: 'page' }),
    'page-top': () => h(NewerVersion, { place: 'page wide' }),
    'home-hero-before': () => h(NewerVersion, { place: 'page wide' }),
  }),
};
