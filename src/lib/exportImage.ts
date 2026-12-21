import type { View } from '#lib/calendar.ts';

/**
 * Export a calendar view as one PNG, in full: phone layout on a phone, desktop layout otherwise.
 *
 * exportView() opens the same page with ?export in a hidden frame of a fixed width, so the image
 * doesn't depend on the size of the window. The page in the frame draws itself (drawExport) and
 * sends the image back.
 */
const DESKTOP_WIDTH = 1440;
/** a phone's year needs room for three months a row, or it becomes a long thin strip */
const PHONE_YEAR_WIDTH = 600;
/** same breakpoint as the phone styles in app.css */
const isPhone = () => matchMedia('(max-width:720px)').matches;
const TIMEOUT = 60_000;
/** iOS refuses canvases above ~16.7 million pixels */
const MAX_PIXELS = 16_000_000;

type Reply = { export: Blob | null };

export function exportView(url: string, view: View): Promise<Blob> {
	const phoneWidth = view === 'year' ? PHONE_YEAR_WIDTH : innerWidth;
	const width = isPhone() ? phoneWidth : DESKTOP_WIDTH;
	return new Promise((resolve, reject) => {
		const frame = document.createElement('iframe');
		const finish = (settle: () => void) => {
			clearTimeout(timer);
			removeEventListener('message', onMessage);
			frame.remove();
			settle();
		};
		const fail = () => finish(() => reject(new Error('Export failed')));
		const onMessage = (e: MessageEvent<Reply>) => {
			if (e.source !== frame.contentWindow || e.origin !== location.origin) return;
			const blob = e.data.export;
			if (blob) finish(() => resolve(blob));
			else fail();
		};
		const timer = setTimeout(fail, TIMEOUT);
		addEventListener('message', onMessage);
		frame.setAttribute('aria-hidden', 'true');
		frame.tabIndex = -1;
		frame.style.cssText = `position:fixed;left:0;top:0;width:${width}px;height:900px;border:0;opacity:0;pointer-events:none;z-index:-1`;
		// signed out in the meantime: the frame lands on the login page and would never answer
		frame.onload = () => {
			if (!frame.contentWindow?.location.search.includes('export')) fail();
		};
		frame.src = url;
		document.body.append(frame);
	});
}

/** Runs inside the frame. */
export async function drawExport(node: HTMLElement) {
	let blob: Blob | null = null;
	try {
		const { domToBlob } = await import('modern-screenshot');
		await inlineImages(node);
		const { width, height } = node.getBoundingClientRect();
		blob = await domToBlob(node, {
			// a phone-wide image needs more pixels to stay sharp when zoomed
			scale: Math.min(isPhone() ? 3 : 2, Math.sqrt(MAX_PIXELS / (width * height))),
			// Firefox: the library drops "margin: 0" on headings, and the browser's own margin comes back
			onCloneEachNode: (n) => {
				if (n instanceof HTMLHeadingElement && !n.style.margin) n.style.margin = '0';
			},
			filter: (n) => !(n instanceof Element) || getComputedStyle(n).display !== 'none'
		});
	} catch (e) {
		console.error('Export failed', e);
	}
	parent.postMessage({ export: blob } satisfies Reply, location.origin);
}

/** Put every poster into the page itself; one that can't be copied falls back to its placeholder. */
async function inlineImages(node: HTMLElement) {
	const all = [...node.querySelectorAll('img')];
	const shown = all.filter((i) => i.getClientRects().length);
	// hidden ones (the phone half of the week view) never load, and the library would wait for them
	for (const img of all) if (!shown.includes(img)) img.remove();
	await Promise.all(
		shown.map(async (img) => {
			try {
				// no-store: a copy cached by a normal <img> lacks the header that allows reading it
				const res = await fetch(img.src, {
					cache: 'no-store',
					referrerPolicy: 'no-referrer',
					signal: AbortSignal.timeout(15_000)
				});
				if (!res.ok) throw new Error(`${res.status}`);
				const data = await toDataUrl(await res.blob());
				img.loading = 'eager';
				img.src = data;
				await img.decode();
			} catch {
				img.dispatchEvent(new Event('error')); // Poster shows the title instead
			}
		})
	);
	await new Promise((r) => setTimeout(r, 50)); // let the placeholders render
}

const toDataUrl = (blob: Blob) =>
	new Promise<string>((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(reader.result as string);
		reader.onerror = () => reject(new Error('Could not read the image'));
		reader.readAsDataURL(blob);
	});

export function download(file: File) {
	const a = document.createElement('a');
	a.href = URL.createObjectURL(file);
	a.download = file.name;
	a.click();
	setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}
