import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  TextField,
} from "@mui/material";

type Props = {
  /** Creates the named locations in order. */
  onSave: (names: string[]) => Promise<void>;
  onClose: () => void;
};

/** "Box {n}" from 1 to 20 → Box 1 … Box 20. */
export function patternNames(pattern: string, from: number, to: number): string[] {
  const names: string[] = [];
  for (let n = from; n <= to; n++) names.push(pattern.replaceAll("{n}", String(n)));
  return names;
}

const MAX = 200;

/** Adds a numbered run of locations, e.g. Box 1 to Box 20. */
export function AddSeveralDialog({ onSave, onClose }: Props) {
  const [pattern, setPattern] = useState("Box {n}");
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(10);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const count = to - from + 1;
  const valid = pattern.includes("{n}") && count >= 1 && count <= MAX;
  const names = valid ? patternNames(pattern, from, to) : [];

  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Add several locations</DialogTitle>
      <Box
        component="form"
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          if (!valid) return;
          setBusy(true);
          try {
            await onSave(names);
            onClose();
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <DialogContent>
          {error ? (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          ) : null}
          <TextField
            autoFocus
            fullWidth
            size="small"
            label="Name"
            helperText="{n} becomes the number"
            error={!pattern.includes("{n}")}
            value={pattern}
            onChange={(e) => setPattern(e.target.value)}
            sx={{ mt: 1 }}
          />
          <Box sx={{ display: "flex", gap: 2, mt: 2 }}>
            <TextField
              size="small"
              type="number"
              label="From"
              value={from}
              onChange={(e) => setFrom(Math.max(0, Number(e.target.value) || 0))}
            />
            <TextField
              size="small"
              type="number"
              label="To"
              value={to}
              onChange={(e) => setTo(Math.max(0, Number(e.target.value) || 0))}
            />
          </Box>
          <DialogContentText variant="body2" sx={{ mt: 2 }}>
            {valid
              ? `${count} location${count === 1 ? "" : "s"}: ${names[0]}${count > 1 ? ` … ${names[count - 1]}` : ""}`
              : `Between 1 and ${MAX} locations, with {n} in the name.`}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button variant="text" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={!valid} loading={busy}>
            Add {valid ? count : ""}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
