import type { MarkdownRenderer } from 'vitepress'

// The version of the latest release of each project the site documents, written once here and shown on every page
// naming it. A version changes in the push that brings its release's pages to `main`, once its image can be pulled,
// as docs/design/publishing.md says.
export const versions: Record<string, string> = {
  sympauthy: '0.5.0',
}

// A page writes `%<project>.version%` where it names a project's version, in its prose, its code blocks and the log
// lines it shows; the token is replaced before the Markdown is parsed, so it reaches code blocks too. Only the page's
// body is replaced: its frontmatter and a snippet it imports with `<<<` keep the token, which the built page refuses.
const versionToken = /%([a-z][a-z0-9-]*)\.version%/g

export function replaceVersions(md: MarkdownRenderer): void {
  md.core.ruler.before('normalize', 'versions', (state) => {
    state.src = state.src.replace(versionToken, (token, project: string) => {
      const version = versions[project]
      if (!version) {
        throw new Error(`${state.env.relativePath ?? 'A page'} names ${token}, but versions.ts holds no ${project}`)
      }
      return version
    })
  })
}

// A token left in a built page, from its frontmatter or an imported snippet, fails the build rather than reaching it.
export function checkVersionsReplaced(html: string, page: string): void {
  const token = html.match(versionToken)?.[0]
  if (token) {
    throw new Error(`${page} names ${token} outside its body, where it is not replaced`)
  }
}
