import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  IconButton,
  Link,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import { ListPlus, Pencil, Plus, Printer, Trash2 } from "lucide-react";
import { Link as RouterLink } from "react-router-dom";
import type { Location, LocationCreate } from "@parts-warehouse/shared";
import { ConfirmDialog } from "@shared/components/ConfirmDialog";
import { LabelDialog } from "@features/labels";
import { AddSeveralDialog } from "../components/AddSeveralDialog";
import { LocationDialog } from "../components/LocationDialog";

type Props = {
  locations: Location[];
  loading: boolean;
  error: string | null;
  /** id null = create. Rejects with a readable message. */
  onSave: (id: string | null, input: LocationCreate) => Promise<void>;
  onAddSeveral: (names: string[]) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
};

type Dialog =
  | { kind: "edit"; location: Location | null }
  | { kind: "several" }
  | { kind: "delete"; location: Location }
  | { kind: "print"; locations: Location[] };

const pageStyles = {
  root: { flex: 1, minWidth: 0, overflow: "auto", p: { xs: 2, md: 3 } },
  card: { p: 2.5, maxWidth: 880 },
  head: {
    display: "flex",
    alignItems: "center",
    gap: 1,
    flexWrap: "wrap",
    mb: 1,
  },
  spacer: { flexGrow: 1 },
  mono: { fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" },
};

const labelData = (l: Location) => ({ code: l.id, name: l.name, notes: l.notes });

/** Every storage location in the project, with printing and editing. */
export function LocationsPage({
  locations,
  loading,
  error,
  onSave,
  onAddSeveral,
  onDelete,
}: Props) {
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const close = () => setDialog(null);
  const allSelected = locations.length > 0 && selected.size === locations.length;
  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <Box sx={pageStyles.root}>
      {error ? (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      ) : null}
      <Paper variant="outlined" sx={pageStyles.card}>
        <Box sx={pageStyles.head}>
          <Typography variant="h3">Locations</Typography>
          <Box sx={pageStyles.spacer} />
          <Button
            size="small"
            variant="outlined"
            startIcon={<Printer size={16} />}
            disabled={selected.size === 0}
            onClick={() =>
              setDialog({
                kind: "print",
                locations: locations.filter((l) => selected.has(l.id)),
              })
            }
          >
            Print {selected.size || ""} label{selected.size === 1 ? "" : "s"}
          </Button>
          <Button
            size="small"
            variant="outlined"
            startIcon={<ListPlus size={16} />}
            onClick={() => setDialog({ kind: "several" })}
          >
            Add several
          </Button>
          <Button
            size="small"
            startIcon={<Plus size={16} />}
            onClick={() => setDialog({ kind: "edit", location: null })}
          >
            Add
          </Button>
        </Box>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          Where parts are kept. Print a label for each one; scanning it, then
          parts, puts those parts away there.
        </Typography>
        {!loading && locations.length === 0 ? (
          <Typography color="text.secondary" sx={{ py: 2 }}>
            No locations yet.
          </Typography>
        ) : (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell padding="checkbox">
                  <Checkbox
                    size="small"
                    aria-label="Select all"
                    checked={allSelected}
                    indeterminate={selected.size > 0 && !allSelected}
                    onChange={() =>
                      setSelected(
                        allSelected ? new Set() : new Set(locations.map((l) => l.id)),
                      )
                    }
                  />
                </TableCell>
                <TableCell>ID</TableCell>
                <TableCell>Name</TableCell>
                <TableCell align="right">Parts</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {locations.map((l) => (
                <TableRow key={l.id} hover selected={selected.has(l.id)}>
                  <TableCell padding="checkbox">
                    <Checkbox
                      size="small"
                      aria-label={`Select ${l.id}`}
                      checked={selected.has(l.id)}
                      onChange={() => toggle(l.id)}
                    />
                  </TableCell>
                  <TableCell sx={pageStyles.mono}>
                    <Link component={RouterLink} to={`/locations/${l.id}`}>
                      {l.id}
                    </Link>
                  </TableCell>
                  <TableCell>
                    {l.name}
                    {l.notes ? (
                      <Typography variant="caption" color="text.secondary" component="div">
                        {l.notes}
                      </Typography>
                    ) : null}
                  </TableCell>
                  <TableCell align="right">{l.partCount}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                    <IconButton
                      size="small"
                      aria-label={`Print label for ${l.id}`}
                      onClick={() => setDialog({ kind: "print", locations: [l] })}
                    >
                      <Printer size={16} />
                    </IconButton>
                    <IconButton
                      size="small"
                      aria-label={`Edit ${l.id}`}
                      onClick={() => setDialog({ kind: "edit", location: l })}
                    >
                      <Pencil size={16} />
                    </IconButton>
                    <IconButton
                      size="small"
                      aria-label={`Delete ${l.id}`}
                      onClick={() => setDialog({ kind: "delete", location: l })}
                    >
                      <Trash2 size={16} />
                    </IconButton>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Paper>

      {dialog?.kind === "edit" ? (
        <LocationDialog
          location={dialog.location}
          onSave={(input) => onSave(dialog.location?.id ?? null, input)}
          onClose={close}
        />
      ) : null}
      {dialog?.kind === "several" ? (
        <AddSeveralDialog onSave={onAddSeveral} onClose={close} />
      ) : null}
      {dialog?.kind === "delete" ? (
        <ConfirmDialog
          title={`Delete ${dialog.location.id}?`}
          message={`${dialog.location.name} goes, and its ID isn't reused. Labels already printed for it stop working.`}
          confirmLabel="Delete"
          onConfirm={() => onDelete(dialog.location.id)}
          onClose={close}
        />
      ) : null}
      {dialog?.kind === "print" ? (
        <LabelDialog open items={dialog.locations.map(labelData)} onClose={close} />
      ) : null}
    </Box>
  );
}
