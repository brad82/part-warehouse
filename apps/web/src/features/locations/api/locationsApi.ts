import type {
  Location,
  LocationCreate,
  LocationDetail,
  LocationUpdate,
  PutAwayResult,
} from "@parts-warehouse/shared";
import { baseApi } from "@shared/api/baseApi";

/** Storage locations, and putting parts away into them. */
export const locationsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    listLocations: build.query<Location[], void>({
      query: () => "/locations",
      providesTags: ["Location"],
    }),
    getLocation: build.query<LocationDetail, string>({
      query: (id) => `/locations/${id}`,
      providesTags: (_r, _e, id) => [{ type: "Location", id }],
    }),
    createLocation: build.mutation<Location, LocationCreate>({
      query: (body) => ({ url: "/locations", method: "POST", body }),
      invalidatesTags: ["Location"],
    }),
    updateLocation: build.mutation<Location, { id: string; update: LocationUpdate }>({
      query: ({ id, update }) => ({
        url: `/locations/${id}`,
        method: "PATCH",
        body: update,
      }),
      // Parts show their location's name.
      invalidatesTags: ["Location", "Part"],
    }),
    deleteLocation: build.mutation<void, string>({
      query: (id) => ({ url: `/locations/${id}`, method: "DELETE" }),
      invalidatesTags: ["Location"],
    }),
    /** Moves a part into a location. */
    putAway: build.mutation<PutAwayResult, { id: string; code: string }>({
      query: ({ id, code }) => ({
        url: `/locations/${id}/parts`,
        method: "POST",
        body: { code },
      }),
      invalidatesTags: (_r, _e, { code }) => [
        "Location",
        "Part",
        { type: "Part", id: code },
      ],
    }),
  }),
});

export const {
  useListLocationsQuery,
  useGetLocationQuery,
  useLazyGetLocationQuery,
  useCreateLocationMutation,
  useUpdateLocationMutation,
  useDeleteLocationMutation,
  usePutAwayMutation,
} = locationsApi;
