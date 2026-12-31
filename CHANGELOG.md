# Pencil Marks 2.3.0

Assign separate hotkeys to “Select underline” and “Select highlighter” in Settings → Hotkeys → Pencil Marks. Each shortcut selects its pen directly, even while erasing or with the toolbar closed. Press it again to keep the same pen and color. Both shortcuts start unassigned. The existing switch command and your hotkeys stay in place.

## 한국어

설정 → 단축키에서 Pencil Marks를 검색하면 ‘밑줄 선택’과 ‘형광펜(하이라이트) 선택’에 각각 원하는 키를 지정할 수 있습니다. 지우개를 쓰거나 도구 막대를 닫아 둔 상태에서도 원하는 펜을 바로 선택합니다. 같은 키를 다시 눌러도 펜과 색이 유지됩니다. 새 명령은 기본 단축키가 없으며, 기존 전환 명령과 단축키는 그대로 유지됩니다.

# Pencil Marks 2.2.0

Assign hotkeys to undo and redo changes to marks in Reading view. In Settings → Hotkeys, search for `Pencil Marks` and choose “Undo last mark change” or “Redo last mark change”. Both commands work on the active note even with the pen toolbar closed. They share the toolbar’s history of up to 50 actions per note for the current session. Both shortcuts start unassigned.

## 한국어

읽기 보기에서 표시 작업을 되돌리거나 다시 실행할 수 있는 단축키를 추가했습니다. 설정 → 단축키에서 `Pencil Marks`를 검색하고 ‘마지막 표시 작업 실행 취소’와 ‘마지막 표시 작업 다시 실행’에 원하는 키를 지정하세요. 도구 막대를 닫아도 현재 노트에서 사용할 수 있습니다. 도구 막대와 같은 기록을 사용하며, 이번 세션에서 노트별로 최근 50개 작업까지 기억합니다. 기본으로 지정된 키는 없습니다.

# Pencil Marks 2.1.3

Fixed a problem that prevented marking any part of a paragraph when an empty HTML return anchor appeared before a footnote link. You can now mark the text alone, include the note number, or mark just the number. Both the return anchor and the link destination are preserved.

## 한국어

각주 번호 앞에 본문으로 돌아오기 위한 빈 HTML 태그가 있으면 문단 어디에도 표시를 저장할 수 없던 문제를 고쳤습니다. 이제 본문만 긋거나 각주 번호까지 함께 표시할 수 있습니다. 번호만 따로 표시해도 각주 링크와 돌아올 위치가 유지됩니다.

# Pencil Marks 2.1.2

You can now underline or highlight a sentence that contains links. Start or end a stroke inside a link to mark its whole label. For example, tapping “notes” in `[[Book|Reading notes]]` marks “Reading notes” and keeps the destination intact. Close the pen tools to follow the link.

- Keeps aliases, headings, block references, PDF pages and web addresses intact, including URLs ending in `==`.
- Supports reference links, formatted labels, nested brackets, HTML links and email addresses in angle brackets. Bare Zotero addresses stay plain text.
- Marks a footnote number or an embedded note as a unit. The footnote text and the original embedded file stay unchanged.

Requires Obsidian 1.14.4 or later. If upgrading from 1.x, back up your notes and `.obsidian/plugins/pencil-marks/data.json` first.

## 한국어

링크가 있는 문장에도 밑줄을 긋고 형광펜을 칠할 수 있습니다. 링크 중간에서 펜을 대거나 떼면 이름 전체가 표시됩니다. 예를 들어 `[[독서 노트|과학 철학]]을 읽었다`에서 ‘철학’을 찍으면 ‘과학 철학’만 표시됩니다. 펜 도구를 닫으면 링크를 눌러 원래 노트로 이동할 수 있습니다.

- 내부 링크의 별칭과 제목·블록·PDF 페이지로 연결되는 주소를 유지합니다. `==`로 끝나는 웹 주소도 잘리지 않습니다.
- 참조형 링크, 강조 서식이나 대괄호가 들어간 링크 이름, HTML 링크, 꺾쇠로 감싼 이메일 주소도 표시할 수 있습니다. 주소만 적은 `zotero://…`는 일반 텍스트로 유지됩니다.
- 일반 각주와 인라인 각주는 본문의 번호에, 노트 임베드는 불러온 영역 전체에 표시됩니다. 각주 내용과 불러온 노트의 원문은 그대로입니다.

Obsidian 1.14.4 이상에서 사용할 수 있습니다. 1.x에서 업데이트한다면 노트와 `.obsidian/plugins/pencil-marks/data.json`을 먼저 백업하세요.

# Pencil Marks 2.1.0

Assign hotkeys in Settings → Hotkeys to switch between highlighter and underline or toggle the eraser and return to the previous pen. Each pen keeps its color. The existing toolbar command keeps its shortcut. No keys are assigned by default.

## 한국어

설정 → 단축키에서 Pencil Marks를 검색하면 형광펜과 밑줄을 전환하거나 지우개와 직전에 쓰던 펜을 오가는 단축키를 직접 지정할 수 있습니다. 도구마다 마지막 색을 기억합니다. 기존 펜 도구 열기·닫기 단축키는 유지되며, 새 단축키는 비워 두었습니다.

# Pencil Marks 2.0.3

The pen toolbar and the mark editor now show six solid circles. A ring around the selected color replaces the check mark. The 44 × 44 pixel touch targets, pen controls and note format are unchanged.

## 한국어

펜 도구와 표시 편집 창에서 여섯 가지 색을 동그라미로 표시합니다. 체크 표시를 없애고 선택한 색에만 테두리를 둘렀습니다. 버튼을 누르는 영역은 44 × 44픽셀로 유지했으며 펜 조작과 노트 저장 방식은 그대로입니다.

# Pencil Marks 2.0.2

The build now recreates both main.js and styles.css from source even when the two installation files are missing. The plugin code and stylesheet are byte-for-byte identical to 2.0.1.

## 한국어

두 설치 파일이 없는 환경에서도 소스만으로 main.js와 styles.css를 다시 만들 수 있습니다. 펜 조작과 노트 저장 방식은 2.0.1과 같습니다.

# Pencil Marks 2.0.1

- Keep the pen button and toolbar hidden when closed, including on narrow screens. Draw previous underlines inside each line of text.
- Add a reproducible build and GitHub provenance for all three installation files.
- The note format, pen input and plugin data are unchanged from 2.0.0. Obsidian 1.14.4 or later is required.

## 한국어

좁은 화면에서도 펜 버튼과 도구 모음이 서로 겹치지 않도록 표시 규칙을 수정했습니다. 예전 밑줄은 각 줄의 안쪽에 그립니다. 설치 파일 세 개의 출처를 GitHub에서 확인할 수 있습니다. 2.0.0과 펜 조작법, 노트 문법, 저장 형식이 같습니다.

# Pencil Marks 2.0.0

New highlights and underlines now change the original Markdown file. This release requires Obsidian 1.14.4 or later.

- Choose from six native highlight colors. Colored underlines use inline HTML. Both remain visible when you open the note in Obsidian without Pencil Marks.
- Before updating from 1.x, back up your notes and `.obsidian/plugins/pencil-marks/data.json`. Version 1.x cannot read the new plugin data format.
- Previous marks stay separate until you choose “Write previous marks to this note” in the list or command palette. Conversion backs up that note first. Comments stay in plugin data and can be exported to Markdown.
- If a selection cannot be matched safely to the source, try a smaller range of plain text.

## 한국어

새 형광펜과 밑줄은 원본 Markdown에 저장합니다. Obsidian 1.14.4 이상에서는 플러그인을 끈 상태에서도 표시가 보입니다.

1.x에서 업데이트하기 전에 노트와 `.obsidian/plugins/pencil-marks/data.json`을 백업하세요. 이전 표시는 해당 노트의 표시 목록에서 ‘이 노트에 예전 표시 저장’ → ‘백업 후 변환’으로 옮길 수 있습니다. 메모는 플러그인에 남으며 목록에서 Markdown으로 내보낼 수 있습니다.

# Pencil Marks 1.1.1

Enlarged the pen and tool icons from 21 to 32 pixels, the color swatches from 25 to 32 pixels and the check marks from 15 to 22 pixels. Button positions, touch targets, input handling and saved annotations are unchanged.

# Pencil Marks 1.1.0

Highlight and underline text in Markdown Reading view with Apple Pencil or a mouse. Tap a word or drag across lines, add comments, and export passages as a separate note. The source note stays unchanged.

- Added English controls, commands and exports alongside Korean. The interface follows Obsidian’s language setting.
- Made the four pen preferences searchable on Obsidian 1.13 and later. Earlier supported versions use the classic settings tab.
- Preserved the annotation format used in the local 1.0.0 preview. Back up data.json before a manual upgrade and replace only the three release files.
- Requires Obsidian 1.11.7 or later. Free, offline and MIT-licensed.

Tested with simulated pen input in macOS Obsidian and WKWebView. Physical iPad and Apple Pencil validation is pending.
