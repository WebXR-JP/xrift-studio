import {
  commandForKeyboardEvent,
  resolveEditorCommands,
  shortcutForCommand,
  shouldSuppressBrowserShortcut,
} from "./shortcuts";

type KeyInit = {
  key?: string;
  code?: string;
  primary?: boolean;
  shift?: boolean;
  alt?: boolean;
  isComposing?: boolean;
};

const platformIsMac =
  typeof navigator !== "undefined" &&
  /mac|iphone|ipad|ipod/i.test(navigator.platform);

function keyEvent(init: KeyInit): KeyboardEvent {
  return {
    key: init.key,
    code: init.code ?? "",
    ctrlKey: !platformIsMac && init.primary === true,
    metaKey: platformIsMac && init.primary === true,
    shiftKey: init.shift === true,
    altKey: init.alt === true,
    isComposing: init.isComposing === true,
    repeat: false,
    target: null,
  } as unknown as KeyboardEvent;
}

/**
 * Editor shortcuts that share a key with the browser.
 *
 * Ctrl+D used to reach the browser's bookmark dialog whenever duplicating
 * declined to run, and Ctrl+X had no command at all.
 */
export function runEditorShortcutFixtureAssertions(): void {
  const commands = resolveEditorCommands();
  const commandId = (init: KeyInit) =>
    commandForKeyboardEvent(keyEvent(init), commands)?.id ?? null;

  assertEqual(commandId({ key: "x", code: "KeyX", primary: true }), "edit.cut", "Ctrl/Cmd+X cuts");
  assertEqual(commandId({ key: "x", code: "KeyX" }), "transform.toggle-snap", "X alone still toggles snapping");
  assertEqual(commandId({ key: "d", code: "KeyD", primary: true }), "edit.duplicate", "Ctrl/Cmd+D duplicates");
  assertEqual(commandId({ key: "D", code: "KeyD", primary: true }), "edit.duplicate", "Caps Lock does not change the command");
  assertEqual(
    shortcutForCommand("edit.cut", commands, "windows-linux"),
    "Ctrl+X",
    "the cut shortcut is shown as Ctrl+X on Windows",
  );
  assertEqual(
    shortcutForCommand("edit.cut", commands, "mac"),
    "Cmd+X",
    "the cut shortcut is shown as Cmd+X on macOS",
  );

  // `event.key` follows the layout and input mode; the physical key decides
  // when it is not a plain letter or digit.
  assertEqual(commandId({ key: "в", code: "KeyD", primary: true }), "edit.duplicate", "a non-Latin layout still duplicates with Ctrl/Cmd+D");
  assertEqual(commandId({ key: ")", code: "Digit0", primary: true, shift: true }), "layout.reset", "Ctrl/Cmd+Shift+0 resets the layout on a US keyboard");
  assertEqual(commandId({ key: "", code: "Digit0", primary: true, shift: true }), "layout.reset", "Ctrl/Cmd+Shift+0 resets the layout on a Japanese keyboard");
  assertEqual(commandId({ key: "Process", code: "KeyD", primary: true }), null, "a key the IME is handling is not a shortcut");
  assertEqual(commandId({ key: "d", code: "KeyD", primary: true, isComposing: true }), null, "composing text is not a shortcut");
  assertEqual(commandId({ key: undefined, code: undefined }), null, "a synthetic event without key or code is ignored");
  assertEqual(commandId({ key: "Delete", code: "Delete" }), "edit.delete", "named keys still match by name");

  const suppress = (init: KeyInit, matched = true) => {
    const event = keyEvent(init);
    return shouldSuppressBrowserShortcut(
      event,
      matched ? commandForKeyboardEvent(event, commands) : null,
    );
  };
  // A command that declines to run keeps its key from the browser.
  assert(suppress({ key: "d", code: "KeyD", primary: true }), "Ctrl/Cmd+D never opens the bookmark dialog");
  assert(suppress({ key: "a", code: "KeyA", primary: true }), "Ctrl/Cmd+A never selects the page's text");
  assert(suppress({ key: "s", code: "KeyS", primary: true }), "Ctrl/Cmd+S never opens the browser's save dialog");
  // Even when the editor does not take the key (a text field, a dialog).
  assert(suppress({ key: "d", code: "KeyD", primary: true }, false), "Ctrl/Cmd+D is kept from the browser in text fields and dialogs");
  assert(!suppress({ key: "a", code: "KeyA", primary: true }, false), "Ctrl/Cmd+A still selects the text in a text field");
  // Clipboard keys stay with the browser when there is nothing to cut, copy
  // or paste, so text selected on the page can still be copied.
  assert(!suppress({ key: "x", code: "KeyX", primary: true }), "Ctrl/Cmd+X falls back to the browser's cut");
  assert(!suppress({ key: "c", code: "KeyC", primary: true }), "Ctrl/Cmd+C falls back to the browser's copy");
  assert(!suppress({ key: "v", code: "KeyV", primary: true }), "Ctrl/Cmd+V falls back to the browser's paste");
  // Unmodified keys and AltGr (Ctrl+Alt on Windows) are not the browser's.
  assert(!suppress({ key: "w", code: "KeyW" }), "W alone is not a browser shortcut");
  assert(!suppress({ key: "d", code: "KeyD", primary: true, alt: true }, false), "AltGr characters are typed normally");
  assert(!suppress({ key: undefined, code: undefined, primary: true }, false), "a synthetic event without key or code is not suppressed");
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`Editor shortcuts: ${message}`);
}

function assertEqual(actual: unknown, expected: unknown, message: string): void {
  assert(
    JSON.stringify(actual) === JSON.stringify(expected),
    `${message}\nExpected ${JSON.stringify(expected)}\nReceived ${JSON.stringify(actual)}`,
  );
}
