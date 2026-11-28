import { expect, test } from "#/e2e/lib/test.ts";

test("search results use table rows with a detail link inside each row", async ({ page }) => {
	await page.route(
		(url) => {
			return url.pathname === "/apis/api/apis_ontology.person/";
		},
		async (route) => {
			await route.fulfill({
				headers: { "access-control-allow-origin": "*" },
				json: {
					count: 1,
					next: null,
					previous: null,
					results: [
						{
							id: 16,
							url: new URL("16/", route.request().url()).href,
							first_name: "Konrad",
							name: "Stürtzel",
							alternative_label: [],
							relation_types: [],
							references: [],
						},
					],
				},
			});
		},
	);

	await page.goto("/search/persons");
	const table = page.getByRole("table");
	await expect(table.locator(":scope > thead > tr > th")).toHaveCount(4);
	const row = table.locator(":scope > tbody > tr");
	await expect(row).toHaveCount(1);
	await expect(row.locator(":scope > td")).toHaveCount(4);

	const link = row.locator(":scope > td > a");
	await expect(link).toHaveAccessibleName(/Konrad, Stürtzel/);
	const href = await link.getAttribute("href");
	expect(href).toMatch(/\/detail\/person\/16$/);

	const cell = row.getByRole("cell", { name: "Konrad", exact: true });
	const bounds = await cell.boundingBox();
	expect(bounds).not.toBeNull();
	await page.mouse.click(bounds!.x + bounds!.width / 2, bounds!.y + bounds!.height / 2);
	await expect(page).toHaveURL(/\/detail\/person\/16$/);
});
