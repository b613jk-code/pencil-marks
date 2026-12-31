# Local checks

The tests below use example text. Use a disposable vault for integration tests. Do not copy the test runner into a personal vault.

## Automated checks

Run from the repository root.

- `npm ci --ignore-scripts` installs development tools only.
- `npm run verify` builds the release, exercises selection, persistence, export and translations, and runs the recommended rules from eslint-plugin-obsidianmd against the handwritten JavaScript and project metadata.
- `swift tests/webkit.swift` uses macOS WebKit with a temporary, nonpersistent browser session. The test uses mocked Obsidian classes and synthetic input at eight widths from 320 to 820 CSS pixels.
- `obsidian-integration.cjs` is a desktop-only test runner. It exercises the real reading renderer and synthetic input with a generated practice note in an isolated profile. Its guard requires a disposable vault at `/private/tmp/pencil-test.<random-alphanumeric>/TestVault`. To run, install the three plugin assets in that vault, then install the runner as `check-reading/main.js` with a separate desktop-only plugin manifest. Enable both in that temporary vault, loading Pencil Marks first. The runner modifies test data, creates notes, changes views and disables and re-enables Pencil Marks. It writes a results log next to TestVault. Do not ship this runner as a release asset.

- To test link handling, use `obsidian-links.cjs` in place of the desktop runner above. It creates example notes and applies both tools to 32 cases, including a loaded embed and a note link next to an empty HTML return target. It checks visible labels, destinations, markup and exact restoration, and exercises erasing and undo on footnotes and embeds. It opens saved copies with Pencil Marks disabled before re-enabling it. Allow the run to finish before closing the test profile.

## Releasing

1. Edit the inputs under src/ and update manifest.json, package.json, package-lock.json, versions.json and the changelog. Run `npm run verify` with development dependencies installed. Commit the generated main.js and styles.css alongside the sources. CI checks for drift.
2. On GitHub, run “Verify and attest Pencil Marks” on main. Match its commit and the hashes in its job summary against your checkout and the output of `npm run build`.
3. Tag that same commit with the manifest version without a leading v. Publish main.js, styles.css and manifest.json from dist/ as individual release files. Keep previously published releases intact.
4. Verify each downloaded file with `gh attestation verify <file> --repo b613jk-code/pencil-marks` and check the corresponding scan in the community directory.

## Physical iPad checklist

Use the practice vault or a copy of a non-sensitive note. Record the iPad model, iPadOS, Obsidian version and Pencil model with the results.

1. Open Reading view. Mark a single word, then drag in both directions across multiple wrapped lines. Check a word at the right edge and a word next to a link.
2. Scroll with a finger while the pen tools are open. Check that resting your palm does not create a mark. Check for unintended text selection, scrolling or a keyboard during a Pencil stroke.
3. Switch between highlight and underline, overlap colors, erase a mark, undo and redo. Add a comment, edit it, then jump to the passage from the list.
4. Rotate the device and try Split View, large text and dark mode. Verify that the toolbar fits and the same words remain marked.
5. Close and reopen the app. Check saved marks, rename the note inside Obsidian and export twice. Verify that both exports exist and exporting leaves the annotated Markdown unchanged. Disable the plugin, reopen the note and check the colors and underlines.
6. If the stylus is detected as a finger, test the finger marking option and record that the fallback was needed.
