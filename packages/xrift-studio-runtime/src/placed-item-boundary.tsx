import { Component, type ReactNode } from "react";

type XriftPlacedItemBoundaryProps = { itemId: string; children: ReactNode };
type XriftPlacedItemBoundaryState = { failed: boolean };

/**
 * Keeps a placed Item's failure to that Item.
 *
 * An Item is somebody else's code, loaded after the world is already drawn.
 * XRift draws a world inside one error boundary, so an Item that threw took the
 * whole world with it: the visitor was told the world could not be loaded when
 * one object in it could not. The Item is left out and the error goes to the
 * console. Nothing is drawn in its place: the official Item draws its
 * placeholder box only for an Item it could not fetch and does not export it,
 * and a look-alike made here would be a second thing to keep in step with it.
 */
export class XriftPlacedItemBoundary extends Component<
  XriftPlacedItemBoundaryProps,
  XriftPlacedItemBoundaryState
> {
  state: XriftPlacedItemBoundaryState = { failed: false };

  static getDerivedStateFromError(): XriftPlacedItemBoundaryState {
    return { failed: true };
  }

  componentDidCatch(error: unknown): void {
    console.error(
      `[XRift Studio] アイテム（${this.props.itemId}）を表示できませんでした。`,
      error,
    );
  }

  render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}
