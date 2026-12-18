<script lang="ts">
	// Round cover with frequency bars radiating from its edge. The cover spins while playing
	// and swells with the bass; the bars take the colour sampled from the cover.
	let {
		analyser,
		playing,
		art,
		tint
	}: { analyser: AnalyserNode | null; playing: boolean; art: string; tint: string } = $props();

	let canvas: HTMLCanvasElement;
	let cover: HTMLDivElement;

	const BARS = 72; // per half; the ring is mirrored left and right
	const COVER = 0.62; // cover diameter as a share of the canvas

	$effect(() => {
		const context = canvas.getContext('2d')!;
		const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
		const levels = new Float32Array(BARS);
		let bins = new Uint8Array(0);
		let frame = 0;

		const draw = (now: number) => {
			const size = canvas.clientWidth;
			const scale = devicePixelRatio;
			if (canvas.width !== Math.round(size * scale)) {
				canvas.width = canvas.height = Math.round(size * scale);
			}
			context.setTransform(scale, 0, 0, scale, 0, 0);
			context.clearRect(0, 0, size, size);

			const live = playing && analyser !== null && !reduceMotion;
			if (live) {
				if (bins.length !== analyser!.frequencyBinCount) bins = new Uint8Array(analyser!.frequencyBinCount);
				analyser!.getByteFrequencyData(bins);
			}

			for (let i = 0; i < BARS; i++) {
				let target: number;
				if (live) {
					// Spread bars over the musical range on a curve, so bass does not take half the ring.
					const from = Math.floor(2 + Math.pow(i / BARS, 1.7) * bins.length * 0.62);
					const to = Math.max(from + 1, Math.floor(2 + Math.pow((i + 1) / BARS, 1.7) * bins.length * 0.62));
					let sum = 0;
					for (let b = from; b < to; b++) sum += bins[b];
					// Lift the treble, which is always quieter.
					target = Math.min(1, (sum / (to - from) / 255) * (0.85 + (i / BARS) * 0.6));
					target = target * target;
				} else {
					// At rest the ring breathes slowly; with reduced motion it stays still.
					target = reduceMotion ? 0.05 : 0.04 + 0.03 * Math.sin(now / 900 + i * 0.35);
				}
				levels[i] += (target - levels[i]) * (target > levels[i] ? 0.5 : 0.12);
			}

			const center = size / 2;
			const inner = (size * COVER) / 2 + size * 0.025;
			const reach = size / 2 - inner - 2;
			const width = Math.max(2, ((2 * Math.PI * inner) / (BARS * 2)) * 0.55);

			context.lineCap = 'round';
			context.lineWidth = width;
			context.strokeStyle = tint;
			context.shadowColor = tint;
			context.shadowBlur = live ? 14 : 0;
			for (let side = -1; side <= 1; side += 2) {
				for (let i = 0; i < BARS; i++) {
					const angle = -Math.PI / 2 + side * ((i + 0.5) / BARS) * Math.PI;
					const length = Math.max(width * 0.4, levels[i] * reach);
					context.globalAlpha = 0.35 + Math.min(levels[i] * 1.4, 0.65);
					context.beginPath();
					context.moveTo(center + Math.cos(angle) * inner, center + Math.sin(angle) * inner);
					context.lineTo(center + Math.cos(angle) * (inner + length), center + Math.sin(angle) * (inner + length));
					context.stroke();
				}
			}

			// The first bars are the bass: they make the cover swell on the beat.
			const bass = (levels[0] + levels[1] + levels[2] + levels[3]) / 4;
			cover.style.scale = String(1 + bass * 0.06);

			frame = requestAnimationFrame(draw);
		};
		frame = requestAnimationFrame(draw);
		return () => cancelAnimationFrame(frame);
	});
</script>

<div class="relative aspect-square w-full">
	<div
		class="absolute inset-[12%] rounded-full opacity-60 blur-3xl transition-colors duration-1000"
		style:background={tint}
	></div>
	<canvas bind:this={canvas} class="absolute inset-0 size-full" aria-hidden="true"></canvas>
	<div bind:this={cover} class="absolute inset-[19%]">
		<div
			class="spin ring-foreground/10 size-full overflow-hidden rounded-full shadow-2xl shadow-black/40 ring-1"
			style:animation-play-state={playing ? 'running' : 'paused'}
		>
			<img src={art} alt="" class="bg-muted size-full object-cover" />
		</div>
		<!-- Spindle hole, so the spinning cover reads as a record. -->
		<div class="bg-background ring-foreground/15 absolute top-1/2 left-1/2 size-[9%] -translate-1/2 rounded-full ring-4"></div>
	</div>
</div>

<style>
	.spin {
		animation: spin 24s linear infinite;
	}
	@keyframes spin {
		to {
			rotate: 360deg;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.spin {
			animation: none;
		}
	}
</style>
