// The login code email, dressed like the site: the dark stage, the mint of the live badge,
// the three-bar mark and Geist. Email clients only get tables, inline styles and pixels.
import { Body, Container, Head, Heading, Html, Preview, Section, Tailwind, Text, pixelBasedPreset } from 'react-email';

export type LoginCodeProps = {
	otp: string;
	minutes: number;
};

// Mirrors the site's dark tokens in layout.css.
const colors = {
	stage: '#161616',
	card: '#232323',
	well: '#303030',
	ink: '#ffffff',
	muted: '#b4b4b4',
	mint: '#a1ffcb',
	line: '#3a3a3a'
};

// Geist only loads in clients that accept web fonts (Apple Mail, iOS); the rest fall back.
const sans = "'Geist', 'Helvetica Neue', Helvetica, Arial, sans-serif";
const mono = "'Geist Mono', ui-monospace, Menlo, Consolas, monospace";

/** The brand mark from brand.svelte, rebuilt as blocks because email clients drop inline SVG. */
function Mark() {
	return (
		<div>
			{[22, 14, 8].map((width, i) => (
				<div
					key={width}
					style={{
						width: `${width}px`,
						height: '5px',
						borderRadius: '3px',
						backgroundColor: colors.mint,
						marginTop: i ? '2px' : 0
					}}
				/>
			))}
		</div>
	);
}

export default function LoginCode({ otp, minutes }: LoginCodeProps) {
	return (
		<Html lang="es">
			<Tailwind
				config={{
					presets: [pixelBasedPreset],
					theme: { extend: { colors, fontFamily: { sans: [sans], mono: [mono] } } }
				}}
			>
				<Head>
					<meta name="color-scheme" content="dark" />
					<meta name="supported-color-schemes" content="dark" />
					<link
						rel="stylesheet"
						href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500&family=Geist+Mono:wght@500&display=swap"
					/>
				</Head>
				<Body className="bg-stage m-0 py-10 font-sans text-ink">
					<Preview>{`${otp} es tu código para Radio FDLR`}</Preview>
					<Container className="mx-auto max-w-[480px] px-4">
						<Section className="pb-6">
							<table role="presentation" cellPadding={0} cellSpacing={0}>
								<tbody>
									<tr>
										<td className="pr-[10px] align-middle">
											<Mark />
										</td>
										<td className="align-middle text-[20px] leading-none font-medium tracking-[-0.6px] text-ink">
											Radio FDLR
										</td>
									</tr>
								</tbody>
							</table>
						</Section>

						<Section className="bg-card rounded-[12px] border border-solid border-line px-8 py-8">
							<Heading as="h1" className="m-0 text-[36px] leading-none font-medium tracking-[-1.6px] text-ink">
								Tu código para entrar
							</Heading>
							<Text className="mt-4 mb-6 text-[16px] leading-[24px] text-muted">
								Escríbelo en la página de acceso para escuchar Radio IES Fernando de los Ríos.
							</Text>
							<Section className="bg-well rounded-[12px] py-5 text-center">
								<Text className="m-0 font-mono text-[40px] leading-none font-medium tracking-[10px] text-mint pl-[10px]">
									{otp}
								</Text>
							</Section>
							<Text className="mt-6 mb-0 text-[14px] leading-[22px] text-muted">
								Caduca en {minutes} minutos. Si no lo has pedido tú, ignora este correo: nadie podrá entrar sin el código.
							</Text>
						</Section>

						<Text className="mt-6 mb-0 text-center text-[13px] leading-[20px] text-muted">
							Radio IES Fernando de los Ríos
						</Text>
					</Container>
				</Body>
			</Tailwind>
		</Html>
	);
}

LoginCode.PreviewProps = { otp: '482913', minutes: 10 } satisfies LoginCodeProps;
