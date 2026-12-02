import { formatMeasure, mm, parseMeasure, type Axis, type CutInput, type Grain, type Offcut, type Unit, type WorkshopProject } from "@seorilabs/product-core";

export const MATERIALS = ["birch", "plywood", "mdf", "melamine"] as const;

type Material = (typeof MATERIALS)[number];

export interface PartDraft {
  id: string;
  name: string;
  length: string;
  width: string;
  quantity: string;
  grain: Grain;
  rotate: boolean;
}

export interface Draft {
  title: string;
  unit: Unit;
  material: Material;
  length: string;
  width: string;
  thickness: string;
  kerf: string;
  grain: Axis;
  parts: PartDraft[];
}

export interface OffcutDraft {
  location: string;
  unit: Unit;
  material: Material;
  length: string;
  width: string;
  thickness: string;
  grain: Axis;
}

export type Job = WorkshopProject<Draft>;

let currentId = 0;
export function makeId() {
  currentId += 1;
  return `${Date.now().toString(36)}-${currentId.toString(36)}`;
}

export function newPart(): PartDraft {
  return { id: makeId(), name: "", length: "", width: "", quantity: "1", grain: "none", rotate: true };
}

export function newDraft(): Draft {
  return { title: "", unit: "mm", material: "birch", length: "2440", width: "1220", thickness: "18",
    kerf: "3", grain: "length", parts: [newPart()] };
}

export function offcutToDraft(offcut?: Offcut): OffcutDraft {
  return {
    location: offcut?.location ?? "", unit: "mm",
    material: MATERIALS.find(item => item === offcut?.material) ?? "birch",
    length: offcut ? formatMeasure(offcut.length, "mm") : "",
    width: offcut ? formatMeasure(offcut.width, "mm") : "",
    thickness: offcut ? formatMeasure(offcut.thickness, "mm") : "18",
    grain: offcut?.grain ?? "length",
  };
}

export const demoOffcut: Offcut = {
  id: "sample-a2", revision: 1, material: "birch", thickness: mm(18), length: mm(680), width: mm(300),
  grain: "length", location: "A-2",
};

export function sampleDraft(title: string, shelf: string): Draft {
  return { ...newDraft(), title, parts: [{ ...newPart(), name: shelf, length: "700", width: "250", grain: "length" }] };
}

const MAX_SIZE = mm(10_000);
export const MAX_PIECES = 120;

export function dimension(text: string, unit: Unit) {
  const value = parseMeasure(text, unit);
  return value !== null && value > 0 && value <= MAX_SIZE ? value : null;
}

export function toCutInput(draft: Draft, offcuts: Offcut[], partLabel: string): CutInput | null {
  const length = dimension(draft.length, draft.unit);
  const width = dimension(draft.width, draft.unit);
  const thickness = dimension(draft.thickness, draft.unit);
  const kerf = parseMeasure(draft.kerf, draft.unit);
  if (!length || !width || !thickness || kerf === null || kerf >= Math.min(length, width)) return null;
  const parts = draft.parts.map((part, index) => {
    const partLength = dimension(part.length, draft.unit);
    const partWidth = dimension(part.width, draft.unit);
    const quantity = /^\d+$/.test(part.quantity) ? Number(part.quantity) : 0;
    if (!partLength || !partWidth || quantity < 1 || quantity > MAX_PIECES) return null;
    return { ...part, name: part.name.trim() || `${partLabel} ${index + 1}`, length: partLength, width: partWidth, quantity };
  });
  if (!parts.length || parts.some(part => part === null) || parts.reduce((sum, part) => sum + (part?.quantity ?? 0), 0) > MAX_PIECES) return null;
  return { material: draft.material, thickness, kerf, stock: { length, width, grain: draft.grain }, parts: parts.filter(part => part !== null), offcuts };
}

export function convertUnits<T extends OffcutDraft | Draft>(draft: T, unit: Unit): T {
  if (draft.unit === unit) return draft;
  let invalid = false;
  const convert = (raw: string) => {
    if (!raw.trim()) return raw;
    const value = parseMeasure(raw, draft.unit);
    if (value !== null) return formatMeasure(value, unit);
    invalid = true;
    return raw;
  };
  const stock = { ...draft, unit, length: convert(draft.length), width: convert(draft.width), thickness: convert(draft.thickness) };
  const result = "kerf" in draft
    ? { ...stock, kerf: convert(draft.kerf), parts: draft.parts.map(part => ({ ...part, length: convert(part.length), width: convert(part.width) })) }
    : stock;
  if (invalid) throw new Error("invalid-measure");
  return result;
}
