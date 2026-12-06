import { memo, useMemo, useRef } from "react";
import { collisionAncestors, collisionSources, meshColliderUsesHiddenMesh, type MeshCollisionAction } from "../../lib/visual-editor/mesh-collision-actions";
import type { SceneDocument, SceneEntity } from "../../lib/visual-editor/scene-document";

const CollisionRow = memo(function CollisionRow({ row, select }: {
  row: ReturnType<typeof collisionSources>[number]; select: { current: ((id: string) => void) | undefined };
}) {
  return <button type="button" className="block w-full truncate py-1 text-left text-xs text-slate-600 hover:text-violet-700"
    title={`${row.entityName}: ${row.label}`} onClick={() => select.current?.(row.entityId)}>
    {row.entityName} · {row.label}{row.active ? "" : "（親または自身が無効）"}
  </button>;
}, (before, after) => before.select === after.select &&
  before.row.entityId === after.row.entityId && before.row.componentId === after.row.componentId &&
  before.row.entityName === after.row.entityName && before.row.label === after.row.label && before.row.active === after.row.active);

export function MeshCollisionControls({ scene, entity, readOnly, onAction, onSelect }: {
  scene: SceneDocument; entity: SceneEntity; readOnly: boolean;
  onAction?: (entityId: string, action: MeshCollisionAction) => void;
  onSelect?: (entityId: string) => void;
}) {
  const rows = useMemo(() => collisionSources(scene), [scene]);
  const select = useRef(onSelect); select.current = onSelect;
  const chain = collisionAncestors(scene, entity.id);
  const inherited = rows.filter((r) => r.entityId !== entity.id && chain.some((e) => e.id === r.entityId));
  const local = rows.filter((r) => r.entityId === entity.id);
  const sources = local.length ? local : inherited;
  const triggerOnly = sources.length > 0 && sources.every((row) => row.isTrigger);
  const enabled = chain.every((e) => e.enabled);
  // The Mesh Renderer is off and the Mesh Collider beside it keeps the shape:
  // say so here, where the author has just switched the drawing off.
  const shapeOnly = enabled && meshColliderUsesHiddenMesh(entity);
  return <div className="space-y-2 border-t border-slate-100 pt-2">
    <div className="flex justify-between gap-2 text-xs"><span className="font-medium text-slate-700">Collision</span>
      <span className="min-w-0 text-right text-slate-500">{!enabled ? "Entity無効" : triggerOnly ? "Triggerのみ" : local.length ? local.map((row) => row.label).join(" / ") : inherited.length ? "親に設定" : "設定なし"}</span>
    </div>
    {inherited.map((r) => <button key={r.componentId} type="button" onClick={() => onSelect?.(r.entityId)} className="block text-left text-[11px] text-slate-500 hover:text-violet-700">親: {r.entityName} · {r.label}</button>)}
    <div className="flex flex-wrap gap-1">
      {([["add", "固定Mesh Colliderにする"], ["remove", "外す"], ["exclusive", "これだけにする"]] as const).map(([action, label]) =>
        <button key={action} type="button" disabled={readOnly || !enabled || !onAction}
          title={action === "exclusive" ? "シーン全体のほかのColliderと自動生成の設定を解除します。Triggerも対象です。「元に戻す」で復元できます。" : action === "add" ? "Box Colliderなどの既存設定を無効にし、固定・Trimesh・TriggerなしのMesh Colliderに置き換えます。" : "このメッシュのColliderを無効にします。親のBox Colliderなど独立した形状は一覧から編集できます。"}
          onClick={() => onAction?.(entity.id, action)}
          className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700 hover:bg-slate-50 disabled:opacity-45">{label}</button>)}
    </div>
    {shapeOnly ? <p className="text-[11px] leading-4 text-slate-500">Mesh Rendererがオフなので描画されませんが、形状はMesh Colliderの衝突判定に使われます。</p> : null}
    {triggerOnly ? <p className="text-[11px] leading-4 text-slate-500">Triggerでは物体が通り抜けます。「固定Mesh Colliderにする」を選ぶと、上を歩ける設定になります。</p> : null}
    <p className="text-[11px] leading-4 text-slate-500">「これだけにする」はシーン全体のCollider設定を置き換えます。「元に戻す」で復元できます。</p>
    <details><summary className="cursor-pointer text-xs text-slate-600">Colliderの一覧（{rows.length}）</summary>
      <div className="max-h-40 overflow-y-auto">{rows.length ? rows.map((row) => <CollisionRow key={`${row.entityId}:${row.componentId}`} row={row} select={select} />) : <p className="py-1 text-xs text-slate-500">Colliderと自動生成の設定はありません。</p>}</div>
    </details>
  </div>;
}
