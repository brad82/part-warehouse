import { useMemo } from "react";
import {
  ComboboxControl,
  PanelBody,
  SelectControl,
  TextControl,
  ToggleControl,
} from "@wordpress/components";
import { useDispatch, useSelect } from "@wordpress/data";
import { renderLabelSvg } from "@parts-warehouse/labels";
import type { LabelRotation, LabelSubject } from "@parts-warehouse/shared";
import { Svg } from "@features/labels";
import { useLabelEditorData, useSamplePart } from "../LabelEditorDataProvider";
import { MmControl } from "../blocks/controls/MmControl";
import { FIELD_NAMES_PART } from "../model/fields";
import { store } from "../store";

const ROTATION_OPTIONS = [
  { value: "0", label: "None" },
  { value: "90", label: "90° clockwise" },
  { value: "270", label: "90° anticlockwise" },
];

/** Size and name of the label. */
function LabelSettings() {
  const meta = useSelect((select) => select(store).getMeta(), []);
  const { setMeta } = useDispatch(store);
  return (
    <PanelBody title="Label">
      <TextControl
        __next40pxDefaultSize
        __nextHasNoMarginBottom
        label="Name"
        value={meta.name}
        onChange={(name) => setMeta({ name })}
      />
      <div className="label-inspector__gap">
        <SelectControl
          __next40pxDefaultSize
          __nextHasNoMarginBottom
          label="Labels"
          help="Part labels print part fields; location labels print a location's ID, name and notes."
          value={meta.subject ?? "part"}
          options={[
            { value: "part", label: "Parts" },
            { value: "location", label: "Locations" },
          ]}
          onChange={(subject) =>
            setMeta({ subject: subject as LabelSubject })
          }
        />
      </div>
      <div className="label-inspector__grid label-inspector__gap">
        <MmControl
          label="Width (mm)"
          min={1}
          value={meta.widthMm}
          onChange={(widthMm) => widthMm > 0 && setMeta({ widthMm })}
        />
        <MmControl
          label="Height (mm)"
          min={1}
          value={meta.heightMm}
          onChange={(heightMm) => heightMm > 0 && setMeta({ heightMm })}
        />
      </div>
    </PanelBody>
  );
}

const DEFAULT = "";

/** Which printer the label goes to, and how it turns onto the page. */
function PrinterSettings() {
  const meta = useSelect((select) => select(store).getMeta(), []);
  const { setMeta } = useDispatch(store);
  const { printers, defaultPrinter } = useLabelEditorData();
  const printer = meta.printer ?? null;
  const printerOptions = [
    { value: DEFAULT, label: `Default (${defaultPrinter ?? "browser PDF"})` },
    ...printers.map((p) => ({ value: p.name, label: p.name })),
    // A saved printer the server can't see right now stays selectable.
    ...(printer && !printers.some((p) => p.name === printer)
      ? [{ value: printer, label: `${printer} (not found)` }]
      : []),
  ];
  return (
    <PanelBody title="Printer settings">
      <SelectControl
        __next40pxDefaultSize
        __nextHasNoMarginBottom
        label="Printer"
        help="Where this label prints. Pick the printer loaded with this label's stock, or leave it on the default label printer (Settings)."
        value={printer ?? DEFAULT}
        options={printerOptions}
        onChange={(value) => setMeta({ printer: value || null })}
      />
      <div className="label-inspector__gap">
        <SelectControl
          __next40pxDefaultSize
          __nextHasNoMarginBottom
          label="Print rotation"
          help="Turns the label onto the printer's page. Use 90° or 270° for a landscape label that feeds narrow edge first (Dymo 30252)."
          value={String(meta.rotation ?? 0)}
          options={ROTATION_OPTIONS}
          onChange={(value) =>
            setMeta({ rotation: Number(value) as LabelRotation })
          }
        />
      </div>
    </PanelBody>
  );
}

/** Which part the canvas shows, or its field names. */
function PreviewData() {
  const { parts } = useLabelEditorData();
  const sample = useSelect((select) => select(store).getSample(), []);
  const { selectSamplePart, setShowFields } = useDispatch(store);
  const options = useMemo(
    () => parts.map((p) => ({ value: p.code, label: `${p.code} · ${p.name}` })),
    [parts],
  );
  return (
    <PanelBody title="Preview data">
      <ComboboxControl
        __next40pxDefaultSize
        __nextHasNoMarginBottom
        label="Sample part"
        value={sample.partCode}
        onChange={(code) => code && selectSamplePart(code)}
        options={options}
      />
      <div className="label-inspector__gap">
        <ToggleControl
          __nextHasNoMarginBottom
          label="Show field names"
          help="Display {field} placeholders instead of the sample part's values."
          checked={sample.showFields}
          onChange={setShowFields}
        />
      </div>
    </PanelBody>
  );
}

/** The whole label through renderLabelSvg: exactly what prints. */
function PrintPreview() {
  const { template, render } = useSelect(
    (select) => ({
      template: select(store).getTemplate(),
      render: select(store).getSample().render,
    }),
    [],
  );
  const part = useSamplePart();
  const svg = useMemo(
    () => renderLabelSvg(template, part ?? FIELD_NAMES_PART, { render }),
    [template, part, render],
  );
  return (
    <PanelBody title="Print preview">
      <div className="label-editor__print-preview">
        <Svg
          svg={svg}
          sx={{
            width: `${template.widthMm}mm`,
            height: `${template.heightMm}mm`,
            maxWidth: "100%",
          }}
        />
      </div>
      <p className="label-editor__sidebar-hint">
        Exactly what prints, at actual size where it fits.
      </p>
    </PanelBody>
  );
}

/** Template tab: label settings, preview data, printer settings and the print preview. */
export function TemplatePanel() {
  const subject = useSelect((select) => select(store).getMeta().subject, []);
  return (
    <>
      <LabelSettings />
      {/* Location templates preview a sample location. */}
      {subject === "location" ? null : <PreviewData />}
      <PrinterSettings />
      <PrintPreview />
    </>
  );
}
