import { useState } from "react";
import { Image, Text, View, type DimensionValue } from "react-native";
import { findResize, formatMeasure, parseMeasure, type Axis, type Completion, type CutInput, type CutPlan, type Offcut, type SheetPlan, type Unit } from "@seorilabs/product-core";
import { Action, Card, Choice, Copy, Field, ui, useColors, type Translate } from "./controls";
import { convertUnits, dimension, MATERIALS, newPart, type Draft, type Job, type OffcutDraft, type PartDraft } from "./draft";

type BaseForm = OffcutDraft | Draft;

export function StockFields<T extends BaseForm>({ draft, change, t, invalid, addKerf }: {
  draft: T; change: (value: T) => void; t: Translate; invalid: boolean; addKerf?: boolean;
}) {
  const [unitError, setUnitError] = useState(false);
  function choose(unit: Unit) {
    try {
      change(convertUnits(draft, unit));
      setUnitError(false);
    } catch {
      setUnitError(true);
    }
  }
  const set = (update: Partial<T>) => change({ ...draft, ...update });
  return <Card>
    <Choice items={["mm", "in"]} value={draft.unit} choose={choose} t={t} />
    {unitError ? <Copy tone="error">{t("invalid-measure")}</Copy> : null}
    <Copy tone="label">{t("material")}</Copy>
    <Choice items={MATERIALS} value={draft.material} choose={material => change({ ...draft, material })} t={t} />
    <View style={ui.row}>
      {(["length", "width", "thickness"] as const).map(axis => <Field key={axis}
        label={`${t(axis)} (${t(draft.unit)})`} value={draft[axis]} testID={`stock-${axis}`}
        issue={invalid && !dimension(draft[axis], draft.unit)} change={text => change({ ...draft, [axis]: text })} />)}
    </View>
    {addKerf && "kerf" in draft ? <Field label={`${t("kerf")} (${t(draft.unit)})`} value={draft.kerf} testID="kerf"
      issue={invalid && parseMeasure(draft.kerf, draft.unit) === null} change={kerf => set({ ...draft, kerf })} /> : null}
    <Copy tone="label">{t("grain")}</Copy>
    <Choice items={["length", "width"]} value={draft.grain} choose={grain => change({ ...draft, grain })} t={t} />
  </Card>;
}

export function ProjectEditor({ draft, change, submit, invalid, t }: {
  draft: Draft; change: (value: Draft) => void; submit: () => void; invalid: boolean; t: Translate;
}) {
  function editPart(id: string, update: Partial<PartDraft>) {
    change({ ...draft, parts: draft.parts.map(part => part.id === id ? { ...part, ...update } : part) });
  }
  return <>
    <Field label={t("project-name")} value={draft.title} change={title => change({ ...draft, title })} testID="project-name" />
    <Copy tone="section">{t("new-stock")}</Copy>
    <StockFields draft={draft} change={change} t={t} invalid={invalid} addKerf />
    <Copy tone="section">{t("parts")}</Copy>
    {draft.parts.map((part, index) => <Card key={part.id}>
      <Field label={`${t("part")} ${index + 1}`} value={part.name} change={name => editPart(part.id, { name })} testID={`part-name-${index}`} />
      <View style={ui.row}>
        {(["length", "width"] as const).map(axis => <Field key={axis} label={`${t(axis)} (${t(draft.unit)})`}
          value={part[axis]} issue={invalid && !dimension(part[axis], draft.unit)}
          testID={`part-${axis}-${index}`} change={text => editPart(part.id, { [axis]: text })} />)}
        <Field label={t("quantity")} value={part.quantity} keyboard="number-pad" testID={`part-quantity-${index}`}
          issue={invalid && (!/^\d+$/.test(part.quantity) || Number(part.quantity) < 1)}
          change={quantity => editPart(part.id, { quantity })} />
      </View>
      <Copy tone="label">{t("grain")}</Copy>
      <Choice items={["none", "length", "width"]} value={part.grain} choose={grain => editPart(part.id, { grain })} t={t} />
      <Action label={t("rotate")} selected={part.rotate} onPress={() => editPart(part.id, { rotate: !part.rotate })} />
      {draft.parts.length > 1 ? <Action label={t("remove")} onPress={() => change({ ...draft, parts: draft.parts.filter(item => item.id !== part.id) })} /> : null}
    </Card>)}
    <Action label={t("add-part")} onPress={() => change({ ...draft, parts: [...draft.parts, newPart()] })} />
    {invalid ? <Copy tone="error">{t("invalid-input")}</Copy> : null}
    <Action variant="primary" label={t("calculate")} onPress={submit} testID="calculate" />
  </>;
}

export const displaySize = (length: number, width: number, unit: Unit) =>
  `${formatMeasure(length, unit)} × ${formatMeasure(width, unit)} ${unit === "mm" ? "mm" : "″"}`;

const proportion = (value: number, total: number): DimensionValue => `${100 * value / total}%`;

function Diagram({ sheet, t, compact = false }: { sheet: SheetPlan; t: Translate; compact?: boolean }) {
  const c = useColors();
  return <View accessible accessibilityRole="image" accessibilityLabel={t("diagram")} style={{
    aspectRatio: Math.min(5, Math.max(0.4, sheet.length / sheet.width)), width: "100%",
    backgroundColor: c.bg, borderColor: c.accent, borderWidth: 1, overflow: "hidden",
  }}>
    <Image source={require("../assets/diagram-hatch.png")} resizeMode="repeat" style={{
      position: "absolute", top: 0, left: 0, width: "100%", height: "100%", tintColor: c.line,
    }} />
    {sheet.pieces.map((part, i) => <View key={i} style={{
      position: "absolute", left: proportion(part.x, sheet.length), top: proportion(part.y, sheet.width),
      width: proportion(part.length, sheet.length), height: proportion(part.width, sheet.width),
      backgroundColor: c.soft, borderColor: c.accent, borderWidth: 1, justifyContent: "center", alignItems: "center", overflow: "hidden",
    }}>
      {!compact && part.length > sheet.length * 0.055 && part.width > sheet.width * 0.055
        ? <Text allowFontScaling={false} style={{ color: c.ink, fontSize: 11, fontWeight: "700" }}>{i + 1}</Text> : null}
    </View>)}
    {sheet.cuts.map((step, i) => {
      const vertical = step.axis === "length";
      const position = vertical ? {
        left: proportion(step.at, sheet.length), top: proportion(step.from, sheet.width),
        height: proportion(step.to - step.from, sheet.width), width: 1,
      } : {
        top: proportion(step.at, sheet.width), left: proportion(step.from, sheet.length),
        width: proportion(step.to - step.from, sheet.length), height: 1,
      };
      return <View key={i} style={{ position: "absolute", backgroundColor: c.accent, ...position }}>
        <View style={{
          position: "absolute", top: vertical ? "50%" : -8, left: vertical ? -8 : "50%",
          width: 17, height: 17, borderRadius: 9, borderWidth: 1, borderColor: c.accent,
          backgroundColor: c.paper, alignItems: "center", justifyContent: "center",
          transform: vertical ? [{ translateY: -8 }] : [{ translateX: -8 }],
        }}>
          <Text allowFontScaling={false} style={{ color: c.ink, fontSize: 10, fontWeight: "700" }}>{i + 1}</Text>
        </View>
      </View>;
    })}
  </View>;
}

export function PlanSummary({ plan, unit, t }: { plan: CutPlan; unit: Unit; t: Translate }) {
  return <>
    <Card>
      <Copy tone="label">{t("new-sheets")}</Copy>
      <Copy tone="metric">{plan.newSheets}</Copy>
      <Copy tone="muted">{t("reused", { count: plan.sheets.filter(sheet => sheet.revision !== undefined).length })}</Copy>
    </Card>
    {plan.sheets.map(sheet => <Card key={sheet.stockId}>
      <Copy tone="section">{sheet.location ?? t("new-stock")}</Copy>
      <Copy tone="muted">{displaySize(sheet.length, sheet.width, unit)}</Copy>
      <Diagram sheet={sheet} t={t} />
      {sheet.pieces.map((part, index) => <Copy key={index}>{index + 1}. {part.name} · {displaySize(part.length, part.width, unit)}</Copy>)}
      {sheet.cuts.length ? <Copy tone="label">{t("cut-order")}</Copy> : null}
      {sheet.cuts.map((cut, index) => <Copy key={index}>{index + 1}. {t(cut.axis)} {formatMeasure(cut.at, unit)} {t(unit)} · {formatMeasure(cut.from, unit)}–{formatMeasure(cut.to, unit)} {t(unit)}</Copy>)}
    </Card>)}
  </>;
}

export function ResizeScreen({ job, input, apply, t }: {
  job: Job; input: CutInput; apply: (axis: Axis, id: string, value: number, plan: CutPlan) => void; t: Translate;
}) {
  const eligible = input.parts.filter(part => part.quantity === 1);
  const [partId, setPartId] = useState(eligible[0]?.id ?? "");
  const [axis, setAxis] = useState<Axis>("length");
  const [minimum, setMinimum] = useState(job.demo ? formatMeasure(6_700_000, job.draft.unit) : "");
  const [searched, setSearched] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const [alternative, setAlternative] = useState<ReturnType<typeof findResize>>(null);
  const part = eligible.find(item => item.id === partId);
  const unit = job.draft.unit;
  function reset() { setSearched(false); setInvalid(false); setAlternative(null); }
  function search() {
    const value = dimension(minimum, unit);
    const valid = Boolean(value && part && value < part[axis]);
    setInvalid(!valid);
    if (!valid || !value) return;
    setAlternative(findResize(input, { partId, axis, minimum: value }, job.plan));
    setSearched(true);
  }
  return <>
    {!eligible.length ? <Copy tone="muted">{t("single-part")}</Copy> : <Card>
      <Copy tone="label">{t("part")}</Copy>
      <View style={ui.row}>{eligible.map(item => <Action key={item.id} label={item.name} selected={partId === item.id} onPress={() => { setPartId(item.id); reset(); }} />)}</View>
      <Choice items={["length", "width"]} value={axis} choose={next => { setAxis(next); reset(); }} t={t} />
      {part ? <Copy tone="muted">{t("original")} · {formatMeasure(part[axis], unit)} {t(unit)}</Copy> : null}
      <Field label={`${t("minimum")} (${t(unit)})`} value={minimum} change={value => { setMinimum(value); reset(); }} issue={invalid} testID="resize-minimum" />
      {invalid ? <Copy tone="error">{t("invalid-minimum")}</Copy> : null}
      {!alternative ? <Action variant="primary" label={t("find-alternative")} onPress={search} testID="find-alternative" /> : null}
    </Card>}
    {searched && !alternative ? <Copy tone="muted">{t("no-alternative")}</Copy> : null}
    {alternative && part ? <>
      <View style={ui.row}>
        <View style={ui.grow}><Card>
          <Copy tone="label">{t("original")}</Copy>
          <Copy tone="metric">{job.plan?.newSheets}</Copy>
          <Copy tone="muted">{t("new-sheets")}</Copy>
          <Copy>{formatMeasure(part[axis], unit)} {t(unit)}</Copy>
          {job.plan?.sheets.find(sheet => sheet.pieces.some(piece => piece.partId === part.id)) ?
            <Diagram sheet={job.plan.sheets.find(sheet => sheet.pieces.some(piece => piece.partId === part.id))!} t={t} compact /> : null}
        </Card></View>
        <View style={ui.grow}><Card selected>
          <Copy tone="label">{t("alternative")}</Copy>
          <Copy tone="metric">{alternative.plan.newSheets}</Copy>
          <Copy tone="muted">{t("new-sheets")}</Copy>
          <Copy>{formatMeasure(alternative.measure, unit)} {t(unit)}</Copy>
          {alternative.plan.sheets.filter(sheet => sheet.pieces.some(piece => piece.partId === part.id)).map(sheet =>
            <View key={sheet.stockId} style={ui.stack}><Diagram sheet={sheet} t={t} compact /><Copy>{sheet.location}</Copy></View>)}
        </Card></View>
      </View>
      <Action variant="primary" label={t("apply-alternative")} testID="apply-alternative" onPress={() => apply(axis, partId, alternative.measure, alternative.plan)} />
    </> : null}
  </>;
}

export function FinishScreen({ job, t, finish, busy }: {
  job: Job; t: Translate; finish: (selection: Completion["keep"]) => void; busy: boolean;
}) {
  const [saved, setSaved] = useState<Completion["keep"]>([]);
  const matching = (sheetId: string, index: number) => saved.find(row => row.sheetId === sheetId && row.index === index);
  function toggle(sheet: SheetPlan, index: number) {
    setSaved(previous => matching(sheet.stockId, index)
      ? previous.filter(row => row.sheetId !== sheet.stockId || row.index !== index)
      : [...previous, { sheetId: sheet.stockId, index, location: sheet.location ?? "" }]);
  }
  return <>
    {job.demo ? <Copy tone="muted">{t("sample-notice")}</Copy> : null}
    {job.plan?.sheets.map(sheet => <Card key={sheet.stockId}>
      <Copy tone="section">{sheet.location ?? t("new-stock")}</Copy>
      <Copy tone="muted">{displaySize(sheet.length, sheet.width, job.draft.unit)}</Copy>
      {sheet.location ? <Copy>{t("consume-offcut")}</Copy> : null}
      {sheet.leftovers.map((rect, index) => {
        const selected = matching(sheet.stockId, index);
        return <View key={index} style={ui.stack}>
          <Action label={`${t("keep")} · ${displaySize(rect.length, rect.width, job.draft.unit)}`}
            onPress={() => toggle(sheet, index)} selected={Boolean(selected)} />
          {selected ? <Field label={t("location")} value={selected.location} change={location => setSaved(previous =>
            previous.map(row => row.sheetId === sheet.stockId && row.index === index ? { ...row, location } : row))} /> : null}
        </View>;
      })}
    </Card>)}
    <Action variant="primary" label={t("finish")} testID="commit-completion" disabled={busy || saved.some(row => !row.location.trim())}
      onPress={() => finish(saved)} />
  </>;
}

export function OffcutRow({ offcut, t, open }: { offcut: Offcut; t: Translate; open: () => void }) {
  return <Card>
    <Copy tone="section">{offcut.location}</Copy>
    <Copy>{displaySize(offcut.length, offcut.width, "mm")} · {formatMeasure(offcut.thickness, "mm")} mm · {t(offcut.material)}</Copy>
    <Action label={t("edit")} onPress={open} />
  </Card>;
}
