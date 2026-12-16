import { useMemo } from "react";
import type { AssetManifest } from "../../lib/visual-editor/asset-manifest";
import {
  collectXriftInteractionPrograms,
  describeInteractionTriggerAction,
  findGrabSourceEntityId,
  getInteractivityOperationTemplate,
  hasEnabledInteractable,
  isXriftGrabEventKind,
  XRIFT_INTERACTION_EVENT_KINDS,
  XRIFT_INTERACTION_EVENT_LABELS,
  XRIFT_INTERACTION_EVENT_OPERATIONS,
  type InteractionTriggerTargetEntity,
  type XriftInteractionEventKind,
} from "../../lib/visual-editor";
import type {
  InteractionTriggerComponent,
  SceneDocument,
  SceneEntity,
} from "../../lib/visual-editor/scene-document";
import { EDITOR_ICONS } from "./editor-icons";

/**
 * Inspector fields for an Interaction Trigger Component.
 *
 * The graph lives in an Asset and the player's action comes from an official
 * Component — `Interactable` for a press, `Grabbable` for picking the Entity
 * up — so the things an author gets wrong here are invisible from the node
 * editor: a trigger on an Entity nobody can press or hold, and a graph whose
 * actions are still unfinished. Both are answered on this card, next to the
 * button that opens the graph.
 *
 * Which Component is asked for follows the graph. A graph that waits for a grab
 * is not told to add an `Interactable`: a held object cannot be pressed, so
 * that advice would send the author to the one thing that cannot work.
 */

export type InteractionTriggerPatch = {
  interactivityAssetId?: string;
};

function eventNodeLabel(kind: XriftInteractionEventKind): string {
  const op = XRIFT_INTERACTION_EVENT_OPERATIONS[kind];
  return getInteractivityOperationTemplate(op)?.label ?? op;
}

export function InteractionTriggerInspector({
  component,
  entity,
  scene,
  assets,
  targets,
  readOnly,
  onPatch,
  onOpenGraph,
  onAddInteractable,
  onAddGrabbable,
}: {
  component: InteractionTriggerComponent;
  entity: SceneEntity;
  /** Read for the Entity's parents: a `Grabbable` above it holds it too. */
  scene: Pick<SceneDocument, "entities">;
  assets: AssetManifest;
  targets: readonly InteractionTriggerTargetEntity[];
  readOnly: boolean;
  onPatch: (patch: InteractionTriggerPatch) => void;
  onOpenGraph: (interactivityAssetId: string) => void;
  onAddInteractable: () => void;
  onAddGrabbable: () => void;
}) {
  const graphs = useMemo(
    () =>
      Object.values(assets.assets)
        .filter((asset) => asset.kind === "interactivity")
        .sort((left, right) => left.name.localeCompare(right.name)),
    [assets],
  );
  const asset = assets.assets[component.interactivityAssetId];
  const graph = asset?.kind === "interactivity" ? asset : undefined;
  const programs = useMemo(
    () => (graph ? collectXriftInteractionPrograms(graph.extension) : []),
    [graph],
  );
  const grabSourceEntityId = useMemo(
    () => findGrabSourceEntityId(scene, entity.id),
    [entity.id, scene],
  );
  const grabSourceEntity = grabSourceEntityId
    ? scene.entities[grabSourceEntityId]
    : undefined;
  const hasInteractable = hasEnabledInteractable(entity);
  const hasInteractEntry = programs.some(
    (program) => program.event === "interact",
  );
  const hasGrabEntry = programs.some((program) =>
    isXriftGrabEventKind(program.event),
  );
  // A graph with no player entry yet is asked for whichever Component the
  // Entity is missing: an Entity that can be picked up is an item, and an item
  // is held rather than pressed.
  const missingInteractable =
    !hasInteractable &&
    (hasInteractEntry || (!hasGrabEntry && !grabSourceEntityId));
  const missingGrabbable = hasGrabEntry && !grabSourceEntityId;
  const listedEvents = XRIFT_INTERACTION_EVENT_KINDS.filter((kind) =>
    programs.some((program) => program.event === kind),
  );
  const suggestedEvent: XriftInteractionEventKind =
    grabSourceEntityId && !hasInteractable ? "grab" : "interact";
  const disabled = readOnly || !component.enabled;
  const GraphIcon = EDITOR_ICONS.graph;

  return (
    <div className="space-y-2">
      <label className="block">
        <span className="mb-1 block text-[11px] font-medium text-slate-600">
          Node Graph
        </span>
        <div className="flex items-center gap-1.5">
          <select
            value={component.interactivityAssetId}
            disabled={disabled}
            onChange={(event) =>
              onPatch({ interactivityAssetId: event.target.value })
            }
            className="min-w-0 flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs disabled:opacity-45"
          >
            {graph ? null : <option value={component.interactivityAssetId}>未設定</option>}
            {graphs.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => onOpenGraph(component.interactivityAssetId)}
            disabled={!graph}
            title={graph
              ? "選択したNode Graphをノードエディターで開く"
              : "Node Graphを選択すると開けます"}
            className="flex shrink-0 items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <GraphIcon size={13} aria-hidden="true" />
            グラフを開く
          </button>
        </div>
      </label>

      {graph ? null : (
        <div className="rounded border border-amber-200 bg-amber-50 p-2">
          <p className="text-[11px] font-medium text-amber-800">
            {component.interactivityAssetId
              ? "Node Graphが見つかりません"
              : "Node Graphが選ばれていません"}
          </p>
          <p className="mt-0.5 text-[11px] leading-4 text-amber-700">
            このままでは公開ワールドで動きません。「Node Graph」で選び直すか、このInteraction Triggerを削除してください。
          </p>
        </div>
      )}

      {missingInteractable ? (
        <div className="rounded border border-amber-200 bg-amber-50 p-2">
          <p className="text-[11px] font-medium text-amber-800">
            Interactableがありません
          </p>
          <p className="mt-0.5 text-[11px] leading-4 text-amber-700">
            「Interactable」を追加すると、押して実行できます。
          </p>
          <button
            type="button"
            onClick={onAddInteractable}
            disabled={readOnly}
            className="mt-1.5 rounded border border-amber-300 bg-white px-2 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-40"
          >
            Interactableを追加
          </button>
        </div>
      ) : null}

      {missingGrabbable ? (
        <div className="rounded border border-amber-200 bg-amber-50 p-2">
          <p className="text-[11px] font-medium text-amber-800">
            Grabbableがありません
          </p>
          <p className="mt-0.5 text-[11px] leading-4 text-amber-700">
            「Grabbable」を追加すると、掴んだときに実行できます。親のEntityに付いていても動きます。
          </p>
          <button
            type="button"
            onClick={onAddGrabbable}
            disabled={readOnly}
            className="mt-1.5 rounded border border-amber-300 bg-white px-2 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-40"
          >
            Grabbableを追加
          </button>
        </div>
      ) : null}

      {hasGrabEntry && grabSourceEntity && grabSourceEntity.id !== entity.id ? (
        <p className="text-[11px] leading-4 text-slate-500">
          親の「{grabSourceEntity.name}」を掴んだときに実行します。
        </p>
      ) : null}

      {(listedEvents.length > 0 ? listedEvents : [suggestedEvent]).map((kind) => {
        const actions = programs
          .filter((program) => program.event === kind)
          .flatMap((program) => program.actions);
        return (
          <div key={kind} className="border-t border-slate-200 pt-2">
            <p className="text-[11px] font-medium text-slate-600">
              {XRIFT_INTERACTION_EVENT_LABELS[kind]}の動き
            </p>
            {!graph ? (
              <p className="mt-1 text-[11px] text-slate-500">
                実行するNode Graphを選んでください。
              </p>
            ) : listedEvents.length === 0 ? (
              <p className="mt-1 text-[11px] text-slate-500">
                グラフに「{eventNodeLabel(kind)}」を追加してください。
              </p>
            ) : actions.length === 0 ? (
              <p className="mt-1 text-[11px] text-slate-500">
                「{eventNodeLabel(kind)}」に処理をつないでください。
              </p>
            ) : (
              <ul className="mt-1 space-y-1">
                {actions.map((action, index) => (
                  <li
                    key={`${kind}-${index}`}
                    className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] leading-4 text-slate-700"
                  >
                    {describeInteractionTriggerAction(targets, {
                      entityId: action.entityId,
                      componentId: action.componentId ?? "",
                      targetKind: action.target,
                      property: action.property,
                      mode: action.mode,
                      shared: action.shared === true,
                      // A linked value is decided by the graph while it runs,
                      // so the Inspector has no number to show - only the
                      // target, which is what this list is for.
                      value:
                        action.value === null ||
                        action.value.kind === "asset" ||
                        action.value.kind === "linked"
                          ? null
                          : action.value.kind === "color"
                            ? action.value.value
                            : [action.value.value],
                      assetName:
                        action.value?.kind === "asset" && action.value.value
                          ? (assets.assets[action.value.value]?.name ??
                            action.value.value)
                          : null,
                    })}
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}
