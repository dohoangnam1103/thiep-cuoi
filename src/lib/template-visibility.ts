import { cache } from "react";

import { completedTemplates, completedTemplateSlugs, hiddenTemplateSlugs } from "@/data/chungdoi";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export type TemplateVisibilityMap = Record<string, boolean>;

export const TEMPLATE_UNAVAILABLE_HREF = "/mau-thiep?templateUnavailable=1";
const DEFAULT_TEMPLATE_ID = "song-hy-red";

export const getTemplateVisibilityOverrides = cache(
  async (): Promise<TemplateVisibilityMap> => {
    const rows = await prisma.templateVisibility.findMany({
      select: { slug: true, isVisible: true },
    });

    return Object.fromEntries(
      rows.map((row) => [row.slug, row.isVisible]),
    );
  },
);

/** Public pages may render before the runtime database is available. */
export const getPublicTemplateVisibilityOverrides = cache(
  async (): Promise<TemplateVisibilityMap> => {
    try {
      return await getTemplateVisibilityOverrides();
    } catch {
      return {};
    }
  },
);

/** Missing overrides preserve the existing behavior: templates are visible. */
export function isTemplateVisible(
  visibility: TemplateVisibilityMap,
  slug: string,
): boolean {
  return visibility[slug] !== false;
}

export function isReleasedTemplate(slug: string): boolean {
  return completedTemplateSlugs.has(slug) && !hiddenTemplateSlugs.has(slug);
}

export function selectableTemplates(visibility: TemplateVisibilityMap) {
  return completedTemplates.filter(({ slug }) =>
    isReleasedTemplate(slug) && isTemplateVisible(visibility, slug),
  );
}

export const getSelectableTemplates = cache(async () =>
  selectableTemplates(await getTemplateVisibilityOverrides()),
);

export async function canSelectTemplate(
  db: Pick<Prisma.TransactionClient, "templateVisibility">,
  slug: string,
): Promise<boolean> {
  if (!isReleasedTemplate(slug)) return false;
  const override = await db.templateVisibility.findUnique({
    where: { slug },
    select: { isVisible: true },
  });
  return override?.isVisible !== false;
}

export async function resolveSelectableTemplateId(requested?: string): Promise<string | undefined> {
  if (requested) return await canSelectTemplate(prisma, requested) ? requested : undefined;
  const available = await getSelectableTemplates();
  return available.find(({ slug }) => slug === DEFAULT_TEMPLATE_ID)?.slug ?? available[0]?.slug;
}
