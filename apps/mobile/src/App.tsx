import { useEffect, useMemo, useState } from "react";
import { BackHandler, KeyboardAvoidingView, Linking, Platform, ScrollView, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { calculatePlan, completeProject, formatMeasure, type Axis, type Completion, type CutPlan, type Offcut, type Workshop } from "@seorilabs/product-core";
import { Action, Card, ColorProvider, Copy, Field, ui, useColors } from "./controls";
import { demoOffcut, dimension, makeId, newDraft, offcutToDraft, sampleDraft, toCutInput, type Draft, type Job, type OffcutDraft } from "./draft";
import { createTranslator, detectDeviceLocale } from "./i18n";
import { ProjectBanner, useRuntime } from "./platform/runtime";
import { privacyPolicyUrl } from "./privacy-policy.json";
import { FinishScreen, OffcutRow, PlanSummary, ProjectEditor, ResizeScreen, StockFields } from "./screens";
import { useWorkshop } from "./useWorkshop";

const PRIVACY_POLICY_URL = process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL || privacyPolicyUrl;

type Tab = "projects" | "offcuts" | "settings";
type Screen = Tab | "project-editor" | "offcut-editor" | "plan" | "resize" | "completion";
const tabs: Tab[] = ["projects", "offcuts", "settings"];
const errors = new Set(["stale-plan", "stale-stock", "invalid-remnant", "load-error", "save-error"]);

function WorkshopScreen() {
  const c = useColors();
  const t = useMemo(() => createTranslator(detectDeviceLocale()), []);
  const data = useWorkshop();
  const runtime = useRuntime(data.load);
  const [screen, go] = useState<Screen>("projects");
  const [id, setId] = useState("");
  const [draft, setDraft] = useState<Draft>(() => newDraft());
  const [offcutDraft, setOffcutDraft] = useState<OffcutDraft>(() => offcutToDraft());
  const [editingOffcut, setEditingOffcut] = useState<Offcut>();
  const [invalid, setInvalid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const { projects, offcuts } = data.workshop;
  const job = projects.find(project => project.id === id);
  const activeStocks = job?.demo ? [demoOffcut] : offcuts;
  const selectedInput = job ? toCutInput(job.draft, activeStocks, t("part")) : null;
  const canCompare = Boolean(job?.plan?.newSheets && !job.plan.unplaced.length && selectedInput
    && selectedInput.parts.some(part => part.quantity === 1)
    && activeStocks.some(stock => stock.material === selectedInput.material && stock.thickness === selectedInput.thickness));

  function changeScreen(next: Screen) {
    setInvalid(false);
    setConfirmDelete(false);
    data.setError("");
    go(next);
  }

  function back() {
    if (screen === "resize" || screen === "completion") changeScreen("plan");
    else if (screen === "offcut-editor") changeScreen("offcuts");
    else if (screen !== "projects") changeScreen("projects");
  }

  useEffect(() => {
    if (Platform.OS !== "android") return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (screen === "projects") return false;
      back();
      return true;
    });
    return () => subscription.remove();
  }, [screen]);

  async function commit(edit: (previous: Workshop<Draft>) => Workshop<Draft>) {
    try {
      await data.commit(runtime.storage, edit);
      return true;
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : "";
      data.setError(errors.has(message) ? message : "save-error");
      return false;
    }
  }

  function editJob(projectId: string, edit: (project: Job) => Job) {
    return commit(previous => ({ ...previous,
      projects: previous.projects.map(project => project.id === projectId && !project.completed ? edit(project) : project),
    }));
  }

  async function createProject(demo: boolean) {
    const nextDraft = demo ? sampleDraft(t("sample-name"), t("sample-part")) : newDraft();
    const project: Job = { id: makeId(), draft: nextDraft, revision: 1, completed: false, demo };
    if (demo) {
      const input = toCutInput(nextDraft, [demoOffcut], t("part"));
      if (input) project.plan = calculatePlan(input);
    }
    if (await commit(previous => ({ ...previous, projects: [project, ...previous.projects] }))) {
      setId(project.id);
      setDraft(nextDraft);
      changeScreen(demo ? "plan" : "project-editor");
    }
  }

  function openProject(project: Job) {
    setId(project.id);
    setDraft(project.draft);
    changeScreen(project.plan ? "plan" : "project-editor");
  }

  function editDraft(next: Draft) {
    setDraft(next);
    void editJob(id, project => ({ ...project, draft: next, plan: undefined, revision: project.revision + 1 }));
  }

  async function calculate() {
    const normalized = toCutInput(draft, activeStocks, t("part"));
    setInvalid(!normalized);
    if (!normalized || !job) return;
    const plan = calculatePlan(normalized);
    if (await editJob(id, project => ({ ...project, draft, plan, revision: project.revision + 1 }))) changeScreen("plan");
  }

  async function applyResize(axis: Axis, partId: string, value: number, plan: CutPlan) {
    if (!job) return;
    const nextDraft = { ...job.draft, parts: job.draft.parts.map(part =>
      part.id === partId ? { ...part, [axis]: formatMeasure(value, job.draft.unit) } : part) };
    if (await editJob(id, project => ({ ...project, draft: nextDraft, plan, revision: project.revision + 1 }))) {
      setDraft(nextDraft);
      changeScreen("plan");
    }
  }

  async function finish(keep: Completion["keep"]) {
    if (!job || busy) return;
    setBusy(true);
    const success = await commit(previous => completeProject(previous, { projectId: job.id, revision: job.revision, keep }));
    setBusy(false);
    if (success) changeScreen("plan");
  }

  function editOffcut(item?: Offcut) {
    setEditingOffcut(item);
    setOffcutDraft(offcutToDraft(item));
    changeScreen("offcut-editor");
  }

  async function saveOffcut() {
    const { unit, location, material, grain } = offcutDraft;
    const length = dimension(offcutDraft.length, unit);
    const width = dimension(offcutDraft.width, unit);
    const thickness = dimension(offcutDraft.thickness, unit);
    const valid = Boolean(location.trim() && length && width && thickness);
    setInvalid(!valid);
    if (!valid || !length || !width || !thickness) return;
    const item: Offcut = { id: editingOffcut?.id ?? makeId(), revision: (editingOffcut?.revision ?? 0) + 1,
      location: location.trim(), material, grain, length, width, thickness };
    if (await commit(previous => ({ ...previous, offcuts: editingOffcut
      ? previous.offcuts.map(existing => existing.id === item.id ? item : existing)
      : [item, ...previous.offcuts] }))) changeScreen("offcuts");
  }

  async function clearWorkshop() {
    try {
      await data.clear(runtime.clearAllLocalData);
      changeScreen("projects");
    } catch {
      data.setError("save-error");
    }
  }

  async function setting(action: () => Promise<unknown>) {
    try { await action(); }
    catch { data.setError("save-error"); }
  }

  const title = screen === "plan" && job ? job.draft.title.trim() || t("untitled") : t(screen);
  return <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
    <StatusBar style="auto" />
    {runtime.ready ? <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" key={screen} contentContainerStyle={ui.screen} style={{ flex: 1 }}>
        {!tabs.includes(screen as Tab) ? <View style={ui.row}><Action label={t("back")} onPress={back} /></View> : null}
        <Copy tone="heading">{title}</Copy>
        {data.error || data.unreadable ? <Card><Copy tone="error">{t(data.error || "load-error")}</Copy></Card> : null}
        {screen === "projects" ? <>
          <Copy tone="label">CutList &amp; Offcut</Copy>
          <Copy tone="muted">{t("project-intro")}</Copy>
          <Action variant="primary" label={t("new-project")} testID="new-project" disabled={data.unreadable} onPress={() => void createProject(false)} />
          {projects.length ? projects.map(project => <Card key={project.id}>
            <Copy tone="section">{project.draft.title.trim() || t("untitled")}</Copy>
            <Copy tone="muted">{t(project.completed ? "completed" : project.plan ? "planned" : "draft")}</Copy>
            <Action label={t("open")} onPress={() => openProject(project)} />
          </Card>) : <Copy tone="muted">{t("empty-projects")}</Copy>}
          <Action label={t("sample")} testID="new-demo" disabled={data.unreadable} onPress={() => void createProject(true)} />
          <View style={{ marginTop: 20 }}><ProjectBanner allowed={runtime.consent.canRequestAds} /></View>
        </> : null}
        {screen === "offcuts" ? <>
          <Action variant="primary" label={t("new-offcut")} testID="new-offcut" disabled={data.unreadable} onPress={() => editOffcut()} />
          {offcuts.length ? offcuts.map(item => <OffcutRow key={item.id} offcut={item} t={t} open={() => editOffcut(item)} />)
            : <Copy tone="muted">{t("empty-offcuts")}</Copy>}
        </> : null}
        {screen === "settings" ? <>
          {runtime.consent.isPrivacyOptionsRequired ? <Action label={t("privacy-options")} onPress={() => void setting(runtime.openPrivacyOptions)} /> : null}
          <Action label={t("backup")} testID="backup" onPress={() => void setting(runtime.exportLocalBackup)} />
          <Action label={t("privacy")} onPress={() => void setting(() => Linking.openURL(PRIVACY_POLICY_URL))} />
          <Action label={t("support")} onPress={() => void setting(() => Linking.openURL("mailto:cs@seorilabs.com"))} />
          {confirmDelete ? <Card>
            <Copy>{t("delete-warning")}</Copy>
            <Action variant="danger" label={t("delete-confirm")} onPress={() => void clearWorkshop()} />
            <Action label={t("back")} onPress={() => setConfirmDelete(false)} />
          </Card> : <Action variant="danger" label={t("delete")} onPress={() => setConfirmDelete(true)} />}
        </> : null}
        {screen === "offcut-editor" ? <>
          <Field label={t("location")} value={offcutDraft.location} testID="offcut-location"
            issue={invalid && !offcutDraft.location.trim()} change={location => setOffcutDraft({ ...offcutDraft, location })} />
          <StockFields draft={offcutDraft} change={setOffcutDraft} t={t} invalid={invalid} />
          {invalid ? <Copy tone="error">{t("invalid-input")}</Copy> : null}
          <Action variant="primary" label={t("save")} testID="save-offcut" onPress={() => void saveOffcut()} />
          {editingOffcut ? <Action variant="danger" label={t(confirmDelete ? "delete-confirm" : "remove")} onPress={async () => {
            if (!confirmDelete) return setConfirmDelete(true);
            if (await commit(previous => ({ ...previous, offcuts: previous.offcuts.filter(item => item.id !== editingOffcut.id) }))) changeScreen("offcuts");
          }} /> : null}
        </> : null}
        {screen === "project-editor" ? <ProjectEditor draft={draft} change={editDraft} submit={() => void calculate()} invalid={invalid} t={t} /> : null}
        {screen === "plan" && job?.plan ? <>
          {job.demo ? <Copy tone="muted">{t("sample-notice")}</Copy> : null}
          {job.completed ? <Copy tone="section">{t("completed")}</Copy> : null}
          <PlanSummary plan={job.plan} unit={job.draft.unit} t={t} />
          {job.plan.unplaced.map(part => <Copy key={part.partId} tone="error">{t("unplaced", {
            name: selectedInput?.parts.find(item => item.id === part.partId)?.name ?? t("part"), count: part.quantity,
          })}</Copy>)}
          {!job.completed ? <>
            <Action label={t("edit")} onPress={() => { setDraft(job.draft); changeScreen("project-editor"); }} />
            {canCompare ? <Action variant="primary" label={t("resize")} testID="compare" onPress={() => changeScreen("resize")} /> : null}
            {!job.plan.unplaced.length ? <Action variant={canCompare ? "secondary" : "primary"} label={t("completion")} testID="finish" onPress={() => changeScreen("completion")} /> : null}
          </> : null}
        </> : null}
        {screen === "resize" && job?.plan && selectedInput ?
          <ResizeScreen job={job} input={selectedInput} apply={(...args) => void applyResize(...args)} t={t} /> : null}
        {screen === "completion" && job?.plan ? <FinishScreen job={job} busy={busy} t={t} finish={selection => void finish(selection)} /> : null}
      </ScrollView>
      {tabs.includes(screen as Tab) ? <View style={{
        flexDirection: "row", justifyContent: "center", gap: 8, padding: 8, borderTopWidth: 1, borderColor: c.line, backgroundColor: c.paper,
      }}>
        {tabs.map(tab => <View key={tab} style={{ flex: 1, maxWidth: 235 }}><Action label={t(tab)} testID={`tab-${tab}`} selected={screen === tab} onPress={() => changeScreen(tab)} /></View>)}
      </View> : null}
    </KeyboardAvoidingView> : null}
  </SafeAreaView>;
}

export default function App() {
  return <SafeAreaProvider><ColorProvider><WorkshopScreen /></ColorProvider></SafeAreaProvider>;
}
