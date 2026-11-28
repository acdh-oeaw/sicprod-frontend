const entities = Object.freeze({
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
	'"': "&quot;",
	"'": "&apos;",
});

const regex = new RegExp(`[${Object.keys(entities).join("")}]`, "g");

function replacer(t: string): string {
	return entities[t as keyof typeof entities];
}

export function escape(value: string) {
	return value.replace(regex, replacer);
}

/** Escape HTML tag openings without changing the values decoded by JSON parsers. */
export function serializeJsonLd(value: object): string {
	return JSON.stringify(value).replaceAll("<", "\\u003c");
}
