// Shared rendering for VSCS panel-style buttons (COORD MUTE, SPKR ALL, DEVICES...):
// grey face with a blue border when idle, yellow border/text when engaged.

const BG = "#7e8686";
const BORDER_IDLE = "#0076ff";
const BORDER_ACTIVE = "#ebeb00";
const TEXT_PRIMARY = "#0b1f73";
const TEXT_IDLE = "#f7f7f7";
const TEXT_ACTIVE = "#ebeb00";

export function makePanelSvg(line1: string, line2: string, active: boolean): string {
	const border = active ? BORDER_ACTIVE : BORDER_IDLE;
	const textSecondary = active ? TEXT_ACTIVE : TEXT_IDLE;
	const text = line2
		? `<text x="0" y="-8" fill="${TEXT_PRIMARY}" font-family="Arial" font-size="30" font-weight="bold" text-anchor="middle" dominant-baseline="middle">${line1}</text>
    <text x="0" y="18" fill="${textSecondary}" font-family="Arial" font-size="24" font-weight="bold" text-anchor="middle" dominant-baseline="middle">${line2}</text>`
		: `<text x="0" y="0" fill="${TEXT_PRIMARY}" font-family="Arial" font-size="28" font-weight="bold" text-anchor="middle" dominant-baseline="middle">${line1}</text>`;
	return `
<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144">
  <rect x="6" y="6" width="132" height="132" rx="16" ry="16" fill="${BG}" stroke="${border}" stroke-width="8"/>
  <g transform="translate(72 72)">
    ${text}
  </g>
</svg>`;
}

export function panelImage(line1: string, line2: string, active: boolean): string {
	return `data:image/svg+xml;base64,${btoa(makePanelSvg(line1, line2, active))}`;
}
