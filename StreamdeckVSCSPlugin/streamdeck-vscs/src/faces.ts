import type { VscsLine } from "./bridge";

// Key images, drawn as SVG. Text is placed by its baseline because Stream Deck's SVG renderer
// doesn't support dominant-baseline.

const SIZE = 144;
const DARK_TEXT = "#000060";
const LIGHT_TEXT = "#ffffff";
const DIMMED_TEXT = "#b0b0b0";

const LINE_COLORS: Record<string, { idle: string; active: string; activeText: string }> = {
	hotline: { idle: "#ebeb00", active: "#00c900", activeText: DARK_TEXT },
	coldline: { idle: "#00c8d8", active: "#5b447a", activeText: LIGHT_TEXT }
};
const OTHER_COLORS = { idle: "#4ca66a", active: "#00c8d8", activeText: DARK_TEXT };

/** A VSCS line button: solid when connected, flashing while ringing, dimmed if it can't be called. */
export function lineFace(line: VscsLine, blink: boolean): string {
	const colors = LINE_COLORS[line.type.toLowerCase()] ?? OTHER_COLORS;
	const state = line.state.toLowerCase();
	const ringing = state === "inbound" || state === "outbound";
	const active = state === "open" || (ringing && blink);
	const dimmed = state === "closed" && !line.callable;

	return svg(
		`<rect width="${SIZE}" height="${SIZE}" rx="12" fill="${active ? colors.active : colors.idle}"/>` +
			(dimmed ? `<rect width="${SIZE}" height="${SIZE}" rx="12" fill="#000000" fill-opacity="0.75"/>` : "") +
			textBlock(
				[{ text: line.label, size: 34 }, ...wrap(line.sublabel).map((text) => ({ text, size: 22 }))],
				dimmed ? DIMMED_TEXT : active ? colors.activeText : DARK_TEXT
			)
	);
}

export function blankFace(): string {
	return svg(`<rect width="${SIZE}" height="${SIZE}" rx="12" fill="#000000"/>`);
}

/** Small grey text on black, for keys that have nothing current to show. */
export function messageFace(...lines: string[]): string {
	return svg(
		`<rect width="${SIZE}" height="${SIZE}" rx="12" fill="#000000"/>` +
			textBlock(
				lines.map((text) => ({ text, size: 22 })),
				"#8a8a8a"
			)
	);
}

/** VSCS panel button (COORD, SPKR ALL, DEVICES): blue border when idle, yellow when engaged. */
export function panelFace(title: string, value: string, engaged: boolean): string {
	const accent = engaged ? "#ebeb00" : "#0076ff";
	return svg(
		`<rect x="6" y="6" width="132" height="132" rx="16" fill="#7e8686" stroke="${accent}" stroke-width="8"/>` +
			textBlock(
				value
					? [
							{ text: title, size: 30, color: "#0b1f73" },
							{ text: value, size: 26, color: engaged ? "#ebeb00" : "#f7f7f7" }
						]
					: [{ text: title, size: 28, color: "#0b1f73" }],
				"",
				112
			)
	);
}

type TextLine = { text: string; size: number; color?: string };

/** Centres lines of text on the key, shrinking any that are too wide to fit. */
function textBlock(lines: TextLine[], color: string, width = 132): string {
	const fitted = lines
		.filter((l) => l.text)
		// Bold capitals average roughly 0.68 of the font size in width.
		.map((l) => ({ ...l, size: Math.min(l.size, Math.floor(width / (l.text.length * 0.68))) }));
	// Wrapped lines of one name should all be the same size.
	const smallest = new Map<number, number>();
	lines.filter((l) => l.text).forEach((l, i) => smallest.set(l.size, Math.min(smallest.get(l.size) ?? Infinity, fitted[i].size)));
	const sized = lines.filter((l) => l.text).map((l) => ({ ...l, size: smallest.get(l.size)! }));

	const height = sized.reduce((sum, l) => sum + l.size * 1.2, 0);
	let y = (SIZE - height) / 2;
	return sized
		.map((l) => {
			const baseline = Math.round(y + l.size * 0.96);
			y += l.size * 1.2;
			return `<text x="${SIZE / 2}" y="${baseline}" fill="${l.color ?? color}" font-family="Tahoma, Segoe UI, Arial, sans-serif" font-size="${l.size}" font-weight="700" text-anchor="middle">${escapeXml(l.text)}</text>`;
		})
		.join("");
}

/** Breaks a name into at most three lines of about 12 characters. */
export function wrap(text: string, max = 12): string[] {
	const lines: string[] = [];
	for (const word of text.split(/\s+/).filter(Boolean)) {
		const last = lines.at(-1);
		if (last !== undefined && (last.length + 1 + word.length <= max || lines.length === 3)) {
			lines[lines.length - 1] = `${last} ${word}`;
		} else {
			lines.push(word);
		}
	}
	return lines;
}

function svg(content: string): string {
	const image = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}">${content}</svg>`;
	// Not btoa: it throws on names with characters outside Latin-1.
	return `data:image/svg+xml;base64,${Buffer.from(image, "utf8").toString("base64")}`;
}

function escapeXml(s: string): string {
	return s.replace(/[<>&'"]/g, (c) => `&#${c.charCodeAt(0)};`);
}
