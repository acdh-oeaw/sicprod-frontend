import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";

import { createUrl, log, request } from "@acdh-oeaw/lib";
import { IIIFBuilder } from "@iiif/builder";
import type { Collection, Manifest } from "@iiif/presentation-3";
import * as v from "valibot";

const outputFolder = join(process.cwd(), "assets", "manifests");

function getManifestName(id: string) {
	return decodeURI(id.split("/").at(-2)!);
}

async function generatePageLabels(manifestFilePath: string) {
	const collection = JSON.parse(await readFile(manifestFilePath, "utf-8")) as Collection;
	const labelsFolder = join(outputFolder, "page-labels");
	await mkdir(labelsFolder, { recursive: true });

	for (const item of collection.items) {
		const name = getManifestName(item.id);
		const manifest = JSON.parse(
			await readFile(join(outputFolder, `${name}.json`), "utf-8"),
		) as Manifest;
		const labels = manifest.items.map((canvas) => {
			return canvas.label?.de?.[0] ?? null;
		});
		await writeFile(join(labelsFolder, `${name}.json`), JSON.stringify(labels) + "\n");
	}
}

async function generate() {
	const args = parseArgs({ options: { force: { type: "boolean", short: "f" } } });

	const manifestFilePath = join(outputFolder, "collection-manifest.json");

	if (existsSync(manifestFilePath) && !args.values.force) {
		await generatePageLabels(manifestFilePath);
		return false;
	}

	log.info("Generating iiif manifest...");

	const apiBaseUrl = v.parse(v.pipe(v.string(), v.url()), process.env.NUXT_PUBLIC_IIIF_BASE_URL);

	const booksUrl = createUrl({ baseUrl: apiBaseUrl, pathname: "/images/sicprod/" });
	const books = (await request(booksUrl, { responseType: "json" })) as Array<string>;

	const imageFileNamesByBook = new Map<string, Array<string>>();

	for (const bookId of books) {
		if (bookId === "list") continue;

		const url = createUrl({ baseUrl: apiBaseUrl, pathname: `/images/sicprod/${bookId}/` });
		const imageFileNames = (await request(url, { responseType: "json" })) as Array<string>;

		imageFileNamesByBook.set(bookId, imageFileNames);
	}

	//

	const width = 4914;
	const height = 3954;

	const builder = new IIIFBuilder();

	const collectionManifest = builder.createCollection("ScanCollection", (collection) => {
		for (const bookId of books) {
			const url = String(
				createUrl({ baseUrl: apiBaseUrl, pathname: `/iiif/images/sicprod/${bookId}/` }),
			);

			collection.createManifest(url, (manifest) => {
				manifest.addLabel(bookId.replaceAll("_", " "), "de");

				const imageFileNames = imageFileNamesByBook.get(bookId);

				imageFileNames?.forEach((fileName: string) => {
					const imageFileName = fileName.replace(".jpg", ".jp2");

					manifest.createCanvas(randomUUID(), (canvas) => {
						canvas.addLabel(fileName.replace(".jpg", ""), "de");

						canvas.width = width;
						canvas.height = height;

						const annotationId = String(
							createUrl({
								baseUrl: apiBaseUrl,
								pathname: `/iiif/images/sicprod/${bookId}/${imageFileName}/annotation`,
							}),
						);

						const thumbnailId = String(
							createUrl({
								baseUrl: apiBaseUrl,
								pathname: `/iiif/images/sicprod/${bookId}/${imageFileName}/full/100,/0/default.jpg`,
							}),
						);

						const bodyId = String(
							createUrl({
								baseUrl: apiBaseUrl,
								pathname: `/iiif/images/sicprod/${bookId}/${imageFileName}/full/full/0/default.jpg`,
							}),
						);

						canvas.createAnnotation(annotationId, {
							id: annotationId,
							type: "Annotation",
							motivation: "painting",
							thumbnail: [{ type: "Image", id: thumbnailId }],
							body: {
								id: bodyId,
								type: "Image",
								format: "image/jpeg",
								height,
								width,
							},
						});
					});
				});
			});
		}
	});

	//

	await mkdir(outputFolder, { recursive: true });

	for (const manifest of collectionManifest.items) {
		const name = getManifestName(manifest.id);
		const filePath = join(outputFolder, `${name}.json`);
		const fileContent = builder.toPresentation3({ id: manifest.id, type: "Manifest" });

		await writeFile(filePath, JSON.stringify(fileContent), { encoding: "utf-8" });
	}

	const fileContent = builder.toPresentation3({ id: collectionManifest.id, type: "Collection" });

	await writeFile(manifestFilePath, JSON.stringify(fileContent), { encoding: "utf-8" });
	await generatePageLabels(manifestFilePath);

	return true;
}

generate()
	.then((didGenerateManifest) => {
		if (didGenerateManifest) {
			log.success(
				"Successfully generated iiif manifest.\n",
				`Output was written to: "${outputFolder}".`,
			);
		} else {
			log.success(`Found cached iiif manifest in "${outputFolder}".`);
		}
	})
	.catch((error: unknown) => {
		log.error("Failed to generate iiif manifest.\n", String(error));
	});
