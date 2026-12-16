import {
  Activity,
  ArrowLeft,
  Armchair,
  Axis3D,
  Box,
  Bot,
  Camera,
  Check,
  ChevronDown,
  Code,
  ChevronRight,
  CircleDot,
  CirclePlay,
  CircleHelp,
  ClipboardPaste,
  Copy,
  CopyPlus,
  Cuboid,
  FileBox,
  Folder,
  DoorOpen,
  Eye,
  EyeOff,
  Image,
  Import,
  Lightbulb,
  List,
  LayoutGrid,
  Magnet,
  MapPin,
  MonitorPlay,
  Move3D,
  Package,
  Palette,
  PanelsTopLeft,
  Play,
  Pencil,
  Plus,
  Puzzle,
  Redo2,
  RadioTower,
  RefreshCw,
  Rotate3D,
  Save,
  Search,
  Scaling,
  Settings,
  ScreenShare,
  Sparkles,
  Square,
  Trash2,
  Tags,
  TriangleAlert,
  Undo2,
  UploadCloud,
  Volume2,
  Workflow,
  X,
  Globe,
  Hand,
  Pointer,
  SquarePlay,
  TextCursorInput,
  Type,
  type LucideIcon,
  Maximize2,
  Minimize2,
  Scissors,
} from "lucide-react";
import {
  getXriftComponentDefinition,
  type EditorComponentDefinition,
} from "../../lib/visual-editor";

export const EDITOR_ICONS = {
  back: ArrowLeft,
  folder: Folder,
  model: Box,
  material: CircleDot,
  texture: Image,
  prefab: Package,
  particle: Sparkles,
  primitive: Cuboid,
  sceneEntity: FileBox,
  light: Lightbulb,
  audio: Volume2,
  graph: Workflow,
  font: Type,
  script: Code,
  animation: CirclePlay,
  camera: Camera,
  save: Save,
  saved: Check,
  saving: RefreshCw,
  upload: UploadCloud,
  play: Play,
  stop: Square,
  cut: Scissors,
  copy: Copy,
  paste: ClipboardPaste,
  duplicate: CopyPlus,
  delete: Trash2,
  rename: Pencil,
  create: Plus,
  component: Puzzle,
  import: Import,
  export: Package,
  settings: Settings,
  help: CircleHelp,
  close: X,
  layout: PanelsTopLeft,
  maximize: Maximize2,
  minimize: Minimize2,
  asset: Palette,
  undo: Undo2,
  redo: Redo2,
  move: Move3D,
  rotate: Rotate3D,
  scale: Scaling,
  world: Globe,
  axis: Axis3D,
  snap: Magnet,
  item: Box,
  grid: LayoutGrid,
  list: List,
  spawn: MapPin,
  interactable: Pointer,
  grabbable: Hand,
  seat: Armchair,
  mirror: PanelsTopLeft,
  skybox: Image,
  portal: DoorOpen,
  tagBoard: Tags,
  entryLogBoard: List,
  videoScreen: MonitorPlay,
  videoPlayer: SquarePlay,
  liveVideo: RadioTower,
  videoSphere: CirclePlay,
  screenShare: ScreenShare,
  textInput: TextCursorInput,
  text: Type,
  billboardY: Rotate3D,
  warning: TriangleAlert,
  diagnostics: Activity,
  record: CircleDot,
  ai: Bot,
  refresh: RefreshCw,
  search: Search,
  expanded: ChevronDown,
  collapsed: ChevronRight,
  visible: Eye,
  hidden: EyeOff,
} satisfies Record<string, LucideIcon>;

export type EditorIconName = keyof typeof EDITOR_ICONS;

export function getEditorComponentIcon(
  definition: EditorComponentDefinition,
): LucideIcon {
  if (definition.componentType === "official-xrift" && definition.schemaId) {
    const icon = getXriftComponentDefinition(definition.schemaId)?.icon;
    if (icon) return EDITOR_ICONS[icon];
  }
  switch (definition.componentType) {
    case "transform":
      return EDITOR_ICONS.move;
    case "builtin-mesh":
    case "mesh":
      return EDITOR_ICONS.model;
    case "collider":
      return EDITOR_ICONS.primitive;
    case "rigid-body":
      return EDITOR_ICONS.axis;
    case "light":
      return EDITOR_ICONS.light;
    case "spawn-point":
      return EDITOR_ICONS.spawn;
    case "particle-emitter":
      return EDITOR_ICONS.particle;
    case "animation":
      return EDITOR_ICONS.animation;
    case "audio-source":
      return EDITOR_ICONS.audio;
    case "interaction-trigger":
      return EDITOR_ICONS.graph;
    case "script":
      return EDITOR_ICONS.script;
    case "text":
      return EDITOR_ICONS.text;
    case "image":
      return EDITOR_ICONS.texture;
    default:
      return EDITOR_ICONS.component;
  }
}

export function commandTitle(
  label: string,
  _command: string,
  shortcut?: string,
): string {
  return `${label}${shortcut ? ` (${shortcut})` : ""}`;
}

import type { AssetKindIconName } from "../../lib/visual-editor/asset-format-registry";

// Keeps ASSET_KIND_UI honest without inverting the lib -> components dependency.
type AssetKindIconsExist = AssetKindIconName extends EditorIconName ? true : never;
const ASSET_KIND_ICONS_EXIST: AssetKindIconsExist = true;
void ASSET_KIND_ICONS_EXIST;
