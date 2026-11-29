import { expect, test as base } from "@playwright/test";

import { loginAsUser } from "./helpers/auth";
import { getDb, prismaNow } from "./helpers/db";
import { enterEditor2Date } from "./helpers/editor2-date";
import { cleanupUser, createInvitation, createUser, invitationCountFor } from "./helpers/fixtures";

const hiddenTemplate = "song-hy-green";
const unavailableMessage = "Mẫu thiệp này hiện không khả dụng. Vui lòng chọn mẫu khác.";

const test = base.extend<{ customerId: string }>({
  customerId: [async ({ context }, provide) => {
    const user = createUser();
    await loginAsUser(context, user.id);
    try {
      await provide(user.id);
    } finally {
      cleanupUser(user.id);
    }
  }, { auto: true }],
});

function hideTemplate() {
  getDb().prepare("INSERT INTO TemplateVisibility (slug, isVisible, updatedAt) VALUES (?, 0, ?)")
    .run(hiddenTemplate, prismaNow());
}

test.afterEach(() => {
  getDb().prepare("DELETE FROM TemplateVisibility WHERE slug = ?").run(hiddenTemplate);
});

test("dashboard hides unavailable templates from the picker", async ({ page }) => {
  hideTemplate();
  await page.goto("/dashboard");
  const openPicker = page.getByRole("button", { name: "+ Tạo thiệp mới", exact: true });
  const pickerTitle = page.getByRole("heading", { name: "Chọn mẫu thiệp", exact: true });
  await expect(async () => {
    if (!await pickerTitle.isVisible()) await openPicker.click();
    await expect(pickerTitle).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 10_000 });
  await expect(page.locator(`button[data-template-id="${hiddenTemplate}"]`)).toHaveCount(0);
  await expect(page.locator('button[data-template-id="song-hy-red"]')).toBeVisible();
});

test("the login continuation rejects experimental templates", async ({ customerId, page }) => {
  await page.goto("/editor/bat-dau?templateId=doraemon-door");
  await expect(page.getByText(unavailableMessage)).toBeVisible();
  expect(invitationCountFor(customerId)).toBe(0);
});

test("the login continuation rejects templates hidden in admin", async ({ customerId, page }) => {
  hideTemplate();
  await page.goto(`/editor/bat-dau?templateId=${hiddenTemplate}`);
  await expect(page.getByText(unavailableMessage)).toBeVisible();
  expect(invitationCountFor(customerId)).toBe(0);
});

test("the visual editor rejects a start form opened before hiding its template", async ({ customerId, page }) => {
  await page.goto(`/editor2?template=${hiddenTemplate}`);
  await page.getByLabel("Họ tên cô dâu", { exact: true }).fill("Nguyễn Quỳnh Anh");
  await page.getByLabel("Họ tên chú rể", { exact: true }).fill("Trần Gia Khánh");
  await enterEditor2Date(page, page.getByLabel("Ngày cưới", { exact: true }), "29/11/2026");

  hideTemplate();
  await page.getByRole("button", { name: "Tạo thiệp và chỉnh trực tiếp" }).click();
  await expect(page.getByRole("alert").filter({ hasText: unavailableMessage })).toBeVisible();
  expect(invitationCountFor(customerId)).toBe(0);
});

test("a stale template change is rejected and an existing hidden-template card still saves", async ({ customerId, page }) => {
  const visibleCard = createInvitation(customerId);
  const hiddenCard = createInvitation(customerId, { templateId: hiddenTemplate });
  const seedNames = getDb().prepare(
    "UPDATE InvitationContent SET brideFullName = ?, groomFullName = ?, date = ? WHERE invitationId = ?",
  );
  for (const card of [visibleCard, hiddenCard]) {
    seedNames.run("Nguyễn Quỳnh Anh", "Trần Gia Khánh", "2026-11-29", card.id);
  }

  await page.goto(`/editor2/${visibleCard.id}`);
  const contents = page.getByRole("button", { name: "Nội dung", exact: true });
  const design = page.getByRole("button", { name: "Mẫu & giao diện", exact: true });
  await contents.click();
  await design.click();
  const chooseTemplate = page.getByLabel("Đổi mẫu", { exact: true });
  await expect(chooseTemplate.locator(`option[value="${hiddenTemplate}"]`)).toHaveCount(1);
  hideTemplate();
  await chooseTemplate.selectOption(hiddenTemplate);
  await expect(page.getByText(unavailableMessage).first()).toBeVisible();

  const readTemplate = getDb().prepare("SELECT templateId FROM Invitation WHERE id = ?");
  expect(readTemplate.get(visibleCard.id)).toEqual({ templateId: "song-hy-red" });

  await page.goto(`/editor2/${hiddenCard.id}`);
  await contents.click();
  await design.click();
  await expect(chooseTemplate).toHaveValue(hiddenTemplate);
  await expect(chooseTemplate.locator(`option[value="${hiddenTemplate}"]`)).toHaveJSProperty("disabled", true);
  await page.getByRole("button", { name: "Xong", exact: true }).click();
  await contents.click();
  await page.getByRole("button", { name: "Tên hai bạn & lời mời", exact: true }).click();
  await page.getByLabel("Họ tên cô dâu", { exact: true }).fill("Nguyễn Quỳnh Mai");
  await page.getByRole("button", { name: "Xong", exact: true }).click();
  const readName = getDb().prepare("SELECT brideFullName FROM InvitationContent WHERE invitationId = ?");
  await expect.poll(() => readName.get(hiddenCard.id)).toEqual({ brideFullName: "Nguyễn Quỳnh Mai" });
  expect(readTemplate.get(hiddenCard.id)).toEqual({ templateId: hiddenTemplate });
});
