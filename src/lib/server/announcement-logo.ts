import taxiBase from '#lib/assets/taxi-logo-base.svg?raw';
import taxiWink from '#lib/assets/taxi-logo-wink.svg?raw';
import taxiHey from '#lib/assets/taxi-logo-drive-hey.svg?raw';
import taxiHeyHey from '#lib/assets/taxi-logo-drive-hey-hey.svg?raw';
import taxiHeyHeyHey from '#lib/assets/taxi-logo-drive-hey-hey-hey.svg?raw';

/** Where the taxi sits on an announcement image, and how much room the text leaves it */
export type LogoPose = {
	/** Raw SVG markup; OgImage colors it to match the text */
	svg: string;
	/** Absolute position, size and tilt of the <img> on the 1080×1350 canvas */
	style: string;
	/** Text padding at the top and bottom, so the text can never run into the logo */
	padTop: number;
	padBottom: number;
};

const EDGE = 110; // Same as the text's side padding

/**
 * A handful of hand-placed poses instead of a random position, so every one is
 * known to stay clear of the text and inside Instagram's 3:4 grid crop.
 * Heights follow the viewBoxes: base/wink 164×142, drive-* 161.4×213.3.
 */
const poses: LogoPose[] = [
	// Three "hey"s, parked bottom left
	{
		svg: taxiHeyHeyHey,
		style: `left: ${EDGE}px; bottom: 80px; width: 240px; transform: rotate(-4deg);`,
		padTop: EDGE,
		padBottom: 460
	},
	// Peeks in from the bottom edge
	{
		svg: taxiBase,
		style: `right: 150px; bottom: -70px; width: 320px; transform: rotate(-3deg);`,
		padTop: EDGE,
		padBottom: 340
	},
	// Winks from the top right
	{
		svg: taxiWink,
		style: `right: ${EDGE}px; top: 90px; width: 230px; transform: rotate(10deg);`,
		padTop: 360,
		padBottom: EDGE
	},
	// One "hey", top left
	{
		svg: taxiHey,
		style: `left: ${EDGE}px; top: 60px; width: 220px; transform: rotate(-6deg);`,
		padTop: 400,
		padBottom: EDGE
	},
	// Hangs upside down from the top edge
	{
		svg: taxiBase,
		style: `left: 170px; top: -70px; width: 320px; transform: rotate(180deg);`,
		padTop: 340,
		padBottom: EDGE
	},
	// Two "hey"s, bottom right
	{
		svg: taxiHeyHey,
		style: `right: ${EDGE}px; bottom: 80px; width: 240px; transform: rotate(5deg);`,
		padTop: EDGE,
		padBottom: 460
	}
];

/**
 * Picks the pose from the announcement id, not at random: the admin preview and
 * the image Instagram fetches later must be identical, and re-renders stable.
 */
export function announcementLogoPose(id: string): LogoPose {
	let hash = 0;
	for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
	return poses[hash % poses.length];
}
