/**
 * A version's first page: in the reader's language where that version has it, else in its
 * default language.
 * @param {{ root: string, version: string, folder?: string, language: string, languages: Record<string, string[]> }} to
 *   `folder` is where the version is read, `latest` or its own; `language` is VitePress's
 *   `localeIndex`, `root` for the default language; `languages` is that of versions.json.
 */
export function versionHome({ root, version, folder = version, language, languages }) {
  const speaks = language !== 'root' && (languages[version] ?? []).includes(language);
  return `${root}${folder}/${speaks ? `${language}/` : ''}`;
}
