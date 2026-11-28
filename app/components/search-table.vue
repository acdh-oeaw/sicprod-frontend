<script lang="ts" setup>
import { ChevronRight, Search, XCircle } from "@lucide/vue";

import Loader from "#/app/components/ui/loader.vue";
import type { ModelString, PaginatedListResultType } from "#/app/types/resulttypes.d.ts";

interface ColumnEntry {
	key: string;
	label: string;
}

const props = defineProps<{
	cols: Array<ColumnEntry>;
	data: PaginatedListResultType | undefined;
	isFetching: boolean;
	pageNum: number;
	limitNum: number;
	type: ModelString;
}>();

const t = useTranslations();

const route = useRoute();

const columns = props.cols;

const getDetailLink = (id: string) => {
	return `/detail/${props.type}/${id}`;
};

function formatCell(hit: Record<string, unknown>, key: string) {
	const value = hit[key];
	if (!value) {
		return "";
	}

	return Array.isArray(value) ? value.join(", ") : String(value).replace(/ <.*?>/g, "");
}

function getRecordLabel(hit: Record<string, unknown>) {
	const label = columns
		.map((col) => {
			return formatCell(hit, col.key);
		})
		.filter(Boolean)
		.join(", ");
	return t("SearchTable.open-record", { record: label || String(hit.id) });
}

const input = ref(route.query.q === undefined ? "" : String(route.query.q));
</script>

<template>
	<div class="relative mx-2 flex h-full flex-col md:gap-4">
		<div
			class="mb-4 grid h-10 w-full shrink-0 grid-cols-[auto_1fr_auto] items-center rounded-md border shadow-md md:my-4 md:h-12"
		>
			<label for="searchinput">
				<Search class="mx-3 size-5 shrink-0 text-neutral-500" />
				<span class="sr-only">
					{{ t("ui.search-placeholder") }}
				</span>
			</label>
			<input
				id="searchinput"
				v-model="input"
				class="h-full bg-transparent"
				:placeholder="t('ui.search-placeholder')"
				type="text"
				@input="
					$router.replace({
						query: {
							...route.query,
							q: input,
							page: 1,
						},
					})
				"
			/>
			<button
				v-if="input"
				@click="
					$router.replace({
						query: {
							...route.query,
							q: '',
							page: 1,
						},
					});
					input = '';
				"
			>
				<span class="sr-only">Delete Input</span>
				<XCircle class="mx-2 size-6 text-neutral-500" />
			</button>
		</div>
		<div class="relative text-primary-950 dark:text-primary-200">
			<Centered v-if="isFetching" class="mt-5">
				<Loader />
			</Centered>
		</div>
		<Pagination
			v-if="data && (data.next || data.previous)"
			:all="Number(data.count)"
			class="m-2"
			:limit="Number(data.limit) || limitNum"
			:page="pageNum"
		/>
		<div v-if="data" class="w-full max-w-full overflow-x-auto">
			<table
				class="min-w-full table-fixed"
				:class="{ 'text-neutral-300 dark:text-neutral-500': isFetching }"
			>
				<thead>
					<tr>
						<th
							v-for="col in columns"
							:key="col.key"
							class="p-2 text-start font-semibold md:p-4"
							scope="col"
						>
							{{ col.label }}
						</th>
						<th scope="col">
							<span class="sr-only">{{ t("SearchTable.details") }}</span>
						</th>
					</tr>
				</thead>
				<tbody>
					<tr
						v-for="hit in data.results"
						:key="String(hit.id)"
						class="relative border-b focus-within:bg-primary-50 hover:bg-primary-50 active:bg-primary-50 md:border-t dark:focus-within:bg-primary-950 dark:hover:bg-primary-950 dark:active:bg-primary-950"
					>
						<td
							v-for="col in columns"
							:key="col.key + hit.id"
							class="m-2 overflow-auto p-2 text-start text-sm md:p-4 md:text-md"
						>
							{{ formatCell(hit, col.key) }}
						</td>
						<td class="m-2 overflow-auto text-start align-middle text-sm md:text-md">
							<NuxtLinkLocale
								class="inline-flex after:absolute after:inset-0 focus-visible:after:outline-2 focus-visible:after:-outline-offset-2"
								:aria-label="getRecordLabel(hit)"
								:to="getDetailLink(String(hit.id))"
							>
								<ChevronRight aria-hidden="true" class="size-6 shrink-0" />
							</NuxtLinkLocale>
						</td>
					</tr>
				</tbody>
			</table>
		</div>
		<Pagination
			v-if="data && (data.next || data.previous)"
			:all="Number(data.count)"
			class="m-2"
			:limit="Number(data.limit) || limitNum"
			:page="pageNum"
			:show-label="true"
		/>
	</div>
</template>
