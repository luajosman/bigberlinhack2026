import type { ItemSpec } from "@/lib/types";

export type SegmentGroup = { id: string; title: string; items: ItemSpec[] };
export type BlockGroup = { id: string; title: string; segments: SegmentGroup[] };

/** Groups the flat ItemSpec list back into Block → Segment → Item, preserving order. */
export function groupChecklist(items: ItemSpec[]): BlockGroup[] {
  const blocks: BlockGroup[] = [];
  for (const item of items) {
    let block = blocks.find((b) => b.id === item.blockId);
    if (!block) {
      block = { id: item.blockId, title: item.blockTitle, segments: [] };
      blocks.push(block);
    }
    let seg = block.segments.find((s) => s.id === item.segmentId);
    if (!seg) {
      seg = { id: item.segmentId, title: item.segmentTitle, items: [] };
      block.segments.push(seg);
    }
    seg.items.push(item);
  }
  return blocks;
}

/** Items the pipeline fills (titles and descriptions are context only). */
export function isFillable(item: ItemSpec): boolean {
  return item.type !== "title" && item.type !== "description";
}
