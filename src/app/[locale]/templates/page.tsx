import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { ChungDoiListing } from "@/components/chungdoi-listing";
import { RouteMessages } from "@/components/route-messages";
import { TemplateMobileThumbnailOverridesProvider } from "@/components/template-mobile-thumbnail-overrides";
import { TemplateNameOverridesProvider } from "@/components/template-name-overrides";
import { TemplateRouteOverridesProvider } from "@/components/template-route-overrides";
import type { Locale } from "@/i18n/routing";
import { listingMessageNamespaces } from "@/i18n/message-scopes";
import { pageSeo, staticAlternates } from "@/lib/seo";
import {
  getPublicTemplateDisplayOrder,
  sortByTemplateDisplayOrder,
} from "@/lib/template-display-order";
import { getPublicTemplateNameOverrides } from "@/lib/template-labels";
import { getPublicTemplateMobileThumbnailOverrides } from "@/lib/template-mobile-thumbnails";
import { getPublicTemplateRouteOverrides } from "@/lib/template-route-aliases";
import {
  getPublicTemplateVisibilityOverrides,
  selectableTemplates,
} from "@/lib/template-visibility";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "listing" });

  return pageSeo({
    title: t("metaTitle"),
    description: t("metaDescription"),
    alternates: staticAlternates("/templates", locale),
    locale,
  });
}

/**
 * Template names come from the runtime database, which is unavailable while the
 * Docker image is being built. Keep this route dynamic so a build-time fallback
 * cannot stay visible after an admin rename.
 */
export const dynamic = "force-dynamic";

export default async function TemplatesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: Locale }>;
  searchParams: Promise<{ templateUnavailable?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [
    templateNameOverrides,
    mobileThumbnailOverrides,
    displayOrder,
    visibilityOverrides,
    templateRouteOverrides,
    { templateUnavailable },
  ] = await Promise.all([
    getPublicTemplateNameOverrides(),
    getPublicTemplateMobileThumbnailOverrides(),
    getPublicTemplateDisplayOrder(),
    getPublicTemplateVisibilityOverrides(),
    getPublicTemplateRouteOverrides(),
    searchParams,
  ]);
  const orderedTemplates = sortByTemplateDisplayOrder(
    selectableTemplates(visibilityOverrides),
    displayOrder,
    (template) => template.slug,
  );
  const errorT = templateUnavailable === "1"
    ? await getTranslations({ locale, namespace: "editor.errors" })
    : null;

  return (
    <RouteMessages namespaces={listingMessageNamespaces}>
      {errorT ? (
        <p role="status" className="mx-auto mt-4 w-fit rounded-lg bg-muted px-4 py-3 text-sm text-foreground">
          {errorT("templateUnavailable")}
        </p>
      ) : null}
      <TemplateMobileThumbnailOverridesProvider value={mobileThumbnailOverrides}>
        <TemplateNameOverridesProvider value={templateNameOverrides}>
          <TemplateRouteOverridesProvider value={templateRouteOverrides}>
            <ChungDoiListing initialTemplates={orderedTemplates} />
          </TemplateRouteOverridesProvider>
        </TemplateNameOverridesProvider>
      </TemplateMobileThumbnailOverridesProvider>
    </RouteMessages>
  );
}
