# Pencil Marks

Highlight and underline passages in Markdown Reading view. Tap a word with Apple Pencil or drag across several lines. Use a finger to scroll. Pencil Marks keeps the original note intact and lets you revisit your annotations or export them to a separate Markdown note.

[한국어 사용법](README.ko.md)

## Mark a passage

1. Open a Markdown note in Reading view. Tap the pen button near the bottom right. From the editor, run `Pencil Marks: Toggle pen tools` to switch views and open the toolbar.
2. Choose the highlighter or underline tool and one of five colors. Each tool remembers its color.
3. Tap a word or drag from the first character to the last, in either direction. A single drag can span multiple lines or visible paragraphs. Use a mouse on desktop.
4. Open the list to review marked passages in reading order. Tap a passage to jump back to the note, or use its edit button to change the color or add a comment.
5. Select `Export to Markdown` to save a new note beside the original. The export links back to the source. If that filename exists, the plugin adds a number.

With the eraser, tap once to remove a mark. A drag removes every mark intersecting the selected range, including attached comments. Use undo to restore them. The undo and redo history holds up to 50 changes per note in the current session.

## Pen settings

- Turn off `Snap to words` to drag over individual characters. A tap still selects a word.
- Move the toolbar to the top to reach the last lines of a page.
- If the device treats your stylus as a finger, enable `Mark with a finger`. Close the toolbar to scroll while that option is enabled.
- Hide the pen button if you prefer commands. `Show marked passages` opens the list at any time from a Markdown note.

The interface, commands and export labels follow Obsidian’s language setting. Korean is used for Korean installations and English for other languages. Changing languages preserves your marks, quotations and comments.

## Installation

Requires Obsidian 1.11.7 or later. To install a release manually, put `main.js`, `manifest.json` and `styles.css` in `<vault>/.obsidian/plugins/pencil-marks/`, then reload Obsidian and enable Pencil Marks under Settings → Community plugins. If you use a custom configuration folder, substitute its name for `.obsidian`. For a manual update, replace only the three release files.

## Storage and privacy

Pencil Marks is free. It runs locally, requires no account or network access, and contains no analytics, ads or automatic updater.

The plugin stores note paths, marked text, short surrounding excerpts, positions, comments and preferences in plain text in `.obsidian/plugins/pencil-marks/data.json`. Your vault sync provider may copy this file. Changes on multiple devices are not merged. Allow one device to finish syncing before switching devices.

Back up `data.json` before uninstalling or moving to a new device. An exported Markdown note contains the passages and comments, but cannot restore mark positions. Deleting a source note does not remove its stored excerpts. To remove an excerpt, delete its mark before deleting the source note.

## Limits

- Annotations appear in Reading view with the plugin enabled. They are separate from Markdown syntax. You can read exported notes without the plugin.
- Moving or renaming a file inside Obsidian updates its stored path while the plugin is running. Large edits, duplicate passages or moving files outside Obsidian can break the match. The list retains the saved quotation.
- Designed for selectable text. Embedded notes, images, formulas, code blocks, PDF annotation, freehand ink and Pencil hardware gestures are outside the scope of this release.
- Apple Pencil support uses browser pen and stylus events. Desktop Obsidian and macOS WebKit have been tested with simulated input. Physical iPad and Apple Pencil testing is pending.

## Development

The root `main.js` is the complete source and the release file. No compilation, bundling or runtime dependencies beyond Obsidian are needed. To run the local checks with a recent Node.js 22 or 24 installation, use `npm ci --ignore-scripts` and `npm run verify`. The optional macOS WebKit test runs with `swift tests/webkit.swift`. See [test notes](tests/README.md).

Released under the [MIT License](LICENSE).
