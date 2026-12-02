import { describe, expect, it } from "vitest";
import {
  calculatePlan,
  completeProject,
  findResize,
  formatMeasure,
  mm,
  parseMeasure,
  type CutInput,
  type Offcut,
} from "../src/index.js";

const offcut: Offcut = {
  id: "rack-a2", revision: 1, location: "A-2", material: "birch",
  thickness: mm(18), length: mm(680), width: mm(300), grain: "length",
};
const input: CutInput = {
  material: "birch", thickness: mm(18), kerf: mm(3),
  stock: { length: mm(2440), width: mm(1220), grain: "length" },
  parts: [{ id: "shelf", name: "Shelf", length: mm(700), width: mm(250), quantity: 1, grain: "length", rotate: true }],
  offcuts: [offcut],
};

describe("exact measurements", () => {
  it("round-trips mixed fractions and converted metric dimensions", () => {
    expect(parseMeasure("1 1/16", "in")).toBe(mm(26.9875));
    expect(formatMeasure(mm(26.9875), "in")).toBe("1 1/16");
    expect(parseMeasure(formatMeasure(mm(680), "in"), "in")).toBe(mm(680));
    expect(parseMeasure("1/3", "in")).toBeNull();
    expect(parseMeasure("2,5", "mm")).toBe(mm(2.5));
    expect(parseMeasure("3 mm", "mm")).toBeNull();
  });
});

describe("guillotine cutting", () => {
  it("budgets the kerf only where a cut occurs and keeps a true rectangular remnant", () => {
    const part = { ...input.parts[0]!, length: mm(680) };
    const plan = calculatePlan({ ...input, parts: [part] });
    expect(plan.newSheets).toBe(0);
    expect(plan.sheets[0]?.stockId).toBe(offcut.id);
    expect(plan.sheets[0]?.cuts).toEqual([
      { axis: "width", at: mm(250), from: 0, to: mm(680) },
    ]);
    expect(plan.sheets[0]?.leftovers).toEqual([
      { x: 0, y: mm(253), length: mm(680), width: mm(47) },
    ]);
  });

  it("keeps impossible parts visible and rejects a forbidden rotation", () => {
    const narrowStock = { length: mm(710), width: mm(200), grain: "length" as const };
    const locked = { ...input.parts[0]!, length: mm(130), width: mm(650), rotate: true };
    const result = calculatePlan({ ...input, stock: narrowStock, offcuts: [], parts: [locked] });
    expect(result.unplaced).toEqual([{ partId: locked.id, quantity: 1 }]);
    const rotated = calculatePlan({ ...input, stock: narrowStock, offcuts: [], parts: [{ ...locked, grain: "none" }] });
    expect(rotated.unplaced).toEqual([]);
    expect(rotated.sheets[0]?.pieces[0]?.rotated).toBe(true);
  });

  it("does not claim two parts fit when the saw consumes the gap", () => {
    const part = { ...input.parts[0]!, length: mm(340), width: mm(250), quantity: 2 };
    const plan = calculatePlan({ ...input, offcuts: [], stock: { ...input.stock, length: mm(680), width: mm(250) }, parts: [part] });
    expect(plan.newSheets).toBe(2);
    expect(plan.unplaced).toEqual([]);
  });

  it("keeps placed parts and retained pieces disjoint and inside each sheet", () => {
    const parts = [
      { ...input.parts[0]!, quantity: 3 },
      { ...input.parts[0]!, id: "side", length: mm(400), width: mm(380), quantity: 5 },
    ];
    const request = { ...input, parts };
    const plan = calculatePlan(request);
    expect(plan.unplaced).toEqual([]);
    expect(plan.sheets.flatMap(sheet => sheet.pieces)).toHaveLength(8);
    expect(calculatePlan(request)).toEqual(plan);
    for (const sheet of plan.sheets) {
      const rectangles = [...sheet.pieces, ...sheet.leftovers];
      for (const [index, rect] of rectangles.entries()) {
        expect(rect.x + rect.length).toBeLessThanOrEqual(sheet.length);
        expect(rect.y + rect.width).toBeLessThanOrEqual(sheet.width);
        for (const other of rectangles.slice(index + 1)) {
          const disjoint = rect.x + rect.length <= other.x || other.x + other.length <= rect.x
            || rect.y + rect.width <= other.y || other.y + other.width <= rect.y;
          expect(disjoint).toBe(true);
        }
      }
    }
  });
});

describe("reuse and completion", () => {
  it("only proposes a feasible dimension that reduces the new sheet count", () => {
    const original = calculatePlan(input);
    const resize = { partId: "shelf", axis: "length" as const, minimum: mm(670) };
    expect(original.newSheets).toBe(1);
    const option = findResize(input, resize);
    expect(option?.measure).toBe(mm(680));
    expect(option?.plan.newSheets).toBe(0);
    expect(option?.plan.sheets[0]?.location).toBe("A-2");
    expect(findResize(input, { ...resize, minimum: mm(681) })).toBeNull();
    expect(findResize({ ...input, offcuts: [{ ...offcut, thickness: mm(15) }] }, resize)).toBeNull();
    expect(findResize({ ...input, offcuts: [{ ...offcut, grain: "width" }] }, resize)).toBeNull();
    expect(input.parts[0]?.length).toBe(mm(700));
  });

  it("consumes each source once and aborts when the approved stock version has changed", () => {
    const plan = findResize(input, { partId: "shelf", axis: "length", minimum: mm(670) })!.plan;
    const state = {
      projects: [{ id: "job", draft: null, revision: 2, completed: false, demo: false, plan }],
      offcuts: [offcut],
    };
    const request = { projectId: "job", revision: 2, keep: [{ sheetId: "rack-a2", index: 0, location: "A-3" }] };
    const next = completeProject(state, request);
    expect(next.projects[0]?.completed).toBe(true);
    expect(next.offcuts).toHaveLength(1);
    expect(next.offcuts[0]).toMatchObject({ location: "A-3", width: mm(47) });
    expect(completeProject(next, request)).toBe(next);
    expect(() => completeProject({ ...state, offcuts: [{ ...offcut, revision: 2 }] }, request)).toThrow("stale-stock");
    expect(state.offcuts).toEqual([offcut]);
  });
});
