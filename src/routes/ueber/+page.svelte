<script lang="ts">
	import { resolve } from '$app/paths';
	import Meta from '#lib/components/Meta.svelte';
	import { pageSeo } from '#lib/seo.ts';
	import coverBook01 from '#lib/assets/cover_book-01.webp';
	import coverBook02 from '#lib/assets/cover_book-02.webp';
	const books = [
		{
			title: 'Hey, hey, hey, Taxi!',
			authors: 'Saša Stanišić & Katja Spitzer',
			cover: coverBook01,
			href: 'https://www.mairisch.de/programm/sasa-stanisic-katja-spitzer-hey-hey-hey-taxi/'
		},
		{
			title: 'Hey, hey, hey, Taxi! 2',
			authors: 'Saša Stanišić, Nikolai Stanišić & Katja Spitzer',
			cover: coverBook02,
			href: 'https://www.mairisch.de/programm/sasa-stanisic-nikolai-stanisic-katja-spitzer-hey-hey-hey-taxi-2/'
		}
	];
</script>

<Meta {...pageSeo('ueber')} />

<section class="nk-section">
	<div class="nk-container max-w-prose">
		<header class="flex flex-col gap-3xs mb-xl text-center">
			<h1>Über das Projekt</h1>
		</header>

		<div class="nk-card flex flex-col gap-md">
			<div class="flex flex-col gap-sm text-lg">
				<p>
					Meine Tochter und ich haben die beiden „Hey, hey, hey, Taxi!“-Bücher zusammen gelesen –
					und wir lieben sie beide.
				</p>
				<p>
					Das Schönste an den Büchern: Sie laden dazu ein, sich eigene Taxi-Geschichten auszudenken.
					Genau das haben wir gemacht. Und irgendwann habe ich mich gefragt, ob es in anderen
					Familien, Kitas und Klassenzimmern wohl genauso ist.
				</p>
				<p>
					Deshalb gibt es diese Seite: einen <a href={resolve('/regeln')}>freien, offenen Ort</a>,
					an dem all diese Geschichten ein Zuhause finden und von allen gelesen und weitererzählt
					werden dürfen.
				</p>
				<p class="text-foreground-alt">– Sebastian</p>
			</div>

			<div class="flex flex-col gap-sm pt-md border-t border-border-card">
				<h2 class="text-xl font-bold">Die Bücher</h2>
				<p class="text-foreground-alt">
					Wenn du die Bücher noch nicht kennst: Lies sie! Sie sind im mairisch Verlag erschienen.
				</p>
				<ul class="flex flex-col gap-sm">
					{#each books as book (book.href)}
						<li class="nk-inset">
							<a
								href={book.href}
								target="_blank"
								rel="noopener noreferrer"
								class="flex items-center gap-md group"
							>
								<img
									src={book.cover}
									alt="Buchcover: {book.title}"
									width="780"
									height="1000"
									loading="lazy"
									class="w-24 h-auto shrink-0 rounded-sm shadow-md"
								/>
								<span class="flex flex-col gap-3xs">
									<span class="font-bold text-taxi-blue group-hover:underline">{book.title}</span>
									<span class="text-sm text-foreground-alt">{book.authors}</span>
									<span class="text-sm text-taxi-blue">Beim mairisch Verlag ansehen →</span>
								</span>
							</a>
						</li>
					{/each}
				</ul>
			</div>

			<div class="text-sm text-foreground-alt pt-md border-t border-border-card">
				<p>
					Diese Seite ist ein privates Fan-Projekt und kein offizielles Angebot des mairisch
					Verlags.
				</p>

				<p>Der Verlag findet die Idee aber toll und unterstützt sie. Danke!</p>
				<p>Danke auch an Katja Spitzer, für ihre Unterstützung und Ermutigung.</p>
			</div>
		</div>

		<div class="mt-lg flex flex-col sm:flex-row gap-sm justify-center">
			<a href={resolve('/lesen')} class="nk-button nk-button-primary"> Geschichten lesen </a>
			<a href={resolve('/einreichen')} class="nk-button nk-button-secondary">
				Geschichte einreichen
			</a>
		</div>
	</div>
</section>
