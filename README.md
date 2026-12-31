# Pencil Marks

[한국어 사용법](README.ko.md)

Highlight and underline passages in Reading view with Apple Pencil or a mouse. Version 2 writes new marks directly into your Markdown note. Open the same file in Obsidian 1.14.4 or newer to see the colors and underlines even without Pencil Marks.

## Install or update

In Settings → Community plugins, search for Pencil Marks, install it and enable it in the vault you want to use. To upgrade from 1.x, back up your notes and `.obsidian/plugins/pencil-marks/data.json`, then use Check for updates. Installing the update does not convert your existing notes. The new plugin data format cannot be read by 1.x, so keep the backup if you plan to downgrade.

## Mark a passage

Open a Markdown note in Reading view and tap the pen. Use a stylus or mouse to tap a word or drag across passages. Finger marking is off by default so you can scroll. Use the marks list to change a color, add a comment or export a new note. Erasing and undoing also update the file. Undo history is limited to 50 actions per note in the current session.

Highlighter strokes use [Obsidian highlight colors](https://obsidian.md/help/syntax#Highlight%20colors), for example `==🔵Reference==`. Embedded notes and addresses ending in `=` or containing `==` use the equivalent `<mark data-highlight="blue">…</mark>` to preserve their syntax. Underlines use `<u style="text-decoration-color:#358be3">Reference</u>`. Other viewers may show literal markup. Selections are split at line breaks and formatting boundaries. Complex formatting or changed source text can prevent a safe match. Edit manual highlights in Obsidian.

## Mark text with links

Drag across a link to include it in a passage. Starting or ending a stroke inside a link selects its whole label, even with word snapping off. For example, tapping “notes” in `[[Book|Reading notes]]` marks “Reading notes”. Close the pen tools to follow the link. Erasing the mark preserves the original link and alias.

- Strokes include reference links, labels with emphasis or nested brackets, HTML links and addresses such as `<person@example.org>`.
- Mark the visible number for `[^1]` or `^[inline note]`, or the whole embedded area for `![[Note]]`. The footnote text and the original embedded file stay unchanged.
- A bare `zotero://…` address stays plain text. Use `[Paper](zotero://…)` for a clickable link.

## Assign hotkeys

In Settings → Hotkeys, search for `Pencil Marks`. Select + next to a command and press your preferred keys. Pencil Marks leaves shortcuts unassigned. Here are examples for Mac.

| Command | Mac example |
| --- | --- |
| Select underline | Control + Shift + U |
| Select highlighter | Control + Shift + H |
| Switch between highlighter and underline | Control + Shift + T |
| Toggle eraser and previous tool | Control + Shift + E |
| Toggle pen tools | Control + Shift + P |
| Undo last mark change | Control + Shift + Z |
| Redo last mark change | Control + Shift + Y |

Select either pen directly, even while erasing or with the toolbar closed. Pressing the same shortcut again keeps that pen selected. Existing shortcuts stay in place. If Control + Shift + H already switches pens, reassign that shortcut or choose another key for the highlighter.

Switching tools opens the toolbar in Reading view, even from the editor. Each pen keeps its own color. Toggle the eraser again to return to the previous pen in that pane. Switching pens while erasing selects the other pen.

Undo and redo work on the active note in Reading view, even with the toolbar closed. For example, undo restores a mark you just erased. Redo erases it again. The commands share the toolbar’s history, which resets when the plugin or app restarts.

## Bring previous marks into a note

Old annotations stay local until you choose “Write previous marks to this note” from the list or command palette. Conversion makes a backup beside the original. A failed match stops the conversion. Old pink and mint colors become red and green. Undo leaves the backup in place.

## Storage and privacy

Comments stay in the plugin data file. To share them as Markdown, export the marked passages from the list.

The plugin is free and offline, with no telemetry, accounts, ads or automatic updates. The plugin's data.json contains plain-text note paths, quotes, nearby context, selected link markup, comments and preferences. The file may be synced by your vault provider. Manual edits to a marked line on another device can break the association with comments and eraser actions. Finish syncing before switching devices. Back up plugin data before uninstalling or reverting to the previous format.

## Verify a release

Check out the release tag and run `npm run build` with Node.js 24. Starting with 2.0.2 the build assembles main.js and styles.css from src/ and LICENSE. The repository includes both output files for direct installation. The build also writes all three installation files to `dist/` and prints their SHA-256 hashes. Compare those hashes to the downloaded files. Starting with 2.0.1, you can also check a downloaded file with `gh attestation verify main.js --repo b613jk-code/pencil-marks`. Repeat for styles.css and manifest.json.

See [local checks](tests/README.md) for automated tests and the release procedure. Released under the [MIT License](LICENSE).
