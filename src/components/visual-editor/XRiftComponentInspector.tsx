import { LockKeyhole, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import {
  getXriftComponentDefinition,
  isBuiltinPrefabPropertyEditable,
  isIdentityPlacement,
  readXriftPlacementProperties,
  type JsonObject,
  type JsonValue,
  type XRiftComponent,
  type XriftComponentFieldDefinition,
} from "../../lib/visual-editor";
import { EDITOR_ICONS } from "./editor-icons";
import { ScrubNumberInput } from "./ScrubNumberInput";
import { retryStudioItemLoading } from "../../lib/visual-editor/xrift-item-loader";
import { tauri } from "../../lib/tauri";

type Props = {
  component: XRiftComponent;
  readOnly: boolean;
  /**
   * The Entity has no children and nothing of its own to show. A Seat or an
   * Interactable there has nothing a player can point at, and the publish
   * leaves it out, so the card says so before the author gets that far.
   */
  nothingToHold?: boolean;
  onPropertyChange: (name: string, value: JsonValue | undefined) => void;
  onEnabledChange: (enabled: boolean) => void;
  onRemove: () => void;
};

type TagValue = { id: string; label: string; color: string };

const INPUT_CLASS =
  "h-8 w-full rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-800 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400";

export function XRiftComponentInspector({
  component,
  readOnly,
  nothingToHold = false,
  onPropertyChange,
  onEnabledChange,
  onRemove,
}: Props) {
  const definition = getXriftComponentDefinition(component.schemaId);
  const [previewApiKey, setPreviewApiKey] = useState("");
  if (!definition) {
    return (
      <section className="rounded-md border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
        <div className="font-semibold">不明なXRiftのComponent</div>
        <div className="mt-1 font-mono text-xs">{component.schemaId}</div>
      </section>
    );
  }

  const recipeLocked = component.authoring?.readOnly === true;
  const editablePropertyNames = new Set(
    definition.fields
      .filter((field) =>
        isBuiltinPrefabPropertyEditable(component, field.name),
      )
      .map((field) => field.name),
  );
  const editableFieldLabels = definition.fields
    .filter((field) => editablePropertyNames.has(field.name))
    .map((field) => field.label);
  const ComponentIcon = EDITOR_ICONS[definition.icon];

  /*
   * The Component's own position/rotation/scale are a second origin inside the
   * Entity: the transform gizmo stays on the Entity origin while the Component
   * draws itself elsewhere, so a rotation drag swings the content around a
   * pivot the author cannot see. The Entity Transform is the one origin, so
   * these props are hidden while they are at identity - which is what a fresh
   * Component, a built-in Prefab and an opened project all have, since loading
   * folds an imported offset into the Transform. A document that still carries
   * one is an Entity holding other content the fold would have moved, and
   * there the values stay editable behind an explanation.
   */
  const placement = readXriftPlacementProperties(
    component.schemaId,
    component.properties,
  );
  const placementDiverged = placement !== null && !isIdentityPlacement(placement);
  const placementPropertyNames = new Set(
    placement && !placementDiverged ? placement.propertyNames : [],
  );
  const placementLabels = definition.fields
    .filter((field) => placementPropertyNames.has(field.name))
    .map((field) => field.label);

  return (
    <section className="overflow-hidden rounded-md border border-slate-300 bg-white shadow-sm">
      <header className="flex items-start justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={component.enabled}
              disabled={readOnly || recipeLocked}
              onChange={(event) => onEnabledChange(event.currentTarget.checked)}
              aria-label={`${definition.label}を有効化`}
              className="h-4 w-4 accent-violet-600"
            />
            <ComponentIcon size={14} className="text-slate-500" aria-hidden="true" />
            <h3 className="truncate text-[13px] font-semibold text-slate-900">
              {definition.label}
            </h3>
            {recipeLocked ? (
              <span
                className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px] font-semibold text-slate-600"
                title="組み込みプレハブの設定を保護しています"
              >
                <LockKeyhole size={10} aria-hidden="true" />
                Built-in
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-xs leading-4 text-slate-500">
            {definition.description}
          </p>
        </div>
        <button
          type="button"
          disabled={readOnly || recipeLocked}
          onClick={onRemove}
          aria-label={`${definition.label}を削除`}
          title={`${definition.label}を削除`}
          className="rounded p-1.5 text-slate-400 hover:bg-rose-100 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Trash2 size={14} aria-hidden="true" />
        </button>
      </header>

      <div className="space-y-3 p-3">
        {nothingToHold && component.enabled && definition.attachBehavior.childrenRequired ? (
          <div className="rounded border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs leading-4 text-amber-800">
            <p className="font-medium">{definition.label}の対象になる見た目がありません</p>
            <p className="mt-0.5">このままでは公開ワールドで使えません。このEntityにMesh Rendererを追加するか、見た目のあるEntityを子にしてください。</p>
          </div>
        ) : null}
        {component.schemaId === "xrift.item" ? (
          <div className="space-y-2 rounded border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-600">
            <p>公開時のItem一覧は自動生成します。読み込みに失敗したら、ログインとアイテムの利用権を確認して再試行してください。</p>
            {!tauri.isAvailable() ? <label className="block space-y-1">
              <span>プレビュー用APIキー</span>
              <input type="password" disabled={readOnly} value={previewApiKey} onChange={(event) => setPreviewApiKey(event.currentTarget.value)} autoComplete="off" className={INPUT_CLASS} aria-label="Itemプレビュー用APIキー" />
              <span className="block text-[11px]">このセッションで使います。作品には保存しません。</span>
            </label> : null}
            <button type="button" disabled={readOnly || !component.enabled} onClick={() => retryStudioItemLoading(tauri.isAvailable() ? undefined : previewApiKey)} className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs hover:bg-slate-100 disabled:opacity-50">Itemを再読み込み</button>
          </div>
        ) : null}
        {recipeLocked ? (
          <div className="rounded border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs leading-4 text-slate-600">
            {editableFieldLabels.length > 0
              ? `XRiftプレハブの構成は保護されています。${editableFieldLabels.join("、")}はこのテンプレートの設定として変更できます。位置・回転・大きさはEntityの位置・回転・大きさで調整します。`
              : "XRiftプレハブのComponent設定は読み取り専用です。位置・回転・大きさはEntityの位置・回転・大きさで調整できます。"}
          </div>
        ) : null}
        {placementLabels.length > 0 ? (
          <div className="rounded border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs leading-4 text-slate-600">
            {placementLabels.join("・")}はEntityの位置・回転・大きさで調整します。ギズモはEntityの原点に出ます。
          </div>
        ) : null}
        {placementDiverged ? (
          <div className="rounded border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs leading-4 text-amber-800">
            このComponentは、以下の値に応じてEntityの原点からずれた位置に表示されます。ギズモと回転の中心はEntityの原点です。
            このEntityには他の要素も含まれるため、自動では移動できません。値を0にし、Entityの位置、回転、大きさで配置し直すと、選択時の原点と一致します。
          </div>
        ) : null}
        {definition.fields
          .filter((field) => !placementPropertyNames.has(field.name))
          .map((field) => (
            <FieldEditor
              key={field.name}
              field={field}
              value={component.properties[field.name]}
              readOnly={
                readOnly ||
                !component.enabled ||
                (recipeLocked && !editablePropertyNames.has(field.name))
              }
              templateEditable={
                recipeLocked && editablePropertyNames.has(field.name)
              }
              onChange={(value) => onPropertyChange(field.name, value)}
            />
          ))}
        {definition.runtimeBindings.length > 0 ? (
          <div className="rounded border border-sky-200 bg-sky-50 px-2.5 py-2 text-xs leading-4 text-sky-800">
            {definition.runtimeBindings.map((binding) => binding.name).join(" / ")} は実行時の動作です。
            ビジュアルエディターでは安全な設定値だけを保存します。
          </div>
        ) : null}
      </div>
    </section>
  );
}

function FieldEditor({
  field,
  value,
  readOnly,
  templateEditable,
  onChange,
}: {
  field: XriftComponentFieldDefinition;
  value: JsonValue | undefined;
  readOnly: boolean;
  templateEditable: boolean;
  onChange: (value: JsonValue | undefined) => void;
}) {
  const requiredValueMissing =
    field.required &&
    (value === undefined ||
      value === null ||
      (typeof value === "string" && value.trim().length === 0));
  const label = (
    <div className="mb-1 flex items-center justify-between gap-2">
      <span className="text-xs font-semibold text-slate-600">
        {field.label}
        {field.required ? <span className="ml-1 text-rose-600">*</span> : null}
      </span>
      {templateEditable ? (
        <span className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700">
          設定可能
        </span>
      ) : null}
      {!field.required && value !== undefined ? (
        <button
          type="button"
          disabled={readOnly}
          onClick={() => onChange(undefined)}
          className="text-xs text-slate-400 hover:text-rose-600 disabled:opacity-40"
        >
          リセット
        </button>
      ) : null}
    </div>
  );

  return (
    <div>
      {label}
      {renderFieldControl(field, value, readOnly, onChange)}
      {requiredValueMissing ? (
        <p className="mt-1 text-xs font-medium leading-4 text-rose-700">
          この値を設定するとXRift向けの変換を実行できます。
        </p>
      ) : null}
      <p className="mt-1 text-xs leading-4 text-slate-400">
        {field.description}
      </p>
    </div>
  );
}

function renderFieldControl(
  field: XriftComponentFieldDefinition,
  value: JsonValue | undefined,
  readOnly: boolean,
  onChange: (value: JsonValue | undefined) => void,
) {
  if (field.kind === "boolean") {
    const checked = typeof value === "boolean" ? value : Boolean(field.defaultValue);
    return (
      <label className="flex h-8 items-center justify-between rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-700">
        {checked ? "On" : "Off"}
        <input
          type="checkbox"
          checked={checked}
          disabled={readOnly}
          onChange={(event) => onChange(event.currentTarget.checked)}
          className="h-4 w-4 accent-violet-600"
        />
      </label>
    );
  }

  if (field.kind === "enum") {
    return (
      <select
        value={typeof value === "string" ? value : ""}
        disabled={readOnly}
        onChange={(event) =>
          onChange(event.currentTarget.value || field.defaultValue)
        }
        className={INPUT_CLASS}
      >
        {!field.required ? <option value="">Default</option> : null}
        {field.enumValues?.map((entry) => (
          <option key={entry} value={entry}>
            {entry}
          </option>
        ))}
      </select>
    );
  }

  if (field.kind === "number") {
    return (
      <ScrubNumberInput
        value={typeof value === "number" ? value : Number.NaN}
        min={field.range?.min}
        max={field.range?.max}
        step={field.range?.step}
        disabled={readOnly}
        ariaLabel={field.label}
        scrubLabel={field.label}
        onChange={onChange}
        onClear={() => onChange(undefined)}
      />
    );
  }

  if (field.kind === "color-number") {
    const color = numberToColor(typeof value === "number" ? value : 0xffffff);
    return (
      <div className="grid grid-cols-[40px_minmax(0,1fr)] gap-2">
        <input
          type="color"
          value={color}
          disabled={readOnly}
          onChange={(event) => onChange(colorToNumber(event.currentTarget.value))}
          className="h-8 w-10 cursor-pointer rounded border border-slate-300 bg-white p-1 disabled:cursor-not-allowed"
        />
        <input
          type="text"
          value={`0x${color.slice(1).toUpperCase()}`}
          disabled={readOnly}
          onChange={(event) => {
            const parsed = parseColorNumber(event.currentTarget.value);
            if (parsed !== null) onChange(parsed);
          }}
          className={`${INPUT_CLASS} font-mono`}
        />
      </div>
    );
  }

  if (field.kind === "vec2" || field.kind === "vec3") {
    const size = field.kind === "vec2" ? 2 : 3;
    return (
      <VectorInput
        size={size}
        value={asNumberVector(value, size)}
        disabled={readOnly}
        onChange={onChange}
      />
    );
  }

  if (field.kind === "number-or-vec3") {
    const isVector = Array.isArray(value);
    return (
      <div className="space-y-2">
        <div className="flex rounded-md border border-slate-300 bg-slate-100 p-0.5">
          <ModeButton
            label="同じ倍率"
            active={!isVector}
            disabled={readOnly}
            onClick={() => onChange(isVector ? Number(value[0] ?? 1) : value ?? 1)}
          />
          <ModeButton
            label="XYZ"
            active={isVector}
            disabled={readOnly}
            onClick={() => {
              const scalar = typeof value === "number" ? value : 1;
              onChange([scalar, scalar, scalar]);
            }}
          />
        </div>
        {isVector ? (
          <VectorInput
            size={3}
            value={asNumberVector(value, 3)}
            disabled={readOnly}
            onChange={onChange}
          />
        ) : (
          <ScrubNumberInput
            value={typeof value === "number" ? value : 1}
            disabled={readOnly}
            ariaLabel={field.label}
            scrubLabel={field.label}
            onChange={onChange}
          />
        )}
      </div>
    );
  }

  if (field.kind === "grabbable-transform") {
    const transform = asTransform(value);
    return (
      <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-2">
        <NestedVector label="位置" value={transform.position} disabled={readOnly} onChange={(position) => onChange({ ...transform, position })} />
        <NestedVector label="回転" value={transform.rotation} disabled={readOnly} onChange={(rotation) => onChange({ ...transform, rotation })} />
        <label className="grid grid-cols-[58px_minmax(0,1fr)] items-center gap-2 text-xs text-slate-500">
          大きさ
          <ScrubNumberInput
            value={transform.scale}
            disabled={readOnly}
            ariaLabel="大きさ"
            scrubLabel="大きさ"
            onChange={(scale) => onChange({ ...transform, scale })}
          />
        </label>
      </div>
    );
  }

  if (field.kind === "json-object") {
    return (
      <JsonObjectEditor
        value={value}
        disabled={readOnly}
        onChange={onChange}
      />
    );
  }

  if (field.kind === "tags") {
    return (
      <TagsEditor
        value={asTags(value)}
        disabled={readOnly}
        onChange={(tags) => onChange(tags)}
      />
    );
  }

  return (
    <input
      type={field.name.toLowerCase().includes("url") || field.name === "src" ? "url" : "text"}
      aria-label={field.label}
      value={typeof value === "string" ? value : ""}
      disabled={readOnly}
      onChange={(event) => onChange(event.currentTarget.value)}
      className={INPUT_CLASS}
    />
  );
}

function JsonObjectEditor({
  value,
  disabled,
  onChange,
}: {
  value: JsonValue | undefined;
  disabled: boolean;
  onChange: (value: JsonValue | undefined) => void;
}) {
  const serialized =
    value && typeof value === "object" && !Array.isArray(value)
      ? JSON.stringify(value, null, 2)
      : "{}";
  const [draft, setDraft] = useState(serialized);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(serialized);
    setError(null);
  }, [serialized]);

  const commit = () => {
    try {
      const parsed: unknown = JSON.parse(draft);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        setError("JSONオブジェクトを入力してください。");
        return;
      }
      setError(null);
      onChange(parsed as JsonValue);
    } catch {
      setError("JSONの形式を確認してください。");
    }
  };

  return (
    <div>
      <textarea
        value={draft}
        disabled={disabled}
        rows={5}
        spellCheck={false}
        onChange={(event) => setDraft(event.currentTarget.value)}
        onBlur={commit}
        className={`${INPUT_CLASS} h-auto min-h-24 resize-y py-2 font-mono leading-4`}
      />
      {error ? (
        <p className="mt-1 text-xs font-medium text-rose-700">{error}</p>
      ) : null}
    </div>
  );
}

function VectorInput({
  size,
  value,
  disabled,
  onChange,
}: {
  size: 2 | 3;
  value: number[];
  disabled: boolean;
  onChange: (value: number[]) => void;
}) {
  return (
    <div className={`grid ${size === 2 ? "grid-cols-2" : "grid-cols-3"} gap-1.5`}>
      {value.map((entry, index) => (
        <ScrubNumberInput
          key={index}
          value={entry}
          disabled={disabled}
          prefix={"XYZ"[index]}
          ariaLabel={`${"XYZ"[index]}軸`}
          scrubLabel={`${"XYZ"[index]}軸`}
          onChange={(next) => {
            const nextValue = [...value];
            nextValue[index] = next;
            onChange(nextValue);
          }}
        />
      ))}
    </div>
  );
}

function NestedVector({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: { x: number; y: number; z: number };
  disabled: boolean;
  onChange: (value: JsonValue) => void;
}) {
  return (
    <div className="grid grid-cols-[58px_minmax(0,1fr)] items-center gap-2">
      <span className="text-xs text-slate-500">{label}</span>
      <VectorInput size={3} value={[value.x, value.y, value.z]} disabled={disabled} onChange={([x, y, z]) => onChange({ x, y, z })} />
    </div>
  );
}

function TagsEditor({
  value,
  disabled,
  onChange,
}: {
  value: TagValue[];
  disabled: boolean;
  onChange: (value: TagValue[]) => void;
}) {
  return (
    <div className="space-y-1.5">
      {value.map((tag, index) => (
        <div key={`${tag.id}-${index}`} className="grid grid-cols-[34px_minmax(0,1fr)_minmax(0,1fr)_26px] gap-1">
          <input
            type="color"
            value={/^#[0-9a-f]{6}$/i.test(tag.color) ? tag.color : "#64748b"}
            disabled={disabled}
            onChange={(event) => updateTag(value, index, { color: event.currentTarget.value }, onChange)}
            className="h-8 w-[34px] rounded border border-slate-300 bg-white p-1"
            aria-label={`${tag.label || tag.id}の色`}
          />
          <input
            value={tag.id}
            disabled={disabled}
            placeholder="ID"
            onChange={(event) => updateTag(value, index, { id: event.currentTarget.value }, onChange)}
            className={INPUT_CLASS}
          />
          <input
            value={tag.label}
            disabled={disabled}
            placeholder="表示名"
            onChange={(event) => updateTag(value, index, { label: event.currentTarget.value }, onChange)}
            className={INPUT_CLASS}
          />
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange(value.filter((_, candidate) => candidate !== index))}
            className="rounded text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
            aria-label={`${tag.label || tag.id}を削除`}
          >
            ×
          </button>
        </div>
      ))}
      <button
        type="button"
        disabled={disabled}
        onClick={() =>
          onChange([
            ...value,
            { id: `tag-${value.length + 1}`, label: "新しいタグ", color: "#64748b" },
          ])
        }
        className="w-full rounded-md border border-dashed border-slate-300 bg-slate-50 py-1.5 text-xs font-semibold text-slate-600 hover:border-violet-400 hover:text-violet-700 disabled:opacity-40"
      >
        タグを追加
      </button>
    </div>
  );
}

function ModeButton({
  label,
  active,
  disabled,
  onClick,
}: {
  label: string;
  active: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={`flex-1 rounded px-2 py-1 text-xs font-semibold ${active ? "bg-white text-violet-700 shadow-sm" : "text-slate-500"}`}
    >
      {label}
    </button>
  );
}

function asNumberVector(value: JsonValue | undefined, size: 2 | 3): number[] {
  if (Array.isArray(value) && value.length === size) {
    return value.map((entry) => (typeof entry === "number" && Number.isFinite(entry) ? entry : 0));
  }
  return Array.from({ length: size }, () => 0);
}

function asTransformVector(value: JsonValue | undefined) {
  const axes = isJsonObject(value) ? [value.x, value.y, value.z] : value;
  const [x, y, z] = asNumberVector(axes, 3);
  return { x, y, z };
}

function asTransform(value: JsonValue | undefined) {
  const record = isJsonObject(value) ? value : {};
  return {
    position: asTransformVector(record.position),
    rotation: asTransformVector(record.rotation),
    scale: typeof record.scale === "number" && Number.isFinite(record.scale) ? record.scale : 1,
  };
}

function asTags(value: JsonValue | undefined): TagValue[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!isJsonObject(entry)) return [];
    if (
      typeof entry.id !== "string" ||
      typeof entry.label !== "string" ||
      typeof entry.color !== "string"
    ) {
      return [];
    }
    return [{ id: entry.id, label: entry.label, color: entry.color }];
  });
}

function updateTag(
  tags: TagValue[],
  index: number,
  patch: Partial<TagValue>,
  onChange: (value: TagValue[]) => void,
) {
  onChange(tags.map((tag, candidate) => (candidate === index ? { ...tag, ...patch } : tag)));
}

function isJsonObject(value: JsonValue | undefined): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function numberToColor(value: number): string {
  const normalized = Math.max(0, Math.min(0xffffff, Math.round(value)));
  return `#${normalized.toString(16).padStart(6, "0")}`;
}

function colorToNumber(value: string): number {
  return Number.parseInt(value.slice(1), 16);
}

function parseColorNumber(value: string): number | null {
  const normalized = value.trim().replace(/^#/, "").replace(/^0x/i, "");
  return /^[0-9a-f]{1,6}$/i.test(normalized)
    ? Number.parseInt(normalized, 16)
    : null;
}
