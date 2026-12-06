import { Box, Paper, Tooltip, Typography } from "@mui/material";
import { DataGrid, GridActionsCellItem, type GridColDef } from "@mui/x-data-grid";
import { Lock, Pencil } from "lucide-react";
import type { LabelTemplate } from "@parts-warehouse/shared";

type Props = {
  templates: LabelTemplate[];
  loading: boolean;
  /** Opens the template in the label editor. */
  onEdit: (id: string) => void;
};

const cardStyles = {
  card: { p: 2.5 },
  cardHead: { display: "flex", alignItems: "center", justifyContent: "space-between", mb: 1 },
};

/** The stored label templates; editing opens the label editor. */
export function LabelTemplatesCard({ templates, loading, onEdit }: Props) {
  const columns: GridColDef<LabelTemplate>[] = [
    {
      field: "name",
      headerName: "Name",
      flex: 1,
      minWidth: 160,
      renderCell: ({ row }) => (
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, height: "100%" }}>
          {row.name}
          {row.builtin ? (
            <Tooltip title="Built in: can be edited, not deleted">
              <Lock size={14} />
            </Tooltip>
          ) : null}
        </Box>
      ),
    },
    {
      field: "dimensions",
      headerName: "Dimensions",
      width: 140,
      valueGetter: (_v, row) => `${row.widthMm} × ${row.heightMm} mm`,
    },
    {
      field: "rotation",
      headerName: "Rotation",
      width: 100,
      valueGetter: (_v, row) => `${row.rotation ?? 0}°`,
    },
    {
      field: "printer",
      headerName: "Printer",
      flex: 1,
      minWidth: 140,
      renderCell: ({ row }) =>
        row.printer ?? (
          <Typography component="span" variant="body2" color="text.secondary">
            Default
          </Typography>
        ),
    },
    {
      field: "actions",
      type: "actions",
      width: 60,
      getActions: ({ row }) => [
        <GridActionsCellItem
          key="edit"
          icon={<Pencil size={16} />}
          label={`Edit ${row.name}`}
          onClick={() => onEdit(row.id)}
        />,
      ],
    },
  ];

  return (
    <Paper variant="outlined" sx={cardStyles.card}>
      <Box sx={cardStyles.cardHead}>
        <Typography variant="h3">Configured labels</Typography>
      </Box>
      <DataGrid
        rows={templates}
        columns={columns}
        loading={loading}
        density="compact"
        autoHeight
        hideFooter
        disableRowSelectionOnClick
      />
    </Paper>
  );
}
