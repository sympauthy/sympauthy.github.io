# Publishing

How the site follows the versions of what it documents: which branch documents which version, the
branch a pull request targets, how a version's pages reach `main` when it is released, and when the
site is deployed. The site documents two projects, each released on its own: the server,
`sympauthy/sympauthy`, and its Testcontainers module, `sympauthy/testcontainers-sympauthy`. How
each is released is that project's to say, the server's in [its releasing
document](https://github.com/sympauthy/sympauthy/blob/main/docs/design/releasing.md).

## What each branch documents

**`main` documents the latest released version of each project, and is what the site serves.** An
operator reading the site runs a released image, and an integrator a published module: a page
describing a key or a behaviour no release has yet would send them to configure what their version
refuses.

**A version not yet released is documented on a branch of its own, `<project>/X.Y.Z`**, where
`<project>` is `sympauthy` or `testcontainers` and `X.Y.Z` the milestone the version is released
under — `sympauthy/0.6.0`, `testcontainers/0.11.0`. The branch gathers the pages of every change in
that milestone, so they reach the site together, on the day the version they describe is released.

**A branch is kept per project, not one for the next release of everything.** The two projects are
released on their own days, and a branch shared between them would hold one project's pages back
until the other is released, or publish them early.

**An issue documenting an unreleased version is put in the milestone named like its branch**,
`sympauthy/0.6.0`. The milestone is what tells whoever picks the issue up which branch to start from
and target; an issue with no milestone documents what is released, and targets `main`.

## Which branch a pull request targets

**A change documenting a version not yet released targets that version's branch**: a feature, a key
or a default the version adds or changes. Its branch starts from the version branch, not from
`main`.

**Every other change targets `main`**: a correction or an addition to what released versions do,
a page restructured, the site's configuration, its dependencies, and the documents of `docs/`. It
is on the site as soon as it is merged, and reaches the version branches when they next merge
`main`.

**A pull request into a version branch is squashed, as one into `main` is.** Each change stays one
commit on the version branch, and that commit is what `main` receives at the release.

### Starting a version branch

**Whoever first documents a change of a version creates its branch, from `main`, and pushes it
before opening the pull request.**

```sh
git switch -c sympauthy/0.6.0 origin/main
git push -u origin sympauthy/0.6.0
```

**A milestone renamed renames its branch**, on GitHub, so the pull requests open against it follow:
a patch planned as `0.5.1` that becomes the minor `0.6.0` takes its pages with it.

```sh
gh api -X POST repos/sympauthy/sympauthy.github.io/branches/sympauthy/0.5.1/rename \
  -f new_name=sympauthy/0.6.0
```

## Keeping a version branch up to date

**Every merge into `main` is merged into each open version branch, by whoever merged it.** A
version branch that falls behind `main` would, at its release, undo a correction made since, or meet
it as a conflict nobody remembers the reason of. Merge `main` in right after, and resolve a conflict
there, where the change that caused it is still in mind:

```sh
git switch sympauthy/0.6.0 && git pull
git merge origin/main
git push
```

**`main` is merged into a version branch, never rebased onto.** Other pull requests are open against
the branch, and a rebase would rewrite the commits they start from.

## Releasing a version's pages

**Once a version is released, its branch is merged into `main` by a merge commit, and deleted.** The
release is the project's tag `vX.Y.Z` and its published release; the pages follow it, never come
before it. A merge commit keeps the commit of each change the branch gathered on `main`, where a
squash would fold the whole version into one; and it lets the other version branches merge `main`
without meeting the same changes again.

```sh
gh pr create --base main --head sympauthy/0.6.0 --title "The documentation describes SympAuthy 0.6.0"
gh pr merge <number> --merge --delete-branch
```

**The version the pages name changes in the push that brings the release's pages to `main`.** The
pages name the server's latest release through one value, in `pages/.vitepress/versions.ts`, as
[the pages standard](../standards/pages-standard.md#what-a-page-states) holds, so a release edits
that value rather than every page naming it. For a version with a branch, the branch's last commit
changes it, just before the branch is merged; no earlier commit does, since every merge into `main`
reaches each open version branch, and a value written early on one would conflict with the release
of another. For a release with no branch — one changing nothing the pages describe, as a branch
exists only once a change of its version is documented — a commit on `main` changes it once the
release is published.

**The value changes only once the release's image can be pulled** from
`ghcr.io/sympauthy/sympauthy` at its version, since the pages' commands pull it. Until then the
pages name the latest release, and the site never names a version its pages do not describe. The
value is written in the repository, not read from the server's releases as the site is built: the
site would then name a release before its pages reach `main`, and its build would depend on GitHub
answering.

**The other open version branches then merge `main`**, as after any merge into it.

**The milestone of the version is closed with its branch.** An issue still open in it moves to the
next version's milestone, and its pages to that version's branch.

## When the site is deployed

**The site is deployed on every push to `main`**, by `.github/workflows/deploy.yml`, and can be
deployed by hand from the Actions tab. `main` moves when a correction is merged or a version is
released, and either is meant to be on the site at once. A version branch is never deployed: its
pages are read locally with `npm run docs:dev`.

## What this document does not settle

**The pages of the next version, online.** A version branch is not served anywhere, so a reader
waiting for a version cannot read its pages before its release.

**A page of one project depending on another's unreleased version.** A Testcontainers version that
relies on a server version not yet released cannot link that version's pages until they reach
`main`; nothing here says whether the module's branch merges the server's.

**The documentation of an older version.** The site documents the latest release of each project
only, as the server patches no version but the latest before 1.0.

**The Testcontainers module's version, on the pages naming it.** `pages/.vitepress/versions.ts`
holds the server's alone; whether the module's joins it is left to a later issue.

**A protected `main`.** No branch is protected today, so nothing enforces the targets above.

---

← [How it works](index.md)
