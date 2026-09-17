# Issue tracker: GitHub

Issues and specs for this repo live as GitHub issues. Use the `gh` CLI for all operations.

## Conventions

- Create issues with `gh issue create`; use a body file for multiline content.
- Read issues with `gh issue view <number> --comments` and include labels.
- List and filter issues with `gh issue list` JSON output.
- Comment, label, and close with the corresponding `gh issue` commands.
- Infer the repository from the GitHub remote while inside this clone.

Pull requests are not a triage request surface.

When a skill says to publish to the issue tracker, create a GitHub issue. When it says to fetch a ticket, read the full issue body and comments.

Use GitHub's native issue dependencies for blocking edges when available. Otherwise, record `Blocked by: #<number>` in the issue body. A ticket is ready only when every blocker is closed.
