import { useNavigate } from "react-router-dom";
import { useListLabelTemplatesQuery } from "@features/labels";
import { errorMessage } from "@shared/api/errors";
import { unwrap } from "@shared/api/unwrap";
import {
  useGetLabelPrinterQuery,
  useListPrintersQuery,
  useSetLabelPrinterMutation,
} from "../api/settingsApi";
import { LabelPrintingPage } from "./LabelPrintingPage";

const EMPTY: never[] = [];

/** Settings → Label printing. Feeds LabelPrintingPage from RTK Query. */
export function LabelPrintingContainer() {
  const navigate = useNavigate();
  const printers = useListPrintersQuery();
  const labelPrinter = useGetLabelPrinterQuery();
  const [setLabelPrinter] = useSetLabelPrinterMutation();
  const templates = useListLabelTemplatesQuery();

  return (
    <LabelPrintingPage
      printers={printers.data ?? EMPTY}
      labelPrinter={labelPrinter.data?.printer ?? null}
      printersLoading={printers.isFetching || labelPrinter.isLoading}
      templates={templates.data ?? EMPTY}
      templatesLoading={templates.isLoading}
      error={
        errorMessage(printers.error, "Couldn't list the server's printers.") ??
        errorMessage(labelPrinter.error, "Couldn't load the label printer.") ??
        errorMessage(templates.error, "Couldn't load label templates.")
      }
      onSelectLabelPrinter={(printer) =>
        unwrap(setLabelPrinter({ printer }), "Couldn't save the label printer.")
      }
      onRefresh={() => void printers.refetch()}
      onEditTemplate={(id) => navigate(`/settings/label-templates/${encodeURIComponent(id)}`)}
    />
  );
}
