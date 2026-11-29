import { verifyAccountSession } from "@/lib/dal";
import { getInvitationActivation } from "@/lib/invitation-entitlement";
import { prisma } from "@/lib/prisma";
import { getTemplateLabels, labelFromMap } from "@/lib/template-labels";
import { getTemplateMobileThumbnailOverrides } from "@/lib/template-mobile-thumbnails";
import { getSelectableTemplates } from "@/lib/template-visibility";
import { bodyClass, ctaSecondaryClass, dashboardTitleClass } from "@/lib/typography";
import { logout } from "../(auth)/actions";
import { NewInvitationButton } from "./NewInvitationButton";
import { DashboardInvitationCard } from "./DashboardInvitationCard";

export default async function DashboardPage() {
  // Dashboard là nơi chứa nút "Tạo thiệp mới" nên cũng đòi account thật. Session
  // ẩn danh cũ đi qua /login một lần là thiệp được nhận về account, thay vì ngồi
  // trong một danh sách mà bấm vào thiệp nào cũng bị đẩy ra.
  const { userId } = await verifyAccountSession("/dashboard", "create");

  const [invitations, templateLabels, mobileThumbnailOverrides, selectableTemplates] = await Promise.all([
    prisma.invitation.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      include: {
        content: { select: { brideFullName: true, groomFullName: true } },
        _count: { select: { rsvps: true, wishes: true } },
      },
    }),
    getTemplateLabels(),
    getTemplateMobileThumbnailOverrides(),
    getSelectableTemplates(),
  ]);
  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className={`${dashboardTitleClass} text-foreground`}>Thiệp của tôi</h1>
        <div className="flex flex-wrap items-center gap-2">
          <NewInvitationButton
            selectableTemplateIds={selectableTemplates.map(({ slug }) => slug)}
            templateLabels={templateLabels}
            mobileThumbnailOverrides={mobileThumbnailOverrides}
          />
          <form action={logout}>
            <button
              type="submit"
              className={`rounded-full border border-border px-4 py-2.5 ${ctaSecondaryClass} font-medium text-muted-foreground transition hover:bg-secondary`}
            >
              Đăng xuất
            </button>
          </form>
        </div>
      </div>

      {invitations.length === 0 ? (
        <p className={`mt-12 text-center ${bodyClass} text-muted-foreground`}>
          Bạn chưa có thiệp nào. Nhấn &quot;Tạo thiệp mới&quot; để bắt đầu.
        </p>
      ) : (
        <ul className="mt-8 flex flex-col gap-4">
          {invitations.map((inv) => {
            const bride = inv.content?.brideFullName?.trim();
            const groom = inv.content?.groomFullName?.trim();
            const names = [groom, bride].filter(Boolean).join(" & ");
            const templateName = labelFromMap(templateLabels, inv.templateId);
            return (
              <DashboardInvitationCard
                key={inv.id}
                id={inv.id}
                templateId={inv.templateId}
                templateName={templateName}
                title={names || templateName}
                hasNames={Boolean(names)}
                status={inv.status}
                slug={inv.slug}
                activation={getInvitationActivation(inv)}
                publishedAt={inv.publishedAt?.toISOString() ?? null}
                rsvpCount={inv._count.rsvps}
                wishCount={inv._count.wishes}
              />
            );
          })}
        </ul>
      )}
    </main>
  );
}
