<script setup lang="ts">
import { Listbox, ListboxButton, ListboxOption, ListboxOptions } from "@headlessui/vue";
import { Check, ChevronUp, LoaderCircle, MoveHorizontal, Share2 } from "@lucide/vue";
import { useInfiniteQuery } from "@tanstack/vue-query";

import { bgColors, colorCodes } from "#/app/lib/colors.ts";
import type { GraphData } from "#/app/types/graph.ts";
import type { NetworkEntry } from "#/app/types/resulttypes.d.ts";

const t = useTranslations();

const { $api } = useNuxtApp();
const networkEndpoint = "apis_api_network_list";
const initialPageSize = 1000;
const subsequentPageSize = 5000;

const availableClasses = ["event", "function", "institution", "person", "place", "salary"] as const;

const selectedClasses = ref<Array<(typeof availableClasses)[number]>>(["person", "function"]);
const {
	data: pages,
	fetchNextPage,
	hasNextPage,
	isError,
	isFetching,
	isFetchNextPageError,
	isLoading,
	refetch,
} = useInfiniteQuery({
	queryKey: [networkEndpoint, selectedClasses] as const,
	placeholderData: undefined,
	initialPageParam: { limit: initialPageSize, offset: 0 },
	queryFn: ({ queryKey: [, classes], pageParam }) => {
		return $api[networkEndpoint]({
			queries: {
				...pageParam,
				entities: classes.map((className) => {
					return `apis_ontology.${className}` as const;
				}),
			},
		});
	},
	getNextPageParam: (page) => {
		if (page.next) {
			const params = new URL(page.next).searchParams;
			return { limit: subsequentPageSize, offset: Number(params.get("offset")) };
		}
		return undefined;
	},
});

watch(
	[hasNextPage, isFetching, isError],
	([hasNext, fetching, failed]) => {
		if (hasNext && !fetching && !failed) {
			void fetchNextPage();
		}
	},
	{ immediate: true },
);

const data = computed(() => {
	return pages.value?.pages.flatMap((page) => {
		return page.results;
	});
});
const loadedEntries = computed(() => {
	const entries = data.value ?? [];
	const loadedIds = new Set(
		entries.map((entry) => {
			return entry.id;
		}),
	);

	// The API includes neighbors outside the selected entity types or loaded pages.
	return entries.map((entry) => {
		return {
			...entry,
			related_to: entry.related_to.filter((id) => {
				return loadedIds.has(id);
			}),
		};
	});
});
const graphKey = computed(() => {
	return selectedClasses.value.join(",");
});

function getGraph(data: Array<NetworkEntry>, minDegree = 0) {
	const graph: GraphData = {
		nodes: [],
		links: [],
	};
	const candidates = data.filter((entity) => {
		return entity.related_to.length >= minDegree;
	});
	const incomingCounts = new Map<number, number>();
	for (const entity of candidates) {
		for (const target of entity.related_to) {
			incomingCounts.set(target, (incomingCounts.get(target) ?? 0) + 1);
		}
	}

	const visibleIds = new Map<number, string>();
	for (const entity of candidates) {
		if ((incomingCounts.get(entity.id) ?? 0) < minDegree) continue;

		const id = String(entity.id);
		visibleIds.set(entity.id, id);
		graph.nodes.push({
			id,
			name: entity.name,
			val: entity.related_to.length,
			color: colorCodes[entity.type],
			class: entity.type,
		});
	}

	// Keep links grouped in target ID order for the force layout.
	const sourcesByTarget: Record<string, Set<string>> = {};
	for (const entity of candidates) {
		const source = visibleIds.get(entity.id);
		if (source === undefined) continue;

		for (const targetId of entity.related_to) {
			const target = visibleIds.get(targetId);
			if (entity.id < targetId && target !== undefined) {
				(sourcesByTarget[target] ??= new Set()).add(source);
			}
		}
	}
	for (const [target, sources] of Object.entries(sourcesByTarget)) {
		for (const source of sources) {
			graph.links.push({ source, target });
		}
	}
	return graph;
}
const minDegree = ref(1);
const maxDegree = computed(() => {
	let max = 1;
	for (const node of loadedEntries.value) {
		max = Math.max(max, node.related_to.length);
		if (max >= 10) return 10;
	}
	return max;
});
const graph = computed(() => {
	return getGraph(loadedEntries.value, minDegree.value);
});

const nodeDistance = ref(10);
</script>

<template>
	<Centered v-if="isLoading">
		<div class="flex items-center gap-2" role="status">
			<LoaderCircle aria-hidden="true" class="size-5 motion-safe:animate-spin" />
			{{ t("Pages.network.loading") }}
		</div>
	</Centered>
	<div v-else-if="isError && !pages" class="p-4" role="status">
		{{ t("Pages.network.load-error") }}
		<button class="underline" type="button" @click="refetch()">
			{{ t("Pages.network.retry") }}
		</button>
	</div>
	<div v-else class="relative size-full">
		<div
			v-if="hasNextPage"
			class="absolute top-2 left-2 z-10 flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm font-medium shadow dark:bg-neutral-900"
			role="status"
		>
			<template v-if="isFetchNextPageError">
				{{ t("Pages.network.partial-error") }}
				<button class="underline" type="button" @click="fetchNextPage()">
					{{ t("Pages.network.retry") }}
				</button>
			</template>
			<template v-else>
				<LoaderCircle aria-hidden="true" class="size-5 shrink-0 motion-safe:animate-spin" />
				<span>
					{{
						t("Pages.network.loading-more", {
							loaded: data?.length ?? 0,
							total: pages?.pages[0]?.count ?? 0,
						})
					}}
				</span>
			</template>
		</div>
		<div
			class="absolute right-2 bottom-0 z-10 mt-1 mb-2 rounded-lg bg-white/70 p-2 dark:bg-neutral-900/70"
		>
			<Listbox v-model="selectedClasses" multiple>
				<div class="relative">
					<Transition
						leave-active-class="transition duration-100 ease-in"
						leave-from-class="opacity-100"
						leave-to-class="opacity-0"
					>
						<ListboxOptions
							class="right-0 bottom-11 z-10 mt-1 max-h-60 w-full overflow-auto py-1 sm:text-sm"
						>
							<ListboxOption
								v-for="className in availableClasses"
								:key="className"
								v-slot="{ active, selected }"
								as="template"
								:value="className"
							>
								<li
									:class="[
										active
											? 'bg-primary-100 text-primary-900 dark:bg-primary-900 dark:text-primary-100'
											: 'text-neutral-900 dark:text-neutral-100',
										'relative cursor-pointer py-2 pr-4 pl-10 select-none',
									]"
								>
									<span :class="[selected ? 'font-medium' : 'font-normal', 'block truncate']">
										{{ t(`Pages.searchviews.${className}.label`) }}
									</span>
									<span
										v-if="selected"
										class="absolute inset-y-0 left-0 flex items-center pl-3 text-primary-600"
									>
										<Check aria-hidden="true" class="size-5" />
									</span>
								</li>
							</ListboxOption>
						</ListboxOptions>
					</Transition>
					<ListboxButton
						class="relative w-full cursor-pointer py-2 pr-10 pl-1 text-left sm:text-sm"
					>
						<span
							v-for="className in selectedClasses"
							:key="className"
							class="mx-1 truncate rounded-md px-2 py-1"
							:class="[bgColors[className]]"
						>
							{{ t(`Pages.searchviews.${className.replace("apis_ontology.", "")}.label`) }}
						</span>
						<span class="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-2">
							<ChevronUp aria-hidden="true" class="size-5 text-neutral-400" />
						</span>
					</ListboxButton>
				</div>
			</Listbox>
			<div class="float-right mt-2 flex gap-2 px-2 pb-1 text-neutral-600">
				<label class="flex gap-2" :title="t('Pages.network.hide-nodes')">
					<span class="sr-only">{{ t("Pages.network.hide-nodes") }}</span>
					<Share2 class="inline size-5" />
					<input v-model="minDegree" class="inline" :max="maxDegree" min="0" type="range" />
				</label>
			</div>
			<div class="mt-2 flex gap-2 px-2 pb-1 text-neutral-600">
				<label class="flex gap-2" :title="t('Pages.network.node-distance')">
					<span class="sr-only">{{ t("Pages.network.node-distance") }}</span>
					<MoveHorizontal class="inline size-5" />
					<input
						v-model="nodeDistance"
						class="inline"
						:max="graph.nodes.length / 20"
						:min="1"
						type="range"
					/>
				</label>
			</div>
			<div
				class="float-right mt-2 flex gap-5 px-2 pb-1 text-center text-sm text-neutral-600 dark:text-neutral-300"
			>
				<div>
					<span class="block font-bold text-neutral-300 uppercase dark:text-neutral-600">
						{{ t("Pages.network.nodes") }}
					</span>
					{{ graph.nodes.length }}
				</div>
				<div>
					<span class="block font-bold text-neutral-300 uppercase dark:text-neutral-600">
						{{ t("Pages.network.links") }}
					</span>
					{{ graph.links.length }}
				</div>
			</div>
		</div>
		<GraphViz :key="graphKey" :graph="graph" :node-distance="+nodeDistance" preserve-layout />
	</div>
</template>
