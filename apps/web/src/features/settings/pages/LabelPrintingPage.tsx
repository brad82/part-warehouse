import type { ComponentProps } from "react";
import { Alert, Box } from "@mui/material";
import type { LabelTemplate } from "@parts-warehouse/shared";
import { LabelPrinterCard } from "../components/LabelPrinterCard";
import { LabelTemplatesCard } from "../components/LabelTemplatesCard";

type Props = Omit<ComponentProps<typeof LabelPrinterCard>, "loading"> & {
  printersLoading: boolean;
  templates: LabelTemplate[];
  templatesLoading: boolean;
  error: string | null;
  onEditTemplate: (id: string) => void;
};

const pageStyles = {
  sections: {
    display: "grid",
    gap: 3,
    // The printer card at its old 560px; the table takes the rest.
    gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "560px minmax(0, 1fr)" },
    alignItems: "start",
  },
};

/** The label printer, beside the label templates. */
export function LabelPrintingPage({
  printersLoading,
  templates,
  templatesLoading,
  error,
  onEditTemplate,
  ...printer
}: Props) {
  return (
    <Box>
      {error ? (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      ) : null}
      <Box sx={pageStyles.sections}>
        <LabelPrinterCard {...printer} loading={printersLoading} />
        <LabelTemplatesCard
          templates={templates}
          loading={templatesLoading}
          onEdit={onEditTemplate}
        />
      </Box>
    </Box>
  );
}
