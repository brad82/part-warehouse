import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import type { z } from "zod";
import { labelPageSize } from "@parts-warehouse/labels";
import {
  LOCATION_CODE_PATTERN,
  labelPrintRequestSchema,
  type LabelData,
  type LabelTemplate,
} from "@parts-warehouse/shared";
import type {
  LabelTemplatesRepository,
  LocationsRepository,
  PartsRepository,
  SettingsRepository,
} from "@parts-warehouse/db";
import { renderLabelsPdf } from "@parts-warehouse/label-pdf";
import type { PrintSystem } from "../lib/printers.js";

type Options = {
  repo: PartsRepository;
  locations: LocationsRepository;
  templates: LabelTemplatesRepository;
  /** Its label printer (none: the web app prints /labels/pdf itself). */
  settings: SettingsRepository;
  printSystem: PrintSystem;
};

// Room for the render the web app sends as a data URL.
const bodyLimit = 10 * 1024 * 1024;

/** Why labels couldn't be rendered. */
type Failure = { status: 400 | 404; message: string };

/**
 * Part and location labels as a PDF, one label per label-sized page: rendered here so
 * the server printer and browser printing get the same file.
 */
export const labelsRoutes: FastifyPluginAsyncZod<Options> = async (
  app,
  { repo, locations, templates, settings, printSystem },
) => {
  const failed = (
    reply: { notFound(m: string): unknown; badRequest(m: string): unknown },
    { status, message }: Failure,
  ) => (status === 404 ? reply.notFound(message) : reply.badRequest(message));

  const isLocation = (code: string) =>
    new RegExp(`^${LOCATION_CODE_PATTERN.source}$`).test(code);

  /** A part or location's label fields, or null when there's no such one. */
  const lookup = (code: string): LabelData | null => {
    if (!isLocation(code)) return repo.getPart(code);
    const location = locations.get(code);
    return location
      ? { code: location.id, name: location.name, notes: location.notes }
      : null;
  };

  /** The PDF of `copies` labels per code, or what's wrong (and its status). */
  const render = async (
    { code, codes, templateId, render }: z.output<typeof labelPrintRequestSchema>,
    copies: number,
  ): Promise<Failure | { pdf: Buffer; template: LabelTemplate }> => {
    const template = templates.get(templateId);
    if (!template) return { status: 404, message: "Template not found" };
    const items: LabelData[] = [];
    for (const c of codes ?? [code!]) {
      const subject = isLocation(c) ? "location" : "part";
      if (subject !== (template.subject ?? "part")) {
        return {
          status: 400,
          message: `"${template.name}" labels ${template.subject ?? "part"}s, not ${subject}s`,
        };
      }
      const item = lookup(c);
      if (!item) return { status: 404, message: `${c} not found` };
      for (let i = 0; i < copies; i++) items.push(item);
    }
    const { pdf } = await renderLabelsPdf(items, {
      template,
      // The render is the one part's picture; batches and locations go without.
      assets: () => ({ render: codes ? null : render }),
    });
    return { pdf, template };
  };

  app.post(
    "/labels/pdf",
    { bodyLimit, schema: { body: labelPrintRequestSchema } },
    async (request, reply) => {
      const out = await render(request.body, request.body.copies);
      if ("status" in out) return failed(reply, out);
      const name = request.body.codes ? "labels" : request.body.code;
      return reply
        .type("application/pdf")
        .header("Content-Disposition", `inline; filename="${name}.pdf"`)
        .send(out.pdf);
    },
  );

  app.post(
    "/labels/print",
    { bodyLimit, schema: { body: labelPrintRequestSchema } },
    async (request, reply) => {
      // One page per label: driverless queues (AirPrint/IPP Everywhere,
      // as macOS sets up a Dymo) pass the PDF through and ignore `lp -n`.
      const { copies } = request.body;
      const out = await render(request.body, copies);
      if ("status" in out) return failed(reply, out);
      // The template's own printer, else the default label printer.
      const printer = out.template.printer ?? settings.labelPrinter();
      if (!printer) return reply.conflict("No label printer configured");
      // The page size, so a rotated label matches its driver paper size.
      await printSystem.print(printer, out.pdf, {
        ...labelPageSize(out.template),
        copies: 1,
      });
      return { printer, copies };
    },
  );
};
