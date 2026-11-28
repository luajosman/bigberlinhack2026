import { z } from "zod";

/**
 * zod mirror of Reonic's checklist.types.ts (challenge data), used to validate
 * checklist templates before compiling them. Unknown keys are tolerated so newer
 * templates don't break parsing; unknown item types are kept and skipped by the compiler.
 */

const ConditionalAction = z.object({
  action: z.enum(["show", "hide"]),
  condition: z.object({
    type: z.literal("partFilled"),
    filled: z.boolean(),
    itemId: z.string(),
    partId: z.string(),
  }),
});
export type ReonicConditionalAction = z.infer<typeof ConditionalAction>;

const base = { id: z.string(), conditionalAction: ConditionalAction.optional() };

const CheckboxItem = z.object({
  ...base,
  type: z.literal("Checkbox"),
  title: z.string(),
  description: z.string().default(""),
  parts: z.array(z.object({ id: z.string(), text: z.string(), required: z.boolean().default(false) })),
});

const RadioItem = z.object({
  ...base,
  type: z.literal("Radio"),
  title: z.string(),
  description: z.string().default(""),
  required: z.boolean().default(false),
  isDropdown: z.boolean().optional(),
  parts: z.array(z.object({ id: z.string(), text: z.string() })),
});

const ImageItem = z.object({
  ...base,
  type: z.literal("Image"),
  title: z.string(),
  description: z.string().default(""),
  parts: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      description: z.string().default(""),
      required: z.boolean().default(false),
      maxAttachments: z.number().default(50),
      allowedAttachmentType: z.string().optional(),
    }),
  ),
});

const FreetextItem = z.object({
  ...base,
  type: z.literal("Freetext"),
  title: z.string(),
  description: z.string().default(""),
  required: z.boolean().default(false),
  rows: z.number().optional(),
  isSingleLine: z.boolean().optional(),
});

const SignatureItem = z.object({
  ...base,
  type: z.literal("Signature"),
  title: z.string(),
  description: z.string().default(""),
  required: z.boolean().default(false),
  locksSegment: z.boolean().optional(),
  signingPersonType: z.enum(["User", "Customer", "Other"]).optional(),
});

const TitleItem = z.object({ ...base, type: z.literal("Title"), title: z.string() });
const DescriptionItem = z.object({ ...base, type: z.literal("Description"), title: z.string().default(""), description: z.string().default("") });

/** PlannedLayout, Datasheets, ComponentList, CircuitPlan and anything newer: display only. */
const DisplayItem = z.object({ ...base, type: z.string(), title: z.string().optional() }).loose();

export const ReonicItem = z.union([
  CheckboxItem,
  RadioItem,
  ImageItem,
  FreetextItem,
  SignatureItem,
  TitleItem,
  DescriptionItem,
  DisplayItem,
]);
export type ReonicItem = z.infer<typeof ReonicItem>;

export const ReonicChecklist = z.object({
  name: z.string().optional(),
  type: z.string(),
  blocks: z.array(
    z.object({
      name: z.string(),
      conditionalAction: ConditionalAction.optional(),
      segments: z.array(
        z.object({
          name: z.string(),
          conditionalAction: ConditionalAction.optional(),
          items: z.array(ReonicItem),
        }),
      ),
    }),
  ),
});
export type ReonicChecklist = z.infer<typeof ReonicChecklist>;
