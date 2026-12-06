import { errorMessage } from "@shared/api/errors";
import { unwrap } from "@shared/api/unwrap";
import {
  useCreateLocationMutation,
  useDeleteLocationMutation,
  useListLocationsQuery,
  useUpdateLocationMutation,
} from "../api/locationsApi";
import { LocationsPage } from "./LocationsPage";

const EMPTY: never[] = [];

/** /locations. Feeds LocationsPage from RTK Query. */
export function LocationsContainer() {
  const locations = useListLocationsQuery();
  const [createLocation] = useCreateLocationMutation();
  const [updateLocation] = useUpdateLocationMutation();
  const [deleteLocation] = useDeleteLocationMutation();

  return (
    <LocationsPage
      locations={locations.data ?? EMPTY}
      loading={locations.isLoading}
      error={errorMessage(locations.error, "Couldn't load locations.")}
      onSave={(id, input) =>
        unwrap(
          id ? updateLocation({ id, update: input }) : createLocation(input),
          "Couldn't save the location.",
        )
      }
      onAddSeveral={async (names) => {
        // In order, so IDs run in the same order as the names.
        for (const name of names) {
          await unwrap(createLocation({ name }), `Couldn't add ${name}.`);
        }
      }}
      onDelete={(id) => unwrap(deleteLocation(id), "Couldn't delete the location.")}
    />
  );
}
