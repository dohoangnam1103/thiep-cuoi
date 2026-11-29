import { redirect } from "next/navigation";
import { getAccountSessionUserId } from "@/lib/auth/anonymous-account";
import { getTemplateLabels } from "@/lib/template-labels";
import { resolveSelectableTemplateId, TEMPLATE_UNAVAILABLE_HREF } from "@/lib/template-visibility";
import { Editor2Start } from "@/components/editor2/start";

export default async function Editor2StartPage({ searchParams }: { searchParams: Promise<{ template?: string }> }) {
  const { template } = await searchParams;
  const templateId = await resolveSelectableTemplateId(template);
  if (!templateId) redirect(TEMPLATE_UNAVAILABLE_HREF);
  const [labels, accountUserId] = await Promise.all([getTemplateLabels(), getAccountSessionUserId()]);
  return <Editor2Start templateId={templateId} templateLabel={labels[templateId] ?? templateId} isAccount={Boolean(accountUserId)} />;
}
