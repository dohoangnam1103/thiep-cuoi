"use server";

import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { getDemoFontFamily } from "@/lib/demo-font-default";
import { DEFAULT_INVITATION_MUSIC, DEFAULT_INVITATION_MUSIC_ARTIST, DEFAULT_INVITATION_MUSIC_TITLE } from "@/lib/invitation-music";
import { prisma } from "@/lib/prisma";
import { getAccountSessionUserId } from "@/lib/auth/anonymous-account";
import { loginReasonHref, startInvitationHref } from "@/lib/auth-redirects";
import { zodiacTemplatePrimaryColor } from "@/lib/zodiac";
import { editor2DefaultFields } from "@/lib/editor2-defaults";
import { editor2StarterCeremony, editor2StarterSchedule } from "@/lib/editor2-starter";
import { canSelectTemplate, resolveSelectableTemplateId, TEMPLATE_UNAVAILABLE_HREF } from "@/lib/template-visibility";

function readName(value: FormDataEntryValue | null | undefined): string {
  return typeof value === "string" ? value.trim().slice(0, 24) : "";
}

/**
 * Các CTA "Tạo thiệp" / "Dùng mẫu này" và luồng quay lại sau đăng nhập đều
 * gọi action này. Trước đây action tự mint một User rỗng (`getOrCreateUserId`)
 * nên khách chưa đăng nhập vẫn vào được editor, và thiệp đó chỉ còn cookie 7
 * ngày làm chìa khoá. Giờ phải là account thật; ý định tạo (mẫu + tên) được gói
 * vào `next` để một cú đăng nhập Google là vào thẳng editor, không mất gì.
 */
export async function createInvitation(formData?: FormData): Promise<void> {
  const requested = formData?.get("templateId");
  const requestedTemplateId = typeof requested === "string" ? requested : undefined;
  const templateId = await resolveSelectableTemplateId(requestedTemplateId);
  if (!templateId) redirect(TEMPLATE_UNAVAILABLE_HREF);

  const groomShortName = readName(formData?.get("groomShortName"));
  const brideShortName = readName(formData?.get("brideShortName"));

  const userId = await getAccountSessionUserId();
  if (!userId) {
    redirect(
      loginReasonHref(
        "create",
        startInvitationHref({ templateId: requestedTemplateId, groomShortName, brideShortName }),
      ),
    );
  }

  const primaryColor = zodiacTemplatePrimaryColor(templateId);
  const fontFamily = await getDemoFontFamily(prisma, templateId);
  const sample = await getTranslations("editor2.samples");
  const t = await getTranslations("editor2");
  const defaults = editor2DefaultFields(key => sample(key));
  const ceremony = editor2StarterCeremony(templateId, "", defaults.time, t("newCeremony"));
  // Every new card starts with an editable timeline instead of an empty block.
  const schedule = editor2StarterSchedule(templateId, [
    { time: "17:30", label: t("starterSchedule.welcome") },
    { time: "18:00", label: t("starterSchedule.ceremony") },
    { time: "18:30", label: t("starterSchedule.reception") },
    { time: "20:30", label: t("starterSchedule.photos") },
  ]);

  const invitation = await prisma.$transaction(async (db) => {
    if (!await canSelectTemplate(db, templateId)) return null;
    return db.invitation.create({
      data: {
        userId,
        templateId,
        status: "draft",
        content: {
          create: {
            ...defaults,
            fontFamily,
            groomShortName,
            brideShortName,
            ceremonyHeader: ceremony.title,
            ceremonyDate: ceremony.date,
            ceremonyTime: ceremony.time,
            music: DEFAULT_INVITATION_MUSIC,
            musicTitle: DEFAULT_INVITATION_MUSIC_TITLE,
            musicArtist: DEFAULT_INVITATION_MUSIC_ARTIST,
            ...(primaryColor ? { primaryColor } : {}),
          },
        },
        ceremonies: { create: { ...ceremony, sortOrder: 0 } },
        schedule: { create: schedule.map((item, sortOrder) => ({ ...item, sortOrder })) },
      },
    });
  });
  if (!invitation) redirect(TEMPLATE_UNAVAILABLE_HREF);
  redirect(`/editor2/${invitation.id}`);
}
