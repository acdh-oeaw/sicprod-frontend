import { useQuery } from "@tanstack/vue-query";

import { loadAndGroupRelations } from "#/app/lib/group-relations.ts";

type RelationModel = "event" | "function" | "institution" | "person" | "place" | "salary";

export function useRecordRelations(model: RelationModel, id: number) {
	const { $api } = useNuxtApp();
	const endpoint = `apis_api_apis_ontology.${model}_relations_list` as const;
	const enabled = ref(false);
	const idleLoad = new AbortController();

	onMounted(() => {
		onNuxtReady(
			() => {
				enabled.value = true;
			},
			{ signal: idleLoad.signal, timeout: 1000 },
		);
	});

	onBeforeUnmount(() => {
		idleLoad.abort();
	});

	return useQuery({
		queryKey: [endpoint, id],
		queryFn: () => {
			return loadAndGroupRelations($api[endpoint], {
				params: { id: String(id) },
			});
		},
		enabled,
	});
}
