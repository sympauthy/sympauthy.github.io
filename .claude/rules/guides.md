---
paths:
  - "pages/getting-started/index.md"
  - "pages/getting-started/run_locally.md"
  - "pages/deploy/*.md"
  - "pages/deploy/install/*.md"
  - "pages/deploy/production/*.md"
  - "pages/deploy/run/*.md"
  - "pages/integrate/*.md"
  - "pages/integrate/applications/*.md"
  - "pages/integrate/libraries/*.md"
  - "pages/integrate/beyond_sign_in/*.md"
---

# Writing rules for the guides

A guide takes one reader through one task: running SympAuthy locally in Get started, the operator deploying it in
Deploy & Operate, the developer of an application integrating it in Integrate. A section's `index.md` is not a guide
but its overview: it says what the section holds today and what is still to be written, and describes no page that
does not exist as if it did. `pages/integrate/beyond_sign_in/authorization_webhook.md` is looked up rather than followed, and keeps
the rules of [reference.md](reference.md).

- A guide states its prerequisites first: what the reader must have installed, running or decided before step one.
- A guide goes in order: numbered steps, each one doable with what the steps before it gave.
- A guide ends with a step that checks it worked: what the reader runs or opens, and what they see when it did.
- A guide links to Reference for every key it sets, rather than restating the key's table: it shows the value the
  task needs, and the reference page says what else the key accepts.
