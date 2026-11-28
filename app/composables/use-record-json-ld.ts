import { createUrl } from "@acdh-oeaw/lib";
import type { Event, Organization, Person, Place, WithContext } from "schema-dts";

type RecordEntity = Exclude<Event | Organization | Person | Place, string>;

export function useRecordJsonLd(pathname: string, getEntity: () => RecordEntity | undefined): void {
	const { public: config } = useRuntimeConfig();

	useHead(() => {
		const entity = getEntity();
		if (!entity) {
			return {};
		}

		const url = String(createUrl({ baseUrl: config.appBaseUrl, pathname }));
		const metadata: WithContext<RecordEntity> = {
			"@context": "https://schema.org",
			...entity,
			"@id": `${url}#entity`,
			url,
		};

		return {
			script: [
				{
					type: "application/ld+json",
					innerHTML: serializeJsonLd(metadata),
				},
			],
		};
	});
}
