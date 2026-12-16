import { useEffect, useRef, useState } from "react";

/**
 * Whether a catalog card is close enough to the viewport to be worth drawing.
 *
 * Cards capture their frame when they come near the screen rather than all at
 * once on open, so a shelf costs one render per card the author actually
 * scrolls to. `rootMargin` starts them just before they arrive, so the frame
 * is usually ready by the time the card is visible.
 *
 * The answer follows the card: one that has scrolled away again is no longer
 * near the screen, which is how a card still waiting for its turn makes way
 * for the ones the author is looking at now.
 */
export function useCatalogPreviewVisibility<T extends HTMLElement>(): {
  ref: (node: T | null) => void;
  visible: boolean;
} {
  const [visible, setVisible] = useState(false);
  const observerRef = useRef<IntersectionObserver | null>(null);
  const nodeRef = useRef<T | null>(null);

  useEffect(
    () => () => {
      observerRef.current?.disconnect();
      observerRef.current = null;
    },
    [],
  );

  const ref = (node: T | null) => {
    if (nodeRef.current === node) return;
    nodeRef.current = node;
    observerRef.current?.disconnect();
    observerRef.current = null;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        // Several crossings can arrive together; the last is where the card is.
        const entry = entries[entries.length - 1];
        if (entry) setVisible(entry.isIntersecting);
      },
      { rootMargin: "160px" },
    );
    observer.observe(node);
    observerRef.current = observer;
  };

  return { ref, visible };
}
