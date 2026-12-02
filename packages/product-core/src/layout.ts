export type Axis = "length" | "width";
export type Grain = Axis | "none";

export interface Size {
  length: number;
  width: number;
}

export interface Panel extends Size {
  grain: Axis;
}

export interface Offcut extends Panel {
  id: string;
  revision: number;
  location: string;
  material: string;
  thickness: number;
}

export interface Part extends Size {
  id: string;
  name: string;
  quantity: number;
  grain: Grain;
  rotate: boolean;
}

export interface Rect extends Size {
  x: number;
  y: number;
}

export interface CutStep {
  axis: Axis;
  at: number;
  from: number;
  to: number;
}

interface PlacedPart extends Rect {
  partId: string;
  name: string;
  rotated: boolean;
}

export interface SheetPlan extends Panel {
  stockId: string;
  revision?: number;
  location?: string;
  pieces: PlacedPart[];
  cuts: CutStep[];
  leftovers: Rect[];
}

export interface CutInput {
  material: string;
  thickness: number;
  kerf: number;
  stock: Panel;
  parts: Part[];
  offcuts: Offcut[];
}

export interface CutPlan {
  material: string;
  thickness: number;
  sheets: SheetPlan[];
  newSheets: number;
  unplaced: { partId: string; quantity: number }[];
}

const axes: Axis[] = ["length", "width"];
const otherAxis = (axis: Axis): Axis => axis === "length" ? "width" : "length";
const area = ({ length, width }: Size) => length * width;
const matches = (stock: Offcut, input: CutInput) =>
  stock.material === input.material && stock.thickness === input.thickness;

function startSheet(panel: Panel, source: { id: string; revision?: number; location?: string }): SheetPlan {
  return {
    length: panel.length, width: panel.width, grain: panel.grain,
    stockId: source.id, revision: source.revision, location: source.location,
    pieces: [], cuts: [], leftovers: [{ x: 0, y: 0, length: panel.length, width: panel.width }],
  };
}

function split(rect: Rect, axis: Axis, size: number, kerf: number) {
  if (rect[axis] === size) return { head: rect };
  const coordinate = axis === "length" ? "x" : "y";
  const span = axis === "length" ? "y" : "x";
  const at = rect[coordinate] + size;
  const cut = { axis, at, from: rect[span], to: rect[span] + rect[otherAxis(axis)] };
  const remaining = rect[axis] - size - kerf;
  const tail = remaining > 0
    ? { ...rect, [coordinate]: at + kerf, [axis]: remaining }
    : undefined;
  return { head: { ...rect, [axis]: size }, tail, cut };
}

interface Fit {
  sheet: SheetPlan;
  index: number;
  rotated: boolean;
  first: Axis;
  size: Size;
  unused: number;
}

function fitOn(sheet: SheetPlan, part: Part, kerf: number, first: Axis): Fit | undefined {
  let best: Fit | undefined;
  const rotations = part.rotate ? [false, true] : [false];
  for (const rotated of rotations) {
    if (part.grain !== "none" && (rotated ? otherAxis(part.grain) : part.grain) !== sheet.grain) continue;
    const size = rotated ? { length: part.width, width: part.length } : { length: part.length, width: part.width };
    for (const [index, rect] of sheet.leftovers.entries()) {
      const fits = axes.every(axis => rect[axis] === size[axis] || rect[axis] >= size[axis] + kerf);
      if (!fits) continue;
      const unused = area(rect) - area(size);
      if (!best || unused < best.unused) best = { sheet, index, rotated, size, first, unused };
    }
  }
  return best;
}

function place(fit: Fit, part: Part, kerf: number) {
  const { sheet, index, rotated, size, first } = fit;
  const last = otherAxis(first);
  const region = sheet.leftovers[index]!;
  const start = split(region, first, size[first], kerf);
  const finish = split(start.head, last, size[last], kerf);
  sheet.leftovers.splice(index, 1);
  if (start.tail) sheet.leftovers.push(start.tail);
  if (finish.tail) sheet.leftovers.push(finish.tail);
  if (start.cut) sheet.cuts.push(start.cut);
  if (finish.cut) sheet.cuts.push(finish.cut);
  sheet.pieces.push({ ...finish.head, partId: part.id, name: part.name, rotated });
}

function pack(input: CutInput, orderedParts: Part[], first: Axis, preferUsedPanels: boolean): CutPlan {
  const unusedOffcuts = input.offcuts.filter(offcut => matches(offcut, input)).sort((a, b) => area(a) - area(b));
  const sheets: SheetPlan[] = [];
  const unplaced: CutPlan["unplaced"] = [];
  let newSheets = 0;
  for (const part of orderedParts) {
    let missing = 0;
    for (let count = 0; count < part.quantity; count += 1) {
      let best: Fit | undefined;
      for (const sheet of sheets) {
        const fit = fitOn(sheet, part, input.kerf, first);
        if (fit && (!best || fit.unused < best.unused)) best = fit;
      }
      if (!best || (!preferUsedPanels && best.sheet.revision === undefined)) {
        for (const [index, offcut] of unusedOffcuts.entries()) {
          const sheet = startSheet(offcut, offcut);
          const fit = fitOn(sheet, part, input.kerf, first);
          if (!fit) continue;
          best = fit;
          sheets.push(sheet);
          unusedOffcuts.splice(index, 1);
          break;
        }
      }
      if (!best) {
        const sheet = startSheet(input.stock, { id: `new-${newSheets + 1}` });
        best = fitOn(sheet, part, input.kerf, first);
        if (!best) {
          missing = part.quantity - count;
          break;
        }
        sheets.push(sheet);
        newSheets += 1;
      }
      place(best, part, input.kerf);
    }
    if (missing) unplaced.push({ partId: part.id, quantity: missing });
  }
  return { material: input.material, thickness: input.thickness, newSheets, sheets, unplaced };
}

function score(plan: CutPlan): number[] {
  return [
    plan.unplaced.reduce((count, part) => count + part.quantity, 0),
    plan.newSheets,
    plan.sheets.reduce((total, sheet) => total + area(sheet), 0),
    plan.sheets.reduce((total, sheet) => total + sheet.cuts.length, 0),
  ];
}

function isBetter(a: number[], b: number[]) {
  const differing = a.findIndex((value, index) => value !== b[index]);
  return differing >= 0 && a[differing]! < b[differing]!;
}

export function calculatePlan(input: CutInput): CutPlan {
  const orders = [
    [...input.parts].sort((a, b) => area(b) - area(a)),
    [...input.parts].sort((a, b) => Math.max(b.length, b.width) - Math.max(a.length, a.width)),
    [...input.parts].sort((a, b) => b.width - a.width),
  ];
  let best = pack(input, orders[0]!, "length", true);
  let bestScore = score(best);
  for (const parts of orders) {
    for (const axis of axes) {
      for (const preferUsedPanels of [true, false]) {
        const plan = pack(input, parts, axis, preferUsedPanels);
        const rank = score(plan);
        if (isBetter(rank, bestScore)) {
          best = plan;
          bestScore = rank;
        }
      }
    }
  }
  return best;
}

export interface ResizeRequest {
  partId: string;
  axis: Axis;
  minimum: number;
}

export function findResize(input: CutInput, request: ResizeRequest, original = calculatePlan(input)) {
  const part = input.parts.find(item => item.id === request.partId);
  if (!part || part.quantity !== 1 || !original.newSheets || original.unplaced.length) return null;
  if (request.minimum <= 0 || request.minimum >= part[request.axis]) return null;
  const measurements = new Set<number>();
  for (const offcut of input.offcuts.filter(item => matches(item, input))) {
    for (const axis of axes) {
      if (axis !== request.axis && !part.rotate) continue;
      const fixedAxis = otherAxis(axis);
      const fixedSize = part[otherAxis(request.axis)];
      if (offcut[fixedAxis] !== fixedSize && offcut[fixedAxis] < fixedSize + input.kerf) continue;
      const size = offcut[axis];
      if (size >= request.minimum && size < part[request.axis]) measurements.add(size);
    }
  }
  let best: { measure: number; plan: CutPlan } | null = null;
  for (const measure of [...measurements].sort((a, b) => b - a)) {
    const parts = input.parts.map(item => item.id === part.id ? { ...item, [request.axis]: measure } : item);
    const plan = calculatePlan({ ...input, parts });
    if (plan.unplaced.length || plan.newSheets >= (best?.plan.newSheets ?? original.newSheets)) continue;
    if (!plan.sheets.some(sheet => sheet.revision !== undefined && sheet.pieces.some(piece => piece.partId === part.id))) continue;
    best = { measure, plan };
    if (plan.newSheets === 0) break;
  }
  return best;
}
