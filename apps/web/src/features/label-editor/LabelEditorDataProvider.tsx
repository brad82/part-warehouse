import { createContext, useContext, useEffect, type ReactNode } from "react";
import { useDispatch, useSelect } from "@wordpress/data";
import type {
  LabelData,
  LabelTemplate,
  LabelTemplateInput,
  Part,
  Printer,
} from "@parts-warehouse/shared";
import type { FieldOption } from "./model/CanvasContext";
import { SAMPLE_LOCATION } from "./model/fields";
import { store } from "./store";

type Data = {
  parts: Part[];
  /** Part fields then attribute keys, for `{field}` tokens and QR payloads. */
  fields: FieldOption[];
  /** The API machine's printers, for a template's own printer. */
  printers: Printer[];
  /** Settings' label printer, used when a template names none; null: the browser prints. */
  defaultPrinter: string | null;
  /** Leaves the editor (unsaved-changes check is the caller's). */
  onExit: () => void;
  /** Template storage (the API). Each rejects with a readable Error. */
  persist: TemplatePersistence;
};

export type TemplatePersistence = {
  create: (template: LabelTemplateInput) => Promise<LabelTemplate>;
  update: (id: string, template: LabelTemplateInput) => Promise<LabelTemplate>;
  remove: (id: string) => Promise<void>;
};

const DataContext = createContext<Data | null>(null);

/**
 * Server data, template storage and navigation for the editor, from
 * LabelEditorContainer.
 * Editor state itself lives in the `store`; this is only what it can't own.
 * Also picks the first part as the sample once parts arrive.
 */
export function LabelEditorDataProvider({
  children,
  ...data
}: Data & { children: ReactNode }) {
  const partCode = useSelect(
    (select) => select(store).getSample().partCode,
    [],
  );
  const { selectSamplePart } = useDispatch(store);
  const first = data.parts[0]?.code;
  useEffect(() => {
    if (!partCode && first) void selectSamplePart(first);
  }, [partCode, first, selectSamplePart]);

  return <DataContext.Provider value={data}>{children}</DataContext.Provider>;
}

export function useLabelEditorData(): Data {
  const data = useContext(DataContext);
  if (!data)
    throw new Error(
      "Label editor hooks must be used within LabelEditorDataProvider",
    );
  return data;
}

/**
 * The sample part's record, if parts have loaded; a sample location for a
 * location template.
 */
export function useSamplePart(): LabelData | null {
  const { parts } = useLabelEditorData();
  const { partCode, subject } = useSelect(
    (select) => ({
      partCode: select(store).getSample().partCode,
      subject: select(store).getMeta().subject,
    }),
    [],
  );
  if (subject === "location") return SAMPLE_LOCATION;
  return parts.find((p) => p.code === partCode) ?? null;
}
