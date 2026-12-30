import { z } from "zod";

export const datasetSchema = z.object({
  id: z.string(),
  catalog_id: z.string(),
  name: z.string(),
  raw_columns: z.array(
    z.object({
      source_name: z.string(),
      physical_name: z.string(),
      pg_type: z.string(),
    }),
  ),
  work_columns: z.array(z.object({ name: z.string() })),
  created_by: z.string(),
  created_at: z.string().datetime(),
});

export type DatasetDto = z.infer<typeof datasetSchema>;

export type DatasetListItem = DatasetDto & { catalog_name: string };
