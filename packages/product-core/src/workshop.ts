import type { CutPlan, Offcut } from "./layout.js";

export interface WorkshopProject<Draft> {
  id: string;
  draft: Draft;
  revision: number;
  demo: boolean;
  completed: boolean;
  plan?: CutPlan;
}

export interface Workshop<Draft> {
  projects: WorkshopProject<Draft>[];
  offcuts: Offcut[];
}

export interface Completion {
  projectId: string;
  revision: number;
  keep: { sheetId: string; index: number; location: string }[];
}

export function completeProject<Draft>(workshop: Workshop<Draft>, completion: Completion): Workshop<Draft> {
  const project = workshop.projects.find(item => item.id === completion.projectId);
  if (project?.completed) return workshop;
  if (!project?.plan || project.revision !== completion.revision || project.plan.unplaced.length) {
    throw new Error("stale-plan");
  }
  const projects = workshop.projects.map(item => item.id === project.id ? { ...item, completed: true } : item);
  if (project.demo) return { ...workshop, projects };

  const plan = project.plan;
  const consumed = new Set<string>();
  for (const sheet of plan.sheets) {
    if (sheet.revision === undefined) continue;
    if (!workshop.offcuts.some(item => item.id === sheet.stockId && item.revision === sheet.revision)) {
      throw new Error("stale-stock");
    }
    consumed.add(sheet.stockId);
  }

  const saved = new Map<string, Offcut>();
  for (const { sheetId, index, location } of completion.keep) {
    const sheet = plan.sheets.find(item => item.stockId === sheetId);
    const rect = sheet?.leftovers[index];
    if (!sheet || !rect || !location.trim()) throw new Error("invalid-remnant");
    const id = `${project.id}:${sheetId}:${index}`;
    saved.set(id, {
      id, revision: 1, location: location.trim(), material: plan.material, thickness: plan.thickness,
      length: rect.length, width: rect.width, grain: sheet.grain,
    });
  }
  return { projects, offcuts: [...workshop.offcuts.filter(item => !consumed.has(item.id)), ...saved.values()] };
}
