import { useState } from "react";
import {
  Alert,
  Box,
  Breadcrumbs,
  Button,
  LinearProgress,
  Link,
  List,
  ListItemButton,
  ListItemText,
  Paper,
  Typography,
} from "@mui/material";
import { Printer } from "lucide-react";
import { Link as RouterLink, useParams } from "react-router-dom";
import { LabelDialog } from "@features/labels";
import { errorMessage } from "@shared/api/errors";
import { useGetLocationQuery } from "../api/locationsApi";

const detailStyles = {
  root: { flex: 1, minWidth: 0, overflow: "auto", p: { xs: 2, md: 3 } },
  card: { p: 2.5, maxWidth: 880 },
  head: { display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap", mb: 1 },
  mono: { fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" },
};

/** /locations/:id: one location and the parts kept in it. */
export function LocationDetailContainer() {
  const { id = "" } = useParams();
  const location = useGetLocationQuery(id);
  const [printing, setPrinting] = useState(false);
  const loc = location.data;

  return (
    <Box sx={detailStyles.root}>
      <Breadcrumbs sx={{ mb: 2 }}>
        <Link component={RouterLink} to="/locations">
          Locations
        </Link>
        <Typography sx={detailStyles.mono}>{id}</Typography>
      </Breadcrumbs>
      {location.isLoading ? <LinearProgress /> : null}
      {location.error ? (
        <Alert severity="error">
          {errorMessage(location.error, "Couldn't load the location.")}
        </Alert>
      ) : null}
      {loc ? (
        <Paper variant="outlined" sx={detailStyles.card}>
          <Box sx={detailStyles.head}>
            <Box sx={{ flexGrow: 1 }}>
              <Typography variant="h3">{loc.name}</Typography>
              <Typography color="text.secondary" sx={detailStyles.mono}>
                {loc.id}
              </Typography>
            </Box>
            <Button
              variant="outlined"
              startIcon={<Printer size={16} />}
              onClick={() => setPrinting(true)}
            >
              Print label
            </Button>
          </Box>
          {loc.notes ? (
            <Typography variant="body2" sx={{ mb: 1 }}>
              {loc.notes}
            </Typography>
          ) : null}
          <Typography variant="subtitle2" sx={{ mt: 2 }}>
            {loc.parts.length} part{loc.parts.length === 1 ? "" : "s"} here
          </Typography>
          {loc.parts.length === 0 ? (
            <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>
              Scan this location's label, then parts, to put them away here.
            </Typography>
          ) : (
            <List dense disablePadding>
              {loc.parts.map((p) => (
                <ListItemButton
                  key={p.code}
                  component={RouterLink}
                  to={`/viewer/${p.code}`}
                >
                  <ListItemText
                    primary={p.name}
                    secondary={`${p.code} · ${p.onHand} on hand`}
                  />
                </ListItemButton>
              ))}
            </List>
          )}
          {printing ? (
            <LabelDialog
              open
              items={[{ code: loc.id, name: loc.name, notes: loc.notes }]}
              onClose={() => setPrinting(false)}
            />
          ) : null}
        </Paper>
      ) : null}
    </Box>
  );
}
