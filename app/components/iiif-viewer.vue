<script setup lang="ts">
import "tify/dist/tify.css";
import { LoaderCircle } from "@lucide/vue";
import type Tify from "tify";

const t = useTranslations();

const route = useRoute();
const router = useRouter();

const container = useTemplateRef("tifyContainer");
let tify: Tify | undefined;
const initializing = ref(true);
const initializationFailed = ref(false);
const openingPage = ref(false);
const loading = computed(() => {
	return initializing.value || openingPage.value;
});

onBeforeUnmount(() => {
	tify?.destroy();
});

async function initialize() {
	const { book, page } = route.query;
	if (typeof book !== "string") {
		throw new Error("Invalid IIIF book.");
	}

	const filename = decodeURI(book.replaceAll(/\(|\)/g, ""));
	const [{ default: manifestUrl }, { default: pageLabels }, { default: Tify }] = await Promise.all([
		import(`../../assets/manifests/${filename}.json?url`),
		import(`../../assets/manifests/page-labels/${filename}.json`) as Promise<{
			default: Array<string | null>;
		}>,
		import("tify"),
	]);
	if (container.value === null) {
		return;
	}

	const pageIndex = Math.max(
		0,
		pageLabels.findIndex((label) => {
			return (label ?? undefined) === page;
		}),
	);

	const viewer = new Tify({ container: container.value, manifestUrl, pages: [pageIndex + 1] });
	tify = viewer;

	await viewer.ready;
	if (container.value === null) {
		return;
	}

	openingPage.value = !viewer.viewer.isOpen();
	viewer.viewer.addHandler("close", () => {
		openingPage.value = true;
	});
	viewer.viewer.addHandler("open-failed", () => {
		openingPage.value = false;
	});
	viewer.viewer.addHandler("open", () => {
		openingPage.value = false;
		const currentPage = viewer.options.pages[0] ?? 1;
		void router.replace({ query: { page: pageLabels[currentPage - 1] ?? undefined, book } });
	});
}

onMounted(async () => {
	try {
		await initialize();
	} catch {
		initializationFailed.value = true;
	} finally {
		initializing.value = false;
	}
});
</script>

<template>
	<div class="relative h-full">
		<div id="tify" ref="tifyContainer" class="h-full" :data-loading="loading || undefined" />
		<div
			v-if="loading || initializationFailed"
			class="pointer-events-none absolute top-16 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm font-medium whitespace-nowrap shadow dark:bg-neutral-900"
			role="status"
		>
			<template v-if="initializing">
				<LoaderCircle aria-hidden="true" class="size-4 motion-safe:animate-spin" />
				{{ t("Pages.iiif.loading") }}
			</template>
			<template v-else-if="openingPage">
				<LoaderCircle aria-hidden="true" class="size-4 motion-safe:animate-spin" />
				{{ t("Pages.iiif.loading-page") }}
			</template>
			<template v-else>{{ t("Pages.iiif.load-error") }}</template>
		</div>
		<div
			class="absolute right-0 bottom-0 bg-neutral-100/70 p-3 text-sm md:max-w-96 dark:bg-neutral-900/70"
		>
			{{ t("Pages.iiif.disclaimer") }}
		</div>
	</div>
</template>

<style scoped>
[data-loading] :deep(.tify-loading) {
	display: none;
}

/* Tify renders this status while fetching page metadata or image tiles. */
:deep(.tify-loading) {
	inset: 4rem auto auto 50%;
	z-index: 10;
	display: flex;
	gap: 0.5rem;
	align-items: center;
	width: max-content;
	height: auto;
	padding: 0.5rem 0.75rem;
	border-radius: 0.5rem;
	background: var(--color-white);
	box-shadow: 0 1px 5px rgb(0 0 0 / 25%);
	color: var(--color-neutral-900);
	font-weight: 500;
	font-size: 0.875rem;
	opacity: 100%;
	transform: translateX(-50%);
	animation: none;
}

:deep(.tify-loading::before) {
	content: "";
	width: 1rem;
	height: 1rem;
	border: 2px solid currentColor;
	border-inline-end-color: transparent;
	border-radius: 50%;
}

:deep(.tify-loading .tify-sr-only) {
	position: static;
	overflow: visible;
	width: auto;
	height: auto;
	margin: 0;
}

@media (prefers-reduced-motion: no-preference) {
	:deep(.tify-loading::before) {
		animation: spin 1s linear infinite;
	}
}
</style>
