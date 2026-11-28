<script setup lang="ts">
import "d3-time-format"; // für die Locale-Funktionen
import type { TimeLocaleDefinition } from "d3";
import * as d3 from "d3";

import type { TimelineObject } from "#/app/types/timeline.ts";
import { groupTimelineRelations } from "#/app/utils/timeline-utils.ts";

import TimelineEntry from "./timeline-entry.vue";

const props = defineProps<{
	relations: Array<TimelineObject>;
}>();
const timelineContainer = ref<HTMLDivElement>();
const axisSvg = ref<SVGSVGElement>();
const timelineWidth = ref(0);

const deDE = {
	dateTime: "%A, der %e. %B %Y, %X",
	date: "%d.%m.%Y",
	time: "%H:%M:%S",
	periods: ["AM", "PM"],
	days: ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"],
	shortDays: ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"],
	months: [
		"Januar",
		"Februar",
		"März",
		"April",
		"Mai",
		"Juni",
		"Juli",
		"August",
		"September",
		"Oktober",
		"November",
		"Dezember",
	],
	shortMonths: ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"],
} as TimeLocaleDefinition;

// Setze die Locale
d3.timeFormatDefaultLocale(deDE);
const d3Transform = ref(d3.zoomIdentity);

// Fiter relations by start_date
const filteredRelations = computed<Array<TimelineObject>>(() => {
	return props.relations.filter((r): r is TimelineObject => {
		return Boolean(r.start_date);
	});
});

// Group relations by date
const groupedRelations = computed(() => {
	return groupTimelineRelations(filteredRelations.value);
});

// Find min and max dates to determine scale
const minVal = computed(() => {
	return d3.min(
		filteredRelations.value.map((r) => {
			return new Date(r.start_date ?? "");
		}),
	);
});
const maxVal = computed(() => {
	return d3.max(
		filteredRelations.value.map((r) => {
			return new Date(r.start_date ?? "");
		}),
	);
});
const scale = computed(() => {
	const min = minVal.value;
	const max = maxVal.value;
	if (min?.valueOf() === max?.valueOf()) {
		min?.setFullYear(min.getFullYear() - 1);
		max?.setFullYear(max.getFullYear() + 1);
	}
	return d3Transform.value.rescaleX(
		d3.scaleTime([min ?? new Date(), max ?? new Date()], [0, timelineWidth.value]).nice(2),
	);
});
const customTickFormat = (date: Date) => {
	const formatDay = d3.timeFormat("%d. %b"); // "24. Mär"
	const formatMonth = d3.timeFormat("%B"); // "Mär 2024"
	const formatYear = d3.timeFormat("%Y"); // "2024"

	// Wenn das Datum innerhalb des gleichen Jahres ist
	if (d3.timeYear(date) < date) {
		// Wenn es innerhalb des gleichen Monats ist
		if (d3.timeMonth(date) < date) {
			return formatDay(date); // Verwende das Tag-Format
		} else {
			return formatMonth(date); // Verwende das Monatsformat
		}
	} else {
		return formatYear(date); // Verwende das Jahresformat
	}
};
watch(
	[timelineContainer, axisSvg],
	([container, svg], _previous, onCleanup) => {
		if (!container || !svg) {
			return;
		}

		const timeline = d3.select(container);
		const axis = d3.select(svg);
		const drawAxis = () => {
			axis.call(d3.axisBottom<Date>(scale.value).tickFormat(customTickFormat).tickSizeInner(16));
		};
		const resize = () => {
			timelineWidth.value = container.clientWidth;
			drawAxis();
		};

		d3Transform.value = d3.zoomIdentity;
		timeline.call(
			d3.zoom<HTMLDivElement, unknown>().on("zoom", (event) => {
				d3Transform.value = event.transform;
				drawAxis();
			}),
		);
		window.addEventListener("resize", resize);
		resize();

		onCleanup(() => {
			timeline.on(".zoom", null);
			window.removeEventListener("resize", resize);
		});
	},
	{ flush: "post" },
);
</script>

<template>
	<div
		v-if="groupedRelations.length > 0"
		ref="timelineContainer"
		class="relative z-[1001] my-8 max-w-full overflow-x-clip py-8"
	>
		<div class="h-0.5 w-full bg-neutral-300" />
		<div>
			<TimelineEntry v-for="(r, idx) in groupedRelations" :key="idx" :item="r" :scale="scale" />
		</div>
		<svg ref="axisSvg" class="pointer-events-none block h-10 w-full" />
	</div>
</template>

<style>
.domain {
	color: transparent;
}

.tick {
	font-size: 14px;
}

.tick line {
	color: var(--neutral-300);
}
</style>
