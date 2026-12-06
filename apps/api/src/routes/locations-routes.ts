import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import {
  locationCreateSchema,
  locationIdParamsSchema,
  locationPutAwaySchema,
  locationUpdateSchema,
  type LocationDetail,
  type PutAwayResult,
} from "@parts-warehouse/shared";
import type { LocationsRepository, PartsRepository } from "@parts-warehouse/db";

/** Storage locations, and putting parts away into them. */
export const locationsRoutes: FastifyPluginAsyncZod<{
  locations: LocationsRepository;
  repo: PartsRepository;
}> = async (app, { locations, repo }) => {
  app.get("/locations", async () => locations.list());

  app.get(
    "/locations/:id",
    { schema: { params: locationIdParamsSchema } },
    async (request, reply): Promise<LocationDetail> => {
      const location = locations.get(request.params.id);
      if (!location) return reply.notFound("Location not found");
      const parts = repo
        .listParts()
        .filter((p) => p.locationId === location.id);
      return { ...location, parts };
    },
  );

  app.post(
    "/locations",
    { schema: { body: locationCreateSchema } },
    async (request, reply) =>
      reply.code(201).send(locations.create(request.body)),
  );

  app.patch(
    "/locations/:id",
    { schema: { params: locationIdParamsSchema, body: locationUpdateSchema } },
    async (request, reply) =>
      locations.update(request.params.id, request.body) ??
      reply.notFound("Location not found"),
  );

  app.delete(
    "/locations/:id",
    { schema: { params: locationIdParamsSchema } },
    async (request, reply) =>
      locations.delete(request.params.id)
        ? reply.code(204).send()
        : reply.notFound("Location not found"),
  );

  /** Puts a part away here (e.g. scan the location, then the part). */
  app.post(
    "/locations/:id/parts",
    { schema: { params: locationIdParamsSchema, body: locationPutAwaySchema } },
    async (request, reply): Promise<PutAwayResult> => {
      const from = locations.putAway(request.params.id, request.body.code);
      if (from === undefined) return reply.notFound("Part not found");
      return { part: repo.getPart(request.body.code)!, from };
    },
  );
};
