import { useState } from "react";
import {
  Alert,
  Autocomplete,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
} from "@mui/material";
import { MapPin } from "lucide-react";
import { useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import type { Location, Part } from "@parts-warehouse/shared";
import { useUpdatePartMutation } from "@shared/api/catalogApi";
import { unwrap } from "@shared/api/unwrap";
import { locationsApi, useListLocationsQuery } from "../api/locationsApi";

const EMPTY: never[] = [];

/**
 * Where a part is kept, as a chip that opens its location; "Set location"
 * when it has none. Changing it picks from the project's locations.
 */
export function LocationField({ part }: { part: Part }) {
  const [editing, setEditing] = useState(false);
  const navigate = useNavigate();
  return (
    <>
      {part.locationId ? (
        <Chip
          size="small"
          variant="outlined"
          icon={<MapPin size={14} />}
          label={`${part.locationName} · ${part.locationId}`}
          onClick={() => navigate(`/locations/${part.locationId}`)}
          onDelete={() => setEditing(true)}
          deleteIcon={<span aria-label="Change location">Change</span>}
          sx={{ "& .MuiChip-deleteIcon": { fontSize: "0.75rem", width: "auto", px: 0.5 } }}
        />
      ) : (
        <Chip
          size="small"
          variant="outlined"
          icon={<MapPin size={14} />}
          label="Set location"
          onClick={() => setEditing(true)}
        />
      )}
      {editing ? <LocationPickerDialog part={part} onClose={() => setEditing(false)} /> : null}
    </>
  );
}

function LocationPickerDialog({ part, onClose }: { part: Part; onClose: () => void }) {
  const locations = useListLocationsQuery();
  const options = locations.data ?? EMPTY;
  const [value, setValue] = useState<Location | null>(
    options.find((l) => l.id === part.locationId) ?? null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updatePart] = useUpdatePartMutation();
  const dispatch = useDispatch();

  const save = async (locationId: string | null) => {
    setBusy(true);
    try {
      await unwrap(
        updatePart({ code: part.code, update: { locationId } }),
        "Couldn't set the location.",
      );
      // Part counts per location changed.
      dispatch(locationsApi.util.invalidateTags(["Location"]));
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Location · {part.code}</DialogTitle>
      <DialogContent>
        {error ? (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        ) : null}
        <Autocomplete
          options={options}
          loading={locations.isLoading}
          value={value ?? options.find((l) => l.id === part.locationId) ?? null}
          onChange={(_e, v) => setValue(v)}
          getOptionLabel={(l) => `${l.name} · ${l.id}`}
          isOptionEqualToValue={(a, b) => a.id === b.id}
          renderInput={(params) => (
            <TextField {...params} autoFocus size="small" label="Location" sx={{ mt: 1 }} />
          )}
          noOptionsText="No locations. Add them under Locations."
        />
      </DialogContent>
      <DialogActions>
        {part.locationId ? (
          <Button variant="text" color="error" onClick={() => save(null)} disabled={busy}>
            Clear
          </Button>
        ) : null}
        <Button variant="text" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={() => value && save(value.id)} disabled={!value} loading={busy}>
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
}
