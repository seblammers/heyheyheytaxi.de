<script lang="ts">
	import { resolve } from '$app/paths';
	import Meta from '#lib/components/Meta.svelte';
	import { pageSeo } from '#lib/seo.ts';
	import { site } from '#lib/site.ts';
	import { socialChannels } from '#lib/config.ts';

	// Same URL the feed uses for its self link, so readers always get the canonical one
	const feedUrl = `${site.url}/rss.xml`;

	let linkCopied = $state(false);

	function handleCopyLink() {
		navigator.clipboard.writeText(feedUrl).then(() => {
			linkCopied = true;
			setTimeout(() => {
				linkCopied = false;
			}, 2000);
		});
	}
</script>

<Meta {...pageSeo('taxi-funk')} />

<section class="nk-section">
	<div class="nk-container max-w-prose">
		<header class="flex flex-col gap-sm mb-xl text-center">
			<h1>Taxi-Funk</h1>
			<p class="text-lg">
				Bleib mit uns in Kontakt. Wir funken auf verschiedenen Kanälen: Folge uns auf Bluesky,
				Mastodon oder Instagram, oder hol dir unseren RSS-Feed.
			</p>
		</header>

		<div class="nk-card flex flex-col gap-md">
			<div class="flex flex-col gap-3xs">
				<h2 class="text-xl font-bold">Ein Kanal reicht</h2>
				<p class="text-foreground-alt">
					Egal, welchen Kanal du einstellst: Sobald eine neue Geschichte losfährt, funken wir dir
					Bescheid. Du musst also nicht ständig nachschauen, ob es etwas Neues gibt. Such dir
					einfach den Kanal aus, den du sowieso schon benutzt.
				</p>
			</div>

			<ul class="flex flex-col gap-xs">
				<!-- eslint-disable svelte/no-navigation-without-resolve -- external profile URLs -->
				{#each socialChannels as channel (channel.href)}
					<li class="nk-inset flex flex-col sm:flex-row sm:items-center sm:justify-between gap-xs">
						<div class="flex flex-col">
							<span class="font-bold">{channel.label}</span>
							<span class="text-sm text-foreground-alt break-all">{channel.handle}</span>
						</div>
						<a
							href={channel.href}
							target="_blank"
							rel="me noopener"
							class="nk-button nk-button-sm nk-button-primary"
						>
							Auf {channel.label} folgen
						</a>
					</li>
				{/each}
				<!-- eslint-enable svelte/no-navigation-without-resolve -->
				<li class="nk-inset flex flex-col sm:flex-row sm:items-center sm:justify-between gap-xs">
					<div class="flex flex-col">
						<span class="font-bold">RSS-Feed</span>
						<span class="text-sm text-foreground-alt">Ganz ohne Konto</span>
					</div>
					<a href="#rss" class="nk-button nk-button-sm nk-button-primary">So geht's</a>
				</li>
			</ul>

			<div class="flex flex-col gap-3xs pt-md border-t border-border-card">
				<h2 class="text-xl font-bold">Funk weitergeben</h2>
				<p class="text-foreground-alt">
					Dir gefällt eine Geschichte? Dann teil unsere Beiträge auf deinem Lieblingskanal. Je mehr
					Leute mithören, desto mehr Geschichten kommen zusammen. Danke fürs Weitersagen!
				</p>
			</div>
		</div>

		<div id="rss" class="nk-card flex flex-col gap-md mt-lg scroll-mt-lg">
			<div class="flex flex-col gap-3xs">
				<h2 class="text-xl font-bold">Was ist RSS?</h2>
				<p class="text-foreground-alt">
					RSS ist so etwas wie ein Briefkasten für Internetseiten. Du sagst einer App einmal, welche
					Seiten du gerne liest. Ab dann schaut die App für dich nach, ob es etwas Neues gibt, und
					zeigt es dir an.
				</p>
				<p class="text-foreground-alt">
					Du brauchst dafür kein Konto und musst uns keine E-Mail-Adresse geben. Wir erfahren nicht
					einmal, dass du den Feed liest.
				</p>
			</div>

			<div class="flex flex-col gap-sm pt-md border-t border-border-card">
				<h2 class="text-xl font-bold">So geht's</h2>
				<ol class="flex flex-col gap-3xs list-decimal text-foreground-alt ml-md">
					<li>
						<strong>Hol dir eine RSS-App.</strong> Das nennt man auch Feedreader. Ein paar Beispiele findest
						du weiter unten.
					</li>
					<li><strong>Kopier den Link zu unserem Feed:</strong></li>
				</ol>
				<div class="flex flex-col sm:flex-row sm:items-center gap-xs">
					<code class="flex-1 px-sm py-xs bg-background-alt rounded text-sm font-mono break-all">
						{feedUrl}
					</code>
					<button
						type="button"
						onclick={handleCopyLink}
						class="nk-button nk-button-sm nk-button-primary"
					>
						{linkCopied ? '✓ Kopiert' : 'Kopieren'}
					</button>
				</div>
				<ol start="3" class="flex flex-col gap-3xs list-decimal text-foreground-alt ml-md">
					<li>
						<strong>Füg den Link in deiner App ein.</strong> Meistens gibt es dafür einen Knopf wie „Feed
						hinzufügen“ oder ein großes Plus.
					</li>
					<li><strong>Fertig!</strong> Ab jetzt landen neue Geschichten direkt in deiner App.</li>
				</ol>
				<p class="text-foreground-alt">
					Übrigens: Viele Apps finden den Feed auch von allein. Dann reicht es, wenn du einfach
					<strong>{site.url.replace(/^https?:\/\//, '')}</strong> eingibst.
				</p>
			</div>

			<div class="flex flex-col gap-sm pt-md border-t border-border-card">
				<h2 class="text-xl font-bold">Welche App soll ich nehmen?</h2>
				<p class="text-foreground-alt">
					Das ist ganz dir überlassen, es gibt viele gute. Hier ein paar, die wir mögen:
				</p>
				<div class="nk-inset flex flex-col gap-3xs">
					<h3 class="font-bold">Auf dem Handy oder Computer</h3>
					<p class="text-foreground-alt">
						NetNewsWire (für iPhone, iPad und Mac), Feeder (für Android) oder Thunderbird (für
						Windows, Mac und Linux). Alle drei sind kostenlos.
					</p>
				</div>
				<div class="nk-inset flex flex-col gap-3xs">
					<h3 class="font-bold">Im Browser</h3>
					<p class="text-foreground-alt">
						Feedly oder Inoreader. Dafür musst du dich dort allerdings anmelden.
					</p>
				</div>
				<p class="text-foreground-alt">
					Bist du noch ein Kind? Dann frag am besten deine Eltern, ob sie dir beim Einrichten
					helfen.
				</p>
			</div>

			<div class="nk-inset text-sm text-foreground-alt">
				<p>
					Klappt etwas nicht oder hast du noch Fragen?
					<a href={resolve('/kontakt')}>Schreib uns</a>.
				</p>
			</div>
		</div>

		<div class="mt-lg flex flex-col gap-3xs text-center">
			<a href={resolve('/lesen')} class="nk-button nk-button-primary">Geschichten lesen</a>
			<a href={resolve('/einreichen')} class="text-taxi-blue hover:underline text-sm">
				Selbst eine Geschichte einreichen →
			</a>
		</div>
	</div>
</section>
