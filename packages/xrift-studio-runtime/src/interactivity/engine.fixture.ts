/**
 * Deterministic assertions for the behavior graph interpreter.
 *
 * These are written against raw canonical JSON rather than against the Editor's
 * builders on purpose: the engine's contract is with published documents, and a
 * document written by another tool has to run the same way.
 */

import { InteractivityEngine } from "./engine.js";
import { dryRunInteractivityGraph } from "./schedule.js";
import { walkOnStart } from "../interactivity-adapter.js";
import {
  XRIFT_INTERACTION_EVENT_KINDS,
  XRIFT_INTERACTION_EVENT_OPERATIONS,
} from "../script/interaction-trigger.js";
import type { InteractivityHost } from "./host.js";
import { asNumber, type InteractivityValue } from "./value.js";

function assert(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

type NodeSpec = {
  values?: Record<string, unknown>;
  configuration?: Record<string, { value: unknown[] }>;
  flows?: Record<string, { node: number; socket?: string }>;
};

class GraphBuilder {
  private readonly types: { signature: string }[] = [];
  private readonly declarations: { op: string; extension?: string }[] = [];
  private readonly nodes: (NodeSpec & { declaration: number })[] = [];
  private readonly variables: { type: number; value: unknown[] }[] = [];
  private readonly events: { id: string }[] = [];

  type(signature: string): number {
    const existing = this.types.findIndex((entry) => entry.signature === signature);
    if (existing >= 0) return existing;
    this.types.push({ signature });
    return this.types.length - 1;
  }

  float(value: number): { type: number; value: number[] } {
    return { type: this.type("float"), value: [value] };
  }

  int(value: number): { type: number; value: number[] } {
    return { type: this.type("int"), value: [value] };
  }

  bool(value: boolean): { type: number; value: boolean[] } {
    return { type: this.type("bool"), value: [value] };
  }

  variable(signature: string, value: unknown[]): number {
    this.variables.push({ type: this.type(signature), value });
    return this.variables.length - 1;
  }

  event(id: string): number {
    this.events.push({ id });
    return this.events.length - 1;
  }

  node(op: string, spec: NodeSpec = {}): number {
    let declaration = this.declarations.findIndex((entry) => entry.op === op);
    if (declaration < 0) {
      this.declarations.push(
        op.startsWith("xrift/")
          ? { op, extension: "XRIFT_studio_interaction" }
          : { op },
      );
      declaration = this.declarations.length - 1;
    }
    this.nodes.push({ declaration, ...spec });
    return this.nodes.length - 1;
  }

  connect(from: number, socket: string, to: number, inputSocket?: string): void {
    const node = this.nodes[from];
    if (!node) throw new Error(`connect from a node that does not exist: ${from}`);
    node.flows = {
      ...(node.flows ?? {}),
      [socket]: { node: to, ...(inputSocket ? { socket: inputSocket } : {}) },
    };
  }

  setValue(node: number, socket: string, value: unknown): void {
    const target = this.nodes[node];
    if (!target) throw new Error(`value on a node that does not exist: ${node}`);
    target.values = { ...(target.values ?? {}), [socket]: value };
  }

  build(): unknown {
    return {
      graph: 0,
      graphs: [
        {
          types: this.types,
          declarations: this.declarations,
          nodes: this.nodes,
          ...(this.variables.length > 0 ? { variables: this.variables } : {}),
          ...(this.events.length > 0 ? { events: this.events } : {}),
        },
      ],
    };
  }
}

type RecordedWrite = { time: number; property: string; value: InteractivityValue };

function recordingHost(sink: RecordedWrite[], engine: () => InteractivityEngine): InteractivityHost {
  const state = new Map<string, InteractivityValue>();
  return {
    readProperty: (target) => state.get(target.property) ?? null,
    writeProperty: (target, value) => {
      state.set(target.property, value);
      sink.push({ time: engine().currentTime, property: target.property, value });
      return true;
    },
  };
}

/** Deterministic assertions for the KHR_interactivity execution engine. */
export function runInteractivityEngineFixtureAssertions(): void {
  assertTimerCancellationAndTies();
  assertCancelledTimersReleaseCapacity();
  // A wait followed by a start lands on the wait's duration, and the immediate
  // `out` socket does not wait at all.
  {
    const builder = new GraphBuilder();
    const start = builder.node("event/onStart");
    const delay = builder.node("flow/setDelay", {
      values: { duration: builder.float(1.5) },
    });
    const late = builder.node("animation/start", {
      values: { animation: builder.int(0) },
    });
    const immediate = builder.node("animation/start", {
      values: { animation: builder.int(1) },
    });
    builder.connect(start, "out", delay);
    builder.connect(delay, "done", late);
    builder.connect(delay, "out", immediate);
    const cues = walkOnStart(builder.build()).cues;
    assert(cues.length === 2, "flow/setDelay did not schedule both flow outputs");
    assert(
      cues.find((cue) => cue.animationIndex === 1)?.delaySeconds === 0,
      "flow/setDelay delayed the `out` socket, which continues immediately",
    );
    assert(
      Math.abs(
        (cues.find((cue) => cue.animationIndex === 0)?.delaySeconds ?? 0) - 1.5,
      ) < 1e-6,
      "flow/setDelay did not carry its duration to the `done` socket",
    );
  }

  // A flow cycle is a loop, not an error: play, wait, come back, three times.
  {
    const builder = new GraphBuilder();
    const start = builder.node("event/onStart");
    const gate = builder.node("flow/doN", { values: { n: builder.int(3) } });
    const play = builder.node("animation/start", {
      values: { animation: builder.int(0) },
    });
    const delay = builder.node("flow/setDelay", {
      values: { duration: builder.float(1) },
    });
    builder.connect(start, "out", gate);
    builder.connect(gate, "out", play);
    builder.connect(play, "out", delay);
    builder.connect(delay, "done", gate);
    const cues = walkOnStart(builder.build()).cues;
    assert(cues.length === 3, `a three-times loop played ${cues.length} times`);
    const times = cues.map((cue) => Math.round(cue.delaySeconds * 1000) / 1000);
    assert(
      times[0] === 0 && times[1] === 1 && times[2] === 2,
      `a one-second loop played at ${times.join(", ")}`,
    );
  }

  // Playing for a fixed time and stopping is a start and a stop on one clip.
  {
    const builder = new GraphBuilder();
    const start = builder.node("event/onStart");
    const wait = builder.node("flow/setDelay", {
      values: { duration: builder.float(2) },
    });
    const play = builder.node("animation/start", {
      values: { animation: builder.int(0) },
    });
    const hold = builder.node("flow/setDelay", {
      values: { duration: builder.float(3) },
    });
    const stop = builder.node("animation/stop", {
      values: { animation: builder.int(0) },
    });
    builder.connect(start, "out", wait);
    builder.connect(wait, "done", play);
    builder.connect(play, "out", hold);
    builder.connect(hold, "done", stop);
    const cues = walkOnStart(builder.build()).cues;
    assert(cues.length === 1, "a timed playback produced more than one cue");
    assert(cues[0]?.delaySeconds === 2, "a timed playback started at the wrong time");
    assert(cues[0]?.stopSeconds === 5, "a timed playback did not record its stop");
  }

  // A stop reached at the same moment as its start cancels the playback.
  {
    const builder = new GraphBuilder();
    const start = builder.node("event/onStart");
    const play = builder.node("animation/start", {
      values: { animation: builder.int(0) },
    });
    const stop = builder.node("animation/stop", {
      values: { animation: builder.int(0) },
    });
    builder.connect(start, "out", play);
    builder.connect(play, "out", stop);
    assert(
      walkOnStart(builder.build()).cues.length === 0,
      "animation/stop did not cancel the start it directly follows",
    );
  }

  // A branch reads a computed condition, which the static walk could not do.
  {
    const builder = new GraphBuilder();
    const speed = builder.variable("float", [4]);
    const start = builder.node("event/onStart");
    const read = builder.node("variable/get", {
      configuration: { variable: { value: [speed] } },
    });
    const compare = builder.node("math/gt", {
      values: { a: { node: read, socket: "value" }, b: builder.float(1) },
    });
    const branch = builder.node("flow/branch", {
      values: { condition: { node: compare, socket: "value" } },
    });
    const whenTrue = builder.node("animation/start", {
      values: { animation: builder.int(0) },
    });
    const whenFalse = builder.node("animation/start", {
      values: { animation: builder.int(1) },
    });
    builder.connect(start, "out", branch);
    builder.connect(branch, "true", whenTrue);
    builder.connect(branch, "false", whenFalse);
    const cues = walkOnStart(builder.build()).cues;
    assert(
      cues.length === 1 && cues[0]?.animationIndex === 0,
      "a branch on a computed condition did not take the matching side",
    );
  }

  // `variable/set` runs and the chain continues through it.
  {
    const builder = new GraphBuilder();
    const counter = builder.variable("int", [0]);
    const start = builder.node("event/onStart");
    const write = builder.node("variable/set", {
      configuration: { variable: { value: [counter] } },
      values: { value: builder.int(7) },
    });
    const read = builder.node("variable/get", {
      configuration: { variable: { value: [counter] } },
    });
    const play = builder.node("animation/start", {
      values: { animation: { node: read, socket: "value" } },
    });
    builder.connect(start, "out", write);
    builder.connect(write, "out", play);
    const cues = walkOnStart(builder.build()).cues;
    assert(
      cues.length === 1 && cues[0]?.animationIndex === 7,
      "the chain did not continue through variable/set with the value it wrote",
    );
  }

  // `flow/sequence` runs its outputs in socket order, not in wiring order.
  {
    const builder = new GraphBuilder();
    const start = builder.node("event/onStart");
    const sequence = builder.node("flow/sequence");
    const first = builder.node("animation/start", {
      values: { animation: builder.int(0) },
    });
    const second = builder.node("animation/start", {
      values: { animation: builder.int(1) },
    });
    const third = builder.node("animation/start", {
      values: { animation: builder.int(2) },
    });
    builder.connect(start, "out", sequence);
    builder.connect(sequence, "2", third);
    builder.connect(sequence, "0", first);
    builder.connect(sequence, "1", second);
    const run = dryRunInteractivityGraph(builder.build());
    const order = run.entries
      .filter((entry) => entry.kind === "animation-start")
      .map((entry) => (entry.kind === "animation-start" ? entry.animationIndex : -1));
    assert(
      order.join(",") === "0,1,2",
      `flow/sequence ran its outputs as ${order.join(",")}`,
    );
  }

  // `flow/waitAll` holds until every wired input has arrived.
  {
    const builder = new GraphBuilder();
    const start = builder.node("event/onStart");
    const sequence = builder.node("flow/sequence");
    const shortWait = builder.node("flow/setDelay", {
      values: { duration: builder.float(1) },
    });
    const longWait = builder.node("flow/setDelay", {
      values: { duration: builder.float(4) },
    });
    const join = builder.node("flow/waitAll");
    const play = builder.node("animation/start", {
      values: { animation: builder.int(0) },
    });
    builder.connect(start, "out", sequence);
    builder.connect(sequence, "0", shortWait);
    builder.connect(sequence, "1", longWait);
    builder.connect(shortWait, "done", join, "0");
    builder.connect(longWait, "done", join, "1");
    builder.connect(join, "completed", play);
    const cues = walkOnStart(builder.build()).cues;
    assert(cues.length === 1, "flow/waitAll did not run its completion exactly once");
    assert(
      cues[0]?.delaySeconds === 4,
      `flow/waitAll completed at ${cues[0]?.delaySeconds ?? "never"} instead of the longest wait`,
    );
  }

  // A timed property write moves the value across the duration.
  {
    const builder = new GraphBuilder();
    const start = builder.node("event/onStart");
    const write = builder.node("xrift/setProperty", {
      configuration: {
        entity: { value: ["entity-1"] },
        component: { value: ["light-1"] },
        targetKind: { value: ["light"] },
        property: { value: ["intensity"] },
      },
      values: { value: builder.float(1), duration: builder.float(2) },
    });
    builder.connect(start, "out", write);
    const writes: RecordedWrite[] = [];
    let engine: InteractivityEngine | null = null;
    engine = new InteractivityEngine(
      builder.build(),
      recordingHost(writes, () => {
        if (!engine) throw new Error("engine read before it was constructed");
        return engine;
      }),
    );
    engine.start();
    for (let step = 0; step < 60; step += 1) engine.update(1 / 30);
    assert(writes.length > 10, "a timed property write produced no intermediate values");
    const halfway = writes.find((entry) => entry.time >= 1);
    assert(
      halfway !== undefined && Math.abs(asNumber(halfway.value) - 0.5) < 0.1,
      "a timed property write did not reach its halfway value on time",
    );
    const last = writes[writes.length - 1];
    assert(
      last !== undefined && Math.abs(asNumber(last.value) - 1) < 1e-6,
      "a timed property write did not land exactly on its target",
    );
  }

  // Easing changes where the value is partway through, not where it ends, and
  // a timed change is reported to the timeline as one span rather than as a
  // frame-by-frame stream.
  {
    const builder = new GraphBuilder();
    const start = builder.node("event/onStart");
    const write = builder.node("xrift/setProperty", {
      configuration: {
        entity: { value: ["entity-1"] },
        component: { value: ["light-1"] },
        targetKind: { value: ["light"] },
        property: { value: ["intensity"] },
        easing: { value: ["ease-out-strong"] },
      },
      values: { value: builder.float(1), duration: builder.float(2) },
    });
    builder.connect(start, "out", write);
    const writes: RecordedWrite[] = [];
    let engine: InteractivityEngine | null = null;
    engine = new InteractivityEngine(
      builder.build(),
      recordingHost(writes, () => {
        if (!engine) throw new Error("engine read before it was constructed");
        return engine;
      }),
    );
    engine.start();
    for (let step = 0; step < 60; step += 1) engine.update(1 / 30);
    const halfway = writes.find((entry) => entry.time >= 1);
    assert(
      halfway !== undefined && asNumber(halfway.value) > 0.8,
      "an ease-out curve did not move most of the way by the halfway point",
    );
    const landed = writes[writes.length - 1];
    assert(
      landed !== undefined && Math.abs(asNumber(landed.value) - 1) < 1e-6,
      "an eased change did not land exactly on its target",
    );

    const run = dryRunInteractivityGraph(builder.build());
    const spans = run.entries.filter((entry) => entry.kind === "property");
    assert(
      spans.length === 1,
      `a timed change produced ${spans.length} timeline entries instead of one span`,
    );
    const span = spans[0];
    assert(
      span !== undefined &&
        span.kind === "property" &&
        span.durationSeconds === 2 &&
        span.timeSeconds === 0,
      "a timed change was not reported as a span starting when it began",
    );
  }

  // A cycle among values is reported instead of running forever.
  {
    const builder = new GraphBuilder();
    const start = builder.node("event/onStart");
    const left = builder.node("math/add");
    const right = builder.node("math/add");
    builder.setValue(left, "a", { node: right, socket: "value" });
    builder.setValue(right, "a", { node: left, socket: "value" });
    const play = builder.node("animation/start", {
      values: { animation: { node: left, socket: "value" } },
    });
    builder.connect(start, "out", play);
    const run = walkOnStart(builder.build());
    assert(
      run.issues.some((issue) => issue.reason === "value-cycle"),
      "a value cycle was not reported",
    );
  }

  // An operation this runtime does not implement stops the chain.
  {
    const builder = new GraphBuilder();
    const start = builder.node("event/onStart");
    const unknown = builder.node("vendor/doSomething");
    const play = builder.node("animation/start", {
      values: { animation: builder.int(0) },
    });
    builder.connect(start, "out", unknown);
    builder.connect(unknown, "out", play);
    const run = walkOnStart(builder.build());
    assert(run.cues.length === 0, "the walk continued past an unimplemented operation");
    assert(
      run.issues.some((issue) => issue.reason === "unsupported-operation"),
      "an unimplemented operation was skipped without being reported",
    );
  }

  // Two graph fragments compose through a named event rather than a variable.
  {
    const builder = new GraphBuilder();
    const opened = builder.event("door-opened");
    const start = builder.node("event/onStart");
    const wait = builder.node("flow/setDelay", {
      values: { duration: builder.float(2) },
    });
    const send = builder.node("event/send", {
      configuration: { event: { value: [opened] } },
    });
    const receive = builder.node("event/receive", {
      configuration: { event: { value: [opened] } },
    });
    const play = builder.node("animation/start", {
      values: { animation: builder.int(3) },
    });
    builder.connect(start, "out", wait);
    builder.connect(wait, "done", send);
    builder.connect(receive, "out", play);
    const cues = walkOnStart(builder.build()).cues;
    assert(
      cues.length === 1 && cues[0]?.animationIndex === 3,
      "event/send did not reach the matching event/receive",
    );
    assert(
      cues[0]?.delaySeconds === 2,
      "an event delivered at the wrong time",
    );
  }

  // `event/onTick` runs every frame and can read the elapsed time.
  {
    const builder = new GraphBuilder();
    const elapsed = builder.variable("float", [0]);
    const tick = builder.node("event/onTick");
    const store = builder.node("variable/set", {
      configuration: { variable: { value: [elapsed] } },
      values: { value: { node: tick, socket: "timeSinceStart" } },
    });
    builder.connect(tick, "out", store);
    const engine = new InteractivityEngine(builder.build(), {});
    engine.start();
    for (let step = 0; step < 30; step += 1) engine.update(0.1);
    assert(
      Math.abs(engine.currentTime - 3) < 1e-6,
      `the engine clock reached ${engine.currentTime} instead of 3`,
    );
    assert(
      engine.getTrace().length > 0,
      "event/onTick produced no trace entries",
    );
  }

  // The interaction entry point is separate from the start entry point.
  {
    const builder = new GraphBuilder();
    const onInteract = builder.node("xrift/onInteract");
    const write = builder.node("xrift/setProperty", {
      configuration: {
        entity: { value: ["entity-1"] },
        component: { value: [""] },
        targetKind: { value: ["entity"] },
        property: { value: ["enabled"] },
      },
      values: { value: { type: 0, value: [true] } },
    });
    builder.connect(onInteract, "out", write);
    const extension = builder.build();
    const idle = dryRunInteractivityGraph(extension);
    assert(
      idle.entries.length === 0,
      "an interaction graph acted without anyone interacting",
    );
    const interacted = dryRunInteractivityGraph(extension, { entry: "interact" });
    assert(
      interacted.entries.some((entry) => entry.kind === "property"),
      "an interaction graph did nothing when interacted with",
    );
  }

  // Everything a player does to an Entity has its own entry point, and firing
  // one leaves the others alone. The dry run names an entry by what the player
  // did and the trigger module names it by the node an author placed, so this
  // also holds those two tables to each other:「掴んだとき」must not run the
  // chain under `xrift/onRelease`.
  {
    const builder = new GraphBuilder();
    const writeByKind = new Map<string, number>();
    for (const kind of XRIFT_INTERACTION_EVENT_KINDS) {
      const entry = builder.node(XRIFT_INTERACTION_EVENT_OPERATIONS[kind]);
      const write = builder.node("xrift/setProperty", {
        configuration: {
          entity: { value: [`entity-${kind}`] },
          component: { value: [""] },
          targetKind: { value: ["entity"] },
          property: { value: ["enabled"] },
        },
        values: { value: { type: 0, value: [true] } },
      });
      builder.connect(entry, "out", write);
      writeByKind.set(kind, write);
    }
    const extension = builder.build();
    assert(
      dryRunInteractivityGraph(extension).entries.length === 0,
      "a graph of player entries acted before a player did anything",
    );
    for (const kind of XRIFT_INTERACTION_EVENT_KINDS) {
      const written = dryRunInteractivityGraph(extension, {
        entry: kind,
      }).entries.filter((entry) => entry.kind === "property");
      assert(
        written.length === 1 && written[0]?.nodeIndex === writeByKind.get(kind),
        `the "${kind}" entry did not run its own chain and only that one`,
      );
    }

    // A host reports the entry by its operation, and nothing else gets in that
    // way: an Interaction Trigger must not be able to restart `event/onStart`
    // or jump into the middle of a chain.
    const touched: string[] = [];
    const engine = new InteractivityEngine(extension, {
      writeProperty: (target) => {
        touched.push(target.entityId);
        return true;
      },
    });
    engine.start();
    engine.runEntry("xrift/onGrab");
    assert(
      touched.join() === "entity-grab",
      `xrift/onGrab reached ${touched.join() || "nothing"} instead of its own chain`,
    );
    engine.runEntry("xrift/onRelease");
    engine.runEntry("xrift/onUseStart");
    engine.runEntry("xrift/onUseEnd");
    assert(
      touched.join() === "entity-grab,entity-release,entity-use-start,entity-use-end",
      `the grab entries ran out of order or more than once: ${touched.join()}`,
    );
    engine.runEntry("event/onStart");
    engine.runEntry("xrift/setProperty");
    assert(
      touched.length === 4,
      "runEntry ran an operation that is not a player entry",
    );
    engine.dispose();
  }

  // Every scheduled entry names the node that produced it, so the timeline can
  // send an author from "at 2 s the light changes" back to the node.
  {
    const builder = new GraphBuilder();
    const start = builder.node("event/onStart");
    const wait = builder.node("flow/setDelay", {
      values: { duration: builder.float(2) },
    });
    const write = builder.node("xrift/setProperty", {
      configuration: {
        entity: { value: ["entity-1"] },
        component: { value: ["light-1"] },
        targetKind: { value: ["light"] },
        property: { value: ["intensity"] },
      },
      values: { value: builder.float(2) },
    });
    builder.connect(start, "out", wait);
    builder.connect(wait, "done", write);
    const run = dryRunInteractivityGraph(builder.build());
    const entry = run.entries.find((candidate) => candidate.kind === "property");
    assert(
      entry !== undefined && entry.nodeIndex === write,
      "a scheduled write did not report the node that made it",
    );
    assert(
      entry !== undefined && Math.abs(entry.timeSeconds - 2) < 1e-6,
      "a scheduled write landed at the wrong time",
    );
  }

  // An interaction can now wait, which the previous trigger walk could not.
  {
    const builder = new GraphBuilder();
    const onInteract = builder.node("xrift/onInteract");
    const wait = builder.node("flow/setDelay", {
      values: { duration: builder.float(3) },
    });
    const write = builder.node("xrift/setProperty", {
      configuration: {
        entity: { value: ["entity-1"] },
        component: { value: [""] },
        targetKind: { value: ["entity"] },
        property: { value: ["enabled"] },
      },
      values: { value: { type: 0, value: [false] } },
    });
    builder.connect(onInteract, "out", wait);
    builder.connect(wait, "done", write);
    const run = dryRunInteractivityGraph(builder.build(), { entry: "interact" });
    const written = run.entries.find((entry) => entry.kind === "property");
    assert(
      written !== undefined && Math.abs(written.timeSeconds - 3) < 1e-6,
      "a delayed interaction did not write after its wait",
    );
  }

  // 「少し行き過ぎて戻る」has to actually pass its target and come back. The
  // curve started at 2.0 and the blend clamped the ratio, so the change snapped
  // to the target on the first frame and then dipped below it.
  {
    const builder = new GraphBuilder();
    const start = builder.node("event/onStart");
    const write = builder.node("xrift/setProperty", {
      configuration: {
        entity: { value: ["entity-1"] },
        component: { value: ["light-1"] },
        targetKind: { value: ["light"] },
        property: { value: ["intensity"] },
        easing: { value: ["ease-out-back"] },
      },
      values: { value: builder.float(1), duration: builder.float(2) },
    });
    builder.connect(start, "out", write);
    const writes: RecordedWrite[] = [];
    let engine: InteractivityEngine | null = null;
    engine = new InteractivityEngine(
      builder.build(),
      recordingHost(writes, () => {
        if (!engine) throw new Error("engine read before it was constructed");
        return engine;
      }),
    );
    engine.start();
    for (let step = 0; step < 60; step += 1) engine.update(1 / 30);
    const first = writes[0];
    assert(
      first !== undefined && asNumber(first.value) < 0.2,
      "an overshooting curve did not start near where the value already was",
    );
    assert(
      writes.some((entry) => asNumber(entry.value) > 1.02),
      "an overshooting curve never passed its target",
    );
    const settled = writes[writes.length - 1];
    assert(
      settled !== undefined && Math.abs(asNumber(settled.value) - 1) < 1e-6,
      "an overshooting curve did not settle on its target",
    );
  }

  // A timed write continues on `done` when it finishes, and immediately when it
  // has no duration: a sequence wired through `done` must not stall the day its
  // author sets the duration back to zero.
  for (const duration of [2, 0]) {
    const builder = new GraphBuilder();
    const start = builder.node("event/onStart");
    const write = builder.node("xrift/setProperty", {
      configuration: {
        entity: { value: ["entity-1"] },
        component: { value: ["light-1"] },
        targetKind: { value: ["light"] },
        property: { value: ["intensity"] },
      },
      values: { value: builder.float(1), duration: builder.float(duration) },
    });
    const after = builder.node("debug/log", {
      configuration: { message: { value: ["landed"] } },
    });
    builder.connect(start, "out", write);
    builder.connect(write, "done", after);
    const run = dryRunInteractivityGraph(builder.build());
    const logged = run.entries.find((entry) => entry.kind === "log");
    assert(
      logged !== undefined && Math.abs(logged.timeSeconds - duration) < 0.05,
      `a ${duration}s change continued on done at ${logged?.timeSeconds ?? "never"} instead of ${duration}`,
    );
  }

  // `event/receive` runs, so the timeline cannot report a node whose whole
  // chain fired as one that was never reached.
  {
    const builder = new GraphBuilder();
    const eventIndex = builder.event("opened");
    const start = builder.node("event/onStart");
    const send = builder.node("event/send", {
      configuration: { event: { value: [eventIndex] } },
    });
    const receive = builder.node("event/receive", {
      configuration: { event: { value: [eventIndex] } },
    });
    const write = builder.node("xrift/setProperty", {
      configuration: {
        entity: { value: ["entity-1"] },
        component: { value: [""] },
        targetKind: { value: ["entity"] },
        property: { value: ["enabled"] },
      },
      values: { value: builder.bool(false) },
    });
    builder.connect(start, "out", send);
    builder.connect(receive, "out", write);
    const run = dryRunInteractivityGraph(builder.build());
    assert(
      run.entries.some((entry) => entry.kind === "property"),
      "a local event never reached its receiver",
    );
    assert(
      run.visitedNodes.has(receive),
      "a receiver whose chain ran was reported as never reached",
    );
  }

  // `math/Inf` is a value, not a zero: coercing it made `math/isInf` answer
  // false about the constant standing right next to it.
  {
    const builder = new GraphBuilder();
    const start = builder.node("event/onStart");
    const infinity = builder.node("math/Inf");
    const isInfinite = builder.node("math/isInf");
    const branch = builder.node("flow/branch");
    const write = builder.node("xrift/setProperty", {
      configuration: {
        entity: { value: ["entity-1"] },
        component: { value: [""] },
        targetKind: { value: ["entity"] },
        property: { value: ["enabled"] },
      },
      values: { value: builder.bool(false) },
    });
    builder.setValue(isInfinite, "a", { node: infinity, socket: "value" });
    builder.setValue(branch, "condition", { node: isInfinite, socket: "value" });
    builder.connect(start, "out", branch);
    builder.connect(branch, "true", write);
    const run = dryRunInteractivityGraph(builder.build());
    assert(
      run.entries.some((entry) => entry.kind === "property"),
      "math/isInf did not recognise math/Inf",
    );
  }

  // Equality looks at every component: two positions that share an x are not
  // the same position.
  {
    const builder = new GraphBuilder();
    const float3 = builder.type("float3");
    const start = builder.node("event/onStart");
    const equals = builder.node("math/eq", {
      values: {
        a: { type: float3, value: [1, 0, 0] },
        b: { type: float3, value: [1, 5, 5] },
      },
    });
    const branch = builder.node("flow/branch");
    const write = builder.node("xrift/setProperty", {
      configuration: {
        entity: { value: ["entity-1"] },
        component: { value: [""] },
        targetKind: { value: ["entity"] },
        property: { value: ["enabled"] },
      },
      values: { value: builder.bool(false) },
    });
    builder.setValue(branch, "condition", { node: equals, socket: "value" });
    builder.connect(start, "out", branch);
    builder.connect(branch, "true", write);
    const run = dryRunInteractivityGraph(builder.build());
    assert(
      !run.entries.some((entry) => entry.kind === "property"),
      "two different vectors compared equal because only their first component was read",
    );
  }


  // One long frame must not reorder the sequence.
  //
  // A frame can be much longer than 1/60s — a tab coming back from the
  // background, a stall, a dry run stepping in whole seconds. Inside one, a
  // timer created by an interpolation that finished mid-frame is due earlier
  // than a timer that was already pending, so picking the earliest pending
  // timer first ran the later event first and pushed the clock backwards.
  {
    const builder = new GraphBuilder();
    const start = builder.node("event/onStart");
    const move = builder.node("xrift/setProperty", {
      configuration: {
        entity: { value: ["entity-1"] },
        component: { value: ["light-1"] },
        targetKind: { value: ["light"] },
        property: { value: ["intensity"] },
      },
      values: { value: builder.float(1), duration: builder.float(2) },
    });
    const afterMove = builder.node("flow/setDelay", {
      values: { duration: builder.float(1) },
    });
    const atThree = builder.node("debug/log", {
      configuration: { message: { value: ["three"] } },
    });
    const secondStart = builder.node("event/onStart");
    const longWait = builder.node("flow/setDelay", {
      values: { duration: builder.float(5) },
    });
    const atFive = builder.node("debug/log", {
      configuration: { message: { value: ["five"] } },
    });
    builder.connect(start, "out", move);
    builder.connect(move, "done", afterMove);
    builder.connect(afterMove, "done", atThree);
    builder.connect(secondStart, "out", longWait);
    builder.connect(longWait, "done", atFive);

    const logged: { message: string; time: number }[] = [];
    let engine: InteractivityEngine | null = null;
    engine = new InteractivityEngine(builder.build(), {
      writeProperty: () => true,
      log: (entry) =>
        logged.push({ message: entry.message, time: engine?.currentTime ?? -1 }),
    });
    engine.start();
    // One frame that covers the whole sequence, the way a stalled tab resumes.
    engine.update(10);
    const order = logged.map((entry) => entry.message).join(",");
    assert(
      order === "three,five",
      `one long frame ran the sequence as ${order} instead of three,five`,
    );
    assert(
      logged.every(
        (entry, index) => index === 0 || entry.time >= logged[index - 1]!.time,
      ),
      `the clock went backwards inside one frame: ${logged.map((entry) => entry.time).join(",")}`,
    );
    assert(
      Math.abs((logged[0]?.time ?? -1) - 3) < 1e-6 &&
        Math.abs((logged[1]?.time ?? -1) - 5) < 1e-6,
      `events landed at ${logged.map((entry) => entry.time).join(",")} instead of 3,5`,
    );
  }


  // 「0回だけ通す」means never. Reading the count as `n || 1` turned an explicit
  // zero into one, so the gate an author had closed let the first one through.
  for (const [limit, expected] of [[0, 0], [1, 1], [3, 3]] as const) {
    const builder = new GraphBuilder();
    const start = builder.node("event/onStart");
    const repeat = builder.node("flow/for", {
      values: { startIndex: builder.int(0), endIndex: builder.int(5) },
    });
    const gate = builder.node("flow/doN", { values: { n: builder.int(limit) } });
    const logged = builder.node("debug/log", {
      configuration: { message: { value: ["through"] } },
    });
    builder.connect(start, "out", repeat);
    builder.connect(repeat, "loopBody", gate);
    builder.connect(gate, "out", logged);
    const run = dryRunInteractivityGraph(builder.build());
    const passes = run.entries.filter((entry) => entry.kind === "log").length;
    assert(
      passes === expected,
      `flow/doN(${limit}) let ${passes} through instead of ${expected}`,
    );
  }

  // An unwired selection belongs on `default`. `asInteger(null)` is 0, so the
  // node silently took case 0 instead of the fallback the author wired.
  {
    const builder = new GraphBuilder();
    const start = builder.node("event/onStart");
    const choose = builder.node("flow/switch");
    const caseZero = builder.node("debug/log", {
      configuration: { message: { value: ["zero"] } },
    });
    const fallback = builder.node("debug/log", {
      configuration: { message: { value: ["default"] } },
    });
    builder.connect(start, "out", choose);
    builder.connect(choose, "0", caseZero);
    builder.connect(choose, "default", fallback);
    const run = dryRunInteractivityGraph(builder.build());
    const taken = run.entries.flatMap((entry) =>
      entry.kind === "log" ? [entry.message] : [],
    );
    assert(
      taken.join(",") === "default",
      `an unwired flow/switch took ${taken.join(",")} instead of default`,
    );
  }

  // Restarting a clip replaces its pending completion instead of stacking one.
  // A clip retriggered on a loop otherwise left a queue of `done` flows that
  // all fired later, long after the play they belonged to had ended.
  {
    const builder = new GraphBuilder();
    const start = builder.node("event/onStart");
    const beat = builder.node("flow/setDelay", {
      values: { duration: builder.float(1) },
    });
    const play = builder.node("animation/start", {
      values: {
        animation: builder.int(0),
        startTime: builder.float(0),
        endTime: builder.float(5),
        speed: builder.float(1),
      },
    });
    const finished = builder.node("debug/log", {
      configuration: { message: { value: ["finished"] } },
    });
    builder.connect(start, "out", beat);
    builder.connect(beat, "done", play);
    // Retrigger every second, so three plays start before the first would end.
    builder.connect(play, "out", beat);
    builder.connect(play, "done", finished);
    const run = dryRunInteractivityGraph(builder.build(), { horizonSeconds: 12 });
    const finishes = run.entries.filter((entry) => entry.kind === "log");
    assert(
      finishes.length <= 1,
      `a restarted clip reported ${finishes.length} completions instead of at most one`,
    );
  }

}

function assertTimerCancellationAndTies(): void {
  for (const operation of ["cancel", "schedule"] as const) {
    const builder = new GraphBuilder();
    const firstStart = builder.node("event/onStart");
    const firstDelay = builder.node("flow/setDelay", { values: { duration: builder.float(2) } });
    const firstLog = builder.node("debug/log", { configuration: { message: { value: ["first"] } } });
    const secondStart = builder.node("event/onStart");
    const secondDelay = builder.node("flow/setDelay", { values: { duration: builder.float(2) } });
    const secondLog = builder.node("debug/log", { configuration: { message: { value: ["second"] } } });
    builder.connect(firstStart, "out", firstDelay);
    builder.connect(firstDelay, "done", firstLog);
    builder.connect(secondStart, "out", secondDelay);
    builder.connect(secondDelay, "done", secondLog);
    if (operation === "cancel") {
      const cancel = builder.node("flow/cancelDelay", { values: { delay: { node: secondDelay, socket: "lastDelay" } } });
      builder.connect(firstLog, "out", cancel);
    } else {
      const immediate = builder.node("flow/setDelay", { values: { duration: builder.float(0) } });
      const thirdLog = builder.node("debug/log", { configuration: { message: { value: ["third"] } } });
      builder.connect(firstLog, "out", immediate);
      builder.connect(immediate, "done", thirdLog);
    }
    const logs: string[] = [];
    const engine = new InteractivityEngine(builder.build(), { log: entry => logs.push(entry.message) });
    engine.start();
    assert(engine.nextScheduledTime() === 2, "next deadline must be visible before execution");
    engine.update(10);
    assert(logs.join(",") === (operation === "cancel" ? "first" : "first,second,third"), "a due callback must be able to cancel or append same-time work without reordering it");
    assert(!engine.hasPendingWork && engine.nextScheduledTime() === null, "drained work must leave no pending deadline");
  }

  const builder = new GraphBuilder();
  const delay = builder.node("flow/setDelay", { values: { duration: builder.float(2) } });
  const logged = builder.node("debug/log", { configuration: { message: { value: ["done"] } } });
  builder.connect(delay, "done", logged);
  for (let i = 0; i < 3; i++) builder.connect(builder.node("event/onStart"), "out", delay);
  const cancel = builder.node("flow/cancelDelay", { values: { delay: { node: delay, socket: "lastDelay" } } });
  builder.connect(builder.node("event/onStart"), "out", cancel);
  let count = 0;
  const engine = new InteractivityEngine(builder.build(), { log: () => count++ });
  engine.start();
  engine.update(2);
  assert(count === 2, "cancelDelay must cancel one ID, not every delay of the same node");
}

function assertCancelledTimersReleaseCapacity(): void {
  const builder = new GraphBuilder();
  const delay = builder.node("flow/setDelay", { values: { duration: builder.float(2) } });
  const logged = builder.node("debug/log", { configuration: { message: { value: ["done"] } } });
  builder.connect(delay, "done", logged);
  for (let i = 0; i < 4097; i++) builder.connect(builder.node("event/onStart"), "out", delay);
  builder.connect(builder.node("xrift/onInteract"), "out", delay, "cancel");
  builder.connect(builder.node("event/onTick"), "out", delay);
  let count = 0;
  const engine = new InteractivityEngine(builder.build(), { log: () => count++ });
  engine.start();
  assert(engine.getIssues().length === 1 && engine.getIssues()[0]?.reason === "budget-exceeded", "pending timer cap must remain enforced");
  engine.interact();
  assert(!engine.hasPendingWork && engine.nextScheduledTime() === null, "node cancellation must remove all of its delays");
  engine.update(0); // onTick can immediately use the released capacity.
  assert(engine.hasPendingWork && engine.getIssues().length === 1, "cancelled timers must not consume the pending timer budget");
  engine.update(2);
  assert(count === 1, "cancelled delays must not run when their old deadline arrives");
  engine.dispose();
  assert(!engine.hasPendingWork && engine.nextScheduledTime() === null, "dispose must release queued timers");
}
