# BandUp — Form placeholders

Run from the BandUp frontend root after extracting this directory. Compatible with the local technical cleanup, profile management and profile placeholders patches; the script scans the actual local source rather than overwriting it with older GitHub copies.

```powershell
node bandup-form-placeholders/apply.mjs --dry-run
node bandup-form-placeholders/apply.mjs --apply
npm run dev
```

The dry-run lists every proposed insertion and any eligible control that cannot be mapped safely. Existing placeholders are preserved. It scans non-test TSX files with the project's TypeScript parser, uses context-specific rules for authentication, profile, forum, notes, feedback, support, contact and question-bank forms. It excludes exam answer inputs, readonly fields, file/date inputs, checkboxes/radios and selects with their existing option labels. Rich authoring editors get aria-placeholder and a CSS-generated hint in their existing stylesheet, not persisted content. Password prompts describe the action, not an example password. No changes to storage, credentials, validation, routes or business rules.

Apply backs up changed sources outside the project, runs `npm run typecheck`, `npm test` and `npm run build`, and restores the original sources if a command fails. Re-running is safe. No GitHub changes are made automatically. Check the dry-run REVIEW lines for unmapped local controls; these are deliberately left unchanged rather than guessed. The actual full test suite was not run in the packaging environment; syntax and simulated apply/rollback were checked.
