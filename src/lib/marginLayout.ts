export interface MarginAnchorInput {
  id: string;
  anchorTop: number; // raw DOM vertical offset from top of essay container (never overwritten)
  height: number; // rendered height of the comment card
}

export interface MarginPositionedItem {
  id: string;
  anchorTop: number;
  top: number; // collision-resolved vertical position
  height: number;
}

export interface MarginLayoutResult {
  items: MarginPositionedItem[];
  totalHeight: number;
}

const DEFAULT_GAP = 10;

/**
 * Computes non-overlapping vertical positions for Google Docs-style margin comment cards
 * while keeping each card linked to its real anchorTop.
 *
 * When a card is active (focused/selected), it stays pinned as close as possible to its
 * actual anchorTop; neighboring cards gently shift upward/downward to prevent overlap.
 */
export function computeMarginCommentPositions(
  inputs: MarginAnchorInput[],
  activeId: string | null,
  options?: {
    gap?: number;
    minTop?: number;
  },
): MarginLayoutResult {
  const gap = options?.gap ?? DEFAULT_GAP;
  const minTop = options?.minTop ?? 8;

  if (inputs.length === 0) {
    return { items: [], totalHeight: 0 };
  }

  // Sort strictly by true document anchorTop (tie-break deterministically by id)
  const sorted = [...inputs]
    .sort((a, b) => a.anchorTop - b.anchorTop || a.id.localeCompare(b.id))
    .map((item) => ({
      id: item.id,
      anchorTop: Math.max(minTop, Math.round(item.anchorTop)),
      top: Math.max(minTop, Math.round(item.anchorTop)),
      height: Math.max(48, Math.round(item.height)),
    }));

  const activeIdx = activeId ? sorted.findIndex((item) => item.id === activeId) : -1;

  if (activeIdx !== -1) {
    // Pin active card at its exact anchorTop, then push upwards above it and downwards below it
    const active = sorted[activeIdx];
    active.top = active.anchorTop;

    // Backward pass for items above the active card
    for (let i = activeIdx - 1; i >= 0; i--) {
      const next = sorted[i + 1];
      const maxBottom = next.top - gap;
      const desiredTop = sorted[i].anchorTop;
      sorted[i].top = Math.min(desiredTop, maxBottom - sorted[i].height);
    }

    // If the topmost card got pushed above minTop, shift the upper chain down cleanly
    if (sorted[0].top < minTop) {
      let cursor = minTop;
      for (let i = 0; i < sorted.length; i++) {
        if (sorted[i].top < cursor) {
          sorted[i].top = cursor;
        }
        cursor = sorted[i].top + sorted[i].height + gap;
      }
    } else {
      // Forward pass for items below the active card
      for (let i = activeIdx + 1; i < sorted.length; i++) {
        const prev = sorted[i - 1];
        const minAllowed = prev.top + prev.height + gap;
        sorted[i].top = Math.max(sorted[i].anchorTop, minAllowed);
      }
    }
  } else {
    // Standard forward collision resolution from top to bottom
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1];
      const minAllowed = prev.top + prev.height + gap;
      if (sorted[i].top < minAllowed) {
        sorted[i].top = minAllowed;
      }
    }
  }

  const last = sorted[sorted.length - 1];
  const totalHeight = last.top + last.height + gap;

  return {
    items: sorted,
    totalHeight,
  };
}
