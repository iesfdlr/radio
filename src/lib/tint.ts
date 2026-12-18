// Picks a vivid colour from an image by averaging its pixels weighted by saturation,
// then normalising lightness so it reads on both light and dark backgrounds.
export async function tintOf(src: string): Promise<string | null> {
	const image = new Image();
	image.src = src;
	try {
		await image.decode();
	} catch {
		return null;
	}
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 24;
	const context = canvas.getContext('2d', { willReadFrequently: true })!;
	context.drawImage(image, 0, 0, 24, 24);
	const { data } = context.getImageData(0, 0, 24, 24);

	let r = 0, g = 0, b = 0, total = 0;
	for (let i = 0; i < data.length; i += 4) {
		const max = Math.max(data[i], data[i + 1], data[i + 2]);
		const min = Math.min(data[i], data[i + 1], data[i + 2]);
		const weight = ((max - min) / 255) ** 2 + 0.01;
		r += data[i] * weight;
		g += data[i + 1] * weight;
		b += data[i + 2] * weight;
		total += weight;
	}
	const [h, s] = hsl(r / total, g / total, b / total);
	return `hsl(${Math.round(h)} ${Math.round(Math.max(s, 0.55) * 100)}% 60%)`;
}

function hsl(r: number, g: number, b: number) {
	r /= 255;
	g /= 255;
	b /= 255;
	const max = Math.max(r, g, b);
	const min = Math.min(r, g, b);
	const l = (max + min) / 2;
	if (max === min) return [0, 0, l];
	const d = max - min;
	const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
	const h =
		max === r ? ((g - b) / d + (g < b ? 6 : 0)) * 60 : max === g ? ((b - r) / d + 2) * 60 : ((r - g) / d + 4) * 60;
	return [h, s, l];
}
