import { isRecord } from "../json-guards";

export type EditorCommandId =
  | "project.save"
  | "project.publish"
  | "edit.undo"
  | "edit.redo"
  | "edit.cut"
  | "edit.copy"
  | "edit.paste"
  | "edit.duplicate"
  | "edit.delete"
  | "selection.select-all"
  | "selection.rename"
  | "entity.create-empty"
  | "entity.create-primitive"
  | "entity.add-component"
  | "entity.reparent"
  | "prefab.create"
  | "asset.create-folder"
  | "asset.create-material"
  | "asset.create-particle"
  | "asset.create-interactivity"
  | "asset.create-script"
  | "asset.edit-script"
  | "asset.edit-shader"
  | "asset.edit-interactivity"
  | "asset.import"
  | "view.frame-selection"
  | "view.exit-focus"
  | "transform.translate"
  | "transform.rotate"
  | "transform.scale"
  | "transform.toggle-space"
  | "transform.toggle-snap"
  | "transform.nudge-x-negative"
  | "transform.nudge-x-positive"
  | "transform.nudge-y-negative"
  | "transform.nudge-y-positive"
  | "transform.nudge-z-negative"
  | "transform.nudge-z-positive"
  | "play.toggle"
  | "layout.reset";

export type ShortcutBinding = {
  key: string;
  /** Cmd on macOS and Ctrl on Windows/Linux. */
  primary?: boolean;
  shift?: boolean;
  alt?: boolean;
};

export type EditorCommandDefinition = {
  id: EditorCommandId;
  label: string;
  category: "project" | "edit" | "view" | "transform" | "play";
  bindings: ShortcutBinding[];
};

export type ShortcutOverrides = Partial<
  Record<EditorCommandId, ShortcutBinding[]>
>;

export type ShortcutConflict = {
  signature: string;
  commandIds: EditorCommandId[];
};

export const SHORTCUT_STORAGE_KEY =
  "xrift-studio.visual-editor.shortcuts.v1";

export const EDITOR_COMMANDS: readonly EditorCommandDefinition[] = [
  {
    id: "project.save",
    label: "自動保存を今すぐ実行",
    category: "project",
    bindings: [{ key: "s", primary: true }],
  },
  {
    id: "project.publish",
    label: "XRiftへアップロード",
    category: "project",
    bindings: [{ key: "u", primary: true, shift: true }],
  },
  {
    id: "edit.undo",
    label: "元に戻す",
    category: "edit",
    bindings: [{ key: "z", primary: true }],
  },
  {
    id: "edit.redo",
    label: "やり直す",
    category: "edit",
    bindings: [
      { key: "z", primary: true, shift: true },
      { key: "y", primary: true },
    ],
  },
  {
    id: "edit.cut",
    label: "切り取り",
    category: "edit",
    bindings: [{ key: "x", primary: true }],
  },
  {
    id: "edit.copy",
    label: "コピー",
    category: "edit",
    bindings: [{ key: "c", primary: true }],
  },
  {
    id: "edit.paste",
    label: "貼り付け",
    category: "edit",
    bindings: [{ key: "v", primary: true }],
  },
  {
    id: "edit.duplicate",
    label: "複製",
    category: "edit",
    bindings: [{ key: "d", primary: true }],
  },
  {
    id: "edit.delete",
    label: "削除",
    category: "edit",
    bindings: [{ key: "delete" }, { key: "backspace" }],
  },
  {
    id: "selection.select-all",
    label: "シーンのEntityをすべて選択",
    category: "edit",
    bindings: [{ key: "a", primary: true }],
  },
  {
    id: "selection.rename",
    label: "名前を変更",
    category: "edit",
    bindings: [{ key: "f2" }],
  },
  {
    id: "entity.create-empty",
    label: "空のEntityを作成",
    category: "edit",
    bindings: [],
  },
  {
    id: "entity.create-primitive",
    label: "基本形状を追加",
    category: "edit",
    bindings: [],
  },
  {
    id: "entity.add-component",
    label: "Componentを追加",
    category: "edit",
    bindings: [],
  },
  {
    id: "entity.reparent",
    label: "Hierarchyで移動・並び替え",
    category: "edit",
    bindings: [],
  },
  {
    id: "prefab.create",
    label: "プレハブを作成",
    category: "edit",
    bindings: [],
  },
  {
    id: "asset.create-folder",
    label: "Assetsにフォルダーを作成",
    category: "edit",
    bindings: [],
  },
  {
    id: "asset.create-material",
    label: "マテリアルを作成",
    category: "edit",
    bindings: [],
  },
  {
    id: "asset.create-particle",
    label: "パーティクルを作成",
    category: "edit",
    bindings: [],
  },
  {
    id: "asset.create-interactivity",
    label: "Node Graphを作成",
    category: "edit",
    bindings: [],
  },
  {
    id: "asset.edit-interactivity",
    label: "Node Graphを編集",
    category: "edit",
    bindings: [],
  },
  {
    id: "asset.create-script",
    label: "スクリプトを作成",
    category: "edit",
    bindings: [],
  },
  {
    id: "asset.edit-script",
    label: "スクリプトを編集",
    category: "edit",
    bindings: [],
  },
  {
    id: "asset.edit-shader",
    label: "GLSLシェーダーを編集",
    category: "edit",
    bindings: [],
  },
  {
    id: "asset.import",
    label: "素材を読み込み",
    category: "edit",
    bindings: [],
  },
  {
    id: "view.frame-selection",
    label: "選択対象のフォーカスを切り替え",
    category: "view",
    bindings: [{ key: "f" }],
  },
  {
    id: "view.exit-focus",
    label: "フォーカスを解除",
    category: "view",
    bindings: [{ key: "escape" }],
  },
  {
    id: "transform.translate",
    label: "移動ツール",
    category: "transform",
    bindings: [{ key: "w" }],
  },
  {
    id: "transform.rotate",
    label: "回転ツール",
    category: "transform",
    bindings: [{ key: "e" }],
  },
  {
    id: "transform.scale",
    label: "拡縮ツール",
    category: "transform",
    bindings: [{ key: "r" }],
  },
  {
    id: "transform.toggle-space",
    label: "ギズモ座標系を切り替え",
    category: "transform",
    bindings: [],
  },
  {
    id: "transform.toggle-snap",
    label: "スナップの入切",
    category: "transform",
    bindings: [{ key: "x" }],
  },
  {
    id: "transform.nudge-x-negative",
    label: "選択をX-へ1ステップ",
    category: "transform",
    bindings: [{ key: "arrowleft" }],
  },
  {
    id: "transform.nudge-x-positive",
    label: "選択をX+へ1ステップ",
    category: "transform",
    bindings: [{ key: "arrowright" }],
  },
  {
    id: "transform.nudge-z-negative",
    label: "選択をZ-へ1ステップ",
    category: "transform",
    bindings: [{ key: "arrowup" }],
  },
  {
    id: "transform.nudge-z-positive",
    label: "選択をZ+へ1ステップ",
    category: "transform",
    bindings: [{ key: "arrowdown" }],
  },
  {
    id: "transform.nudge-y-negative",
    label: "選択をY-へ1ステップ",
    category: "transform",
    bindings: [{ key: "pagedown" }],
  },
  {
    id: "transform.nudge-y-positive",
    label: "選択をY+へ1ステップ",
    category: "transform",
    bindings: [{ key: "pageup" }],
  },
  {
    id: "play.toggle",
    label: "Play / Stop",
    category: "play",
    // Ctrl/Cmd+Enter is the way out of a running World. The official player
    // claims every unmodified key while Play runs - that is what stops arrow
    // keys from nudging the selected Entity while the player walks - and it
    // lets modified keys through, so F6 alone cannot reach Stop from inside a
    // World.
    bindings: [{ key: "f6" }, { key: "enter", primary: true }],
  },
  {
    id: "layout.reset",
    label: "パネル配置を初期化",
    category: "view",
    bindings: [{ key: "0", primary: true, shift: true }],
  },
] as const;

export function resolveEditorCommands(
  overrides: ShortcutOverrides = {},
): EditorCommandDefinition[] {
  return EDITOR_COMMANDS.map((command) => ({
    ...command,
    bindings: sanitizeBindings(overrides[command.id] ?? command.bindings),
  }));
}

export function commandForKeyboardEvent(
  event: KeyboardEvent,
  commands: readonly EditorCommandDefinition[],
): EditorCommandDefinition | null {
  if (
    event.isComposing ||
    normalizeKey(event.key) === "process" ||
    isEditableShortcutTarget(event.target)
  ) {
    return null;
  }
  const platformIsMac = isMacPlatform();
  const matches = commands.filter((command) =>
    command.bindings.some((binding) =>
      matchesBinding(event, binding, platformIsMac),
    ),
  );
  return matches.length === 1 ? matches[0] : null;
}

/**
 * Commands whose key is also the browser's clipboard key. When the editor
 * has nothing to cut, copy or paste, the key stays with the browser so text
 * selected on the page can still be copied.
 */
const CLIPBOARD_COMMAND_IDS: ReadonlySet<EditorCommandId> = new Set([
  "edit.cut",
  "edit.copy",
  "edit.paste",
]);

/**
 * Keys with a Ctrl/Cmd browser action that never helps while editing, even
 * when the editor itself does not take the key (a text field has focus, or a
 * dialog is open). Ctrl/Cmd+D adds a bookmark in every browser.
 */
const BROWSER_ONLY_PRIMARY_KEYS: ReadonlySet<string> = new Set(["d"]);

/**
 * Whether the browser's own action for this key must be stopped.
 *
 * A command can decline to run (nothing is selected, an asset has focus, an
 * import is in progress). Before this, the key then fell through to the
 * browser, so Ctrl+D opened the bookmark dialog and Ctrl+A selected every
 * label on the page instead of doing nothing.
 */
export function shouldSuppressBrowserShortcut(
  event: KeyboardEvent,
  command: EditorCommandDefinition | null,
): boolean {
  if (event.isComposing || event.altKey) return false;
  if (!isPrimaryModifierPressed(event, isMacPlatform())) return false;
  if (command) return !CLIPBOARD_COMMAND_IDS.has(command.id);
  return BROWSER_ONLY_PRIMARY_KEYS.has(eventKey(event));
}

export function shortcutForCommand(
  commandId: EditorCommandId,
  commands: readonly EditorCommandDefinition[],
  platform?: "mac" | "windows-linux",
): string | undefined {
  const binding = commands.find((command) => command.id === commandId)?.bindings[0];
  const resolvedPlatform =
    platform ?? (isMacPlatform() ? "mac" : "windows-linux");
  return binding ? describeShortcut(binding, resolvedPlatform) : undefined;
}

export function findShortcutConflicts(
  commands: readonly EditorCommandDefinition[],
): ShortcutConflict[] {
  const owners = new Map<string, Set<EditorCommandId>>();
  for (const command of commands) {
    for (const binding of command.bindings) {
      const signature = shortcutSignature(binding);
      const commandIds = owners.get(signature) ?? new Set<EditorCommandId>();
      commandIds.add(command.id);
      owners.set(signature, commandIds);
    }
  }
  return [...owners.entries()]
    .filter(([, commandIds]) => commandIds.size > 1)
    .map(([signature, commandIds]) => ({
      signature,
      commandIds: [...commandIds],
    }));
}

export function shortcutSignature(binding: ShortcutBinding): string {
  return [
    binding.primary ? "primary" : "",
    binding.shift ? "shift" : "",
    binding.alt ? "alt" : "",
    normalizeKey(binding.key),
  ]
    .filter(Boolean)
    .join("+");
}

export function describeShortcut(
  binding: ShortcutBinding,
  platform: "mac" | "windows-linux" = "windows-linux",
): string {
  const labels: string[] = [];
  if (binding.primary) labels.push(platform === "mac" ? "Cmd" : "Ctrl");
  if (binding.shift) labels.push("Shift");
  if (binding.alt) labels.push(platform === "mac" ? "Option" : "Alt");
  labels.push(displayKey(binding.key));
  return labels.join("+");
}

export function loadShortcutOverrides(
  storage?: Pick<Storage, "getItem">,
): ShortcutOverrides {
  if (!storage) return {};
  try {
    const raw = storage.getItem(SHORTCUT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!isRecord(parsed)) return {};
    return Object.fromEntries(
      EDITOR_COMMANDS.flatMap((command) => {
        const candidate = parsed[command.id];
        if (!Array.isArray(candidate)) return [];
        return [[command.id, sanitizeBindings(candidate)]];
      }),
    ) as ShortcutOverrides;
  } catch {
    return {};
  }
}

export function saveShortcutOverrides(
  overrides: ShortcutOverrides,
  storage?: Pick<Storage, "setItem">,
): boolean {
  if (!storage) return false;
  const commands = resolveEditorCommands(overrides);
  if (findShortcutConflicts(commands).length > 0) return false;
  try {
    storage.setItem(SHORTCUT_STORAGE_KEY, JSON.stringify(overrides));
    return true;
  } catch {
    return false;
  }
}

export function isEditableShortcutTarget(target: EventTarget | null): boolean {
  if (
    typeof HTMLElement === "undefined" ||
    !(target instanceof HTMLElement)
  ) {
    return false;
  }
  return (
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    target.closest("[contenteditable='true']") !== null
  );
}

function isMacPlatform(): boolean {
  return (
    typeof navigator !== "undefined" &&
    /mac|iphone|ipad|ipod/i.test(navigator.platform)
  );
}

function isPrimaryModifierPressed(
  event: KeyboardEvent,
  platformIsMac: boolean,
): boolean {
  const primaryPressed = platformIsMac ? event.metaKey : event.ctrlKey;
  const secondaryPressed = platformIsMac ? event.ctrlKey : event.metaKey;
  return primaryPressed && !secondaryPressed;
}

/**
 * The letter or digit of the physical key, for shortcut matching.
 *
 * `event.key` follows the keyboard layout and input mode, so the same key
 * does not always report the Latin character a binding names: Shift+0 is ")"
 * on a US layout and "" on a Japanese one, and kana input or a non-Latin
 * layout reports its own character. When `event.key` is not a plain letter
 * or digit, `event.code` (the physical key) decides instead.
 */
function eventKey(event: KeyboardEvent): string {
  const key = normalizeKey(event.key);
  if (key.length === 1 && /[a-z0-9]/.test(key)) return key;
  const code = typeof event.code === "string" ? event.code : "";
  const letter = /^Key([A-Z])$/.exec(code);
  if (letter) return letter[1].toLowerCase();
  const digit = /^Digit([0-9])$/.exec(code);
  if (digit) return digit[1];
  return key;
}

function matchesBinding(
  event: KeyboardEvent,
  binding: ShortcutBinding,
  platformIsMac: boolean,
): boolean {
  const primaryPressed = platformIsMac ? event.metaKey : event.ctrlKey;
  const secondaryPressed = platformIsMac ? event.ctrlKey : event.metaKey;
  return (
    eventKey(event) === normalizeKey(binding.key) &&
    primaryPressed === Boolean(binding.primary) &&
    secondaryPressed === false &&
    event.shiftKey === Boolean(binding.shift) &&
    event.altKey === Boolean(binding.alt)
  );
}

function sanitizeBindings(value: unknown): ShortcutBinding[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((candidate) => {
    if (!isRecord(candidate) || typeof candidate.key !== "string") return [];
    const key = normalizeKey(candidate.key);
    if (!key) return [];
    return [
      {
        key,
        primary: candidate.primary === true || undefined,
        shift: candidate.shift === true || undefined,
        alt: candidate.alt === true || undefined,
      },
    ];
  });
}

function normalizeKey(key: string | undefined): string {
  return typeof key === "string" ? key.trim().toLowerCase() : "";
}

const KEY_DISPLAY_NAMES: Readonly<Record<string, string>> = {
  delete: "Delete",
  backspace: "Backspace",
  escape: "Esc",
  arrowup: "↑",
  arrowdown: "↓",
  arrowleft: "←",
  arrowright: "→",
  pageup: "PageUp",
  pagedown: "PageDown",
  home: "Home",
  end: "End",
};

function displayKey(key: string): string {
  const normalized = normalizeKey(key);
  const named = KEY_DISPLAY_NAMES[normalized];
  if (named) return named;
  if (/^f\d+$/.test(normalized)) return normalized.toUpperCase();
  return normalized.length === 1 ? normalized.toUpperCase() : normalized;
}
