import { useState } from "react";
import { Alert, Box, Button } from "@mui/material";
import { alpha, type Theme } from "@mui/material/styles";
import { ScanLine } from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { Location } from "@parts-warehouse/shared";
import { useLazyGetPartQuery } from "@shared/api/catalogApi";
import { errorMessage } from "@shared/api/errors";
import { useLazyGetLocationQuery, usePutAwayMutation } from "@features/locations";
import { ScanDialog } from "./ScanDialog";

const scanStyles = {
  button: {
    height: 36,
    borderRadius: "8px",
    fontWeight: 600,
    textTransform: "none",
    whiteSpace: "nowrap",
    // contrastText is white on the light-mode bar and dark on the dark-mode one.
    borderColor: (t: Theme) => alpha(t.palette.primary.contrastText, 0.6),
    "&:hover": {
      borderColor: (t: Theme) => t.palette.primary.contrastText,
      bgcolor: (t: Theme) => alpha(t.palette.primary.contrastText, 0.12),
    },
    // Icon only on phones.
    minWidth: { xs: 40, sm: 64 },
    px: { xs: 1, sm: 2 },
    "& .MuiButton-startIcon": { mr: { xs: 0, sm: 1 }, ml: { xs: 0, sm: -0.5 } },
  },
  label: { display: { xs: "none", sm: "inline" } },
};

/**
 * App-bar entry point. Owns the dialog's open state and lookups.
 *
 * A part scan opens the part. A location scan starts putting away: every
 * part scanned after it moves into that location, until another location
 * is scanned or Stop is pressed.
 */
export function ScanButton() {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<Location | null>(null);
  const [moved, setMoved] = useState<string | null>(null);
  const navigate = useNavigate();
  const [getPart] = useLazyGetPartQuery();
  const [getLocation] = useLazyGetLocationQuery();
  const [putAway] = usePutAwayMutation();

  const close = () => {
    setOpen(false);
    setTarget(null);
    setMoved(null);
  };

  const status = target ? (
    <Alert
      severity="info"
      sx={{ mb: 2 }}
      action={
        <Button color="inherit" size="small" onClick={() => setTarget(null)}>
          Stop
        </Button>
      }
    >
      Putting away into <strong>{target.name}</strong> ({target.id}). Scan parts
      to move them here.
      {moved ? <Box sx={{ mt: 0.5 }}>{moved}</Box> : null}
    </Alert>
  ) : null;

  return (
    <>
      <Button
        variant="outlined"
        color="inherit"
        aria-label="Scan label"
        startIcon={<ScanLine size={18} />}
        onClick={() => setOpen(true)}
        sx={scanStyles.button}
      >
        <Box component="span" sx={scanStyles.label}>
          Scan
        </Box>
      </Button>
      <ScanDialog
        open={open}
        onClose={close}
        title={target ? "Put away parts" : "Scan a label"}
        status={status}
        lookup={async ({ kind, code }) =>
          kind === "part"
            ? (await getPart(code)).isSuccess
            : (await getLocation(code)).isSuccess
        }
        onFound={async ({ kind, code }) => {
          if (kind === "location") {
            const location = (await getLocation(code, true)).data!;
            setTarget(location);
            setMoved(null);
            return;
          }
          if (!target) {
            close();
            navigate(`/viewer/${code}`);
            return;
          }
          const result = await putAway({ id: target.id, code });
          if ("error" in result) {
            throw new Error(errorMessage(result.error, `Couldn't move ${code}.`)!);
          }
          const { part, from } = result.data;
          setMoved(
            from?.id === target.id
              ? `${part.code} ${part.name} is already here.`
              : `Moved ${part.code} ${part.name}${from ? ` from ${from.name} (${from.id})` : ""}.`,
          );
        }}
      />
    </>
  );
}

