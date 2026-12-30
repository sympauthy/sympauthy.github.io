import type { MarkdownRenderer } from 'vitepress'

// The version of the latest release of each project the site documents, written once here and shown on every page
// naming it. A version changes in the push that brings its release's pages to `main`, once its image can be pulled,
// as docs/design/publishing.md says.
export const versions: Record<string, string> = {
  sympauthy: '0.5.0',
}

// A page writes `%<project>.version%` where it names a project's version, in its prose, its code blocks and the log
// lines it shows; the token is replaced before the Markdown is parsed, so it reaches code blocks too.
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
