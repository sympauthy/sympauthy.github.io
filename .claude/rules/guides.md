---
paths:
  - "docs/getting-started/index.md"
  - "docs/getting-started/run_locally.md"
  - "docs/deploy/*.md"
  - "docs/deploy/install/*.md"
  - "docs/deploy/production/*.md"
  - "docs/deploy/run/*.md"
  - "docs/integrate/*.md"
  - "docs/integrate/applications/*.md"
  - "docs/integrate/libraries/*.md"
  - "docs/integrate/beyond_sign_in/*.md"
---

# Writing rules for the guides

A guide takes one reader through one task: running SympAuthy locally in Get started, the operator deploying it in
Deploy & Operate, the developer of an application integrating it in Integrate. A section's `index.md` is not a guide
but its overview: it says what the section holds today and what is still to be written, and describes no page that
does not exist as if it did. `docs/integrate/beyond_sign_in/authorization_webhook.md` is looked up rather than followed, and keeps
the rules of [reference.md](reference.md).

- A guide states its prerequisites first: what the reader must have installed, running or decided before step one.
- A guide goes in order: numbered steps, each one doable with what the steps before it gave.
- A guide ends with a step that checks it worked: what the reader runs or opens, and what they see when it did.
- A guide links to Reference for every key it sets, rather than restating the key's table: it shows the value the
  task needs, and the reference page says what else the key accepts.
