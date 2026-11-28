# Smernice za rad na projektu

## Projekat i poslovna pravila

IN Ketering je sajt za predstavljanje ponude, poručivanje obroka i slanje upita za ketering i individualnu ishranu. Tekst namenjen korisnicima je na srpskom, latinicom; sačuvati dijakritike i postojeći vizuelni stil. Cene su izražene u RSD.

- Online plaćanje nije implementirano i vlasnik je odustao od njega. Ne uvoditi ga niti ga predstavljati kao planiranu funkcionalnost bez nove izričite odluke vlasnika.
- Izbor „kartica” označava plaćanje pouzećem, prilikom isporuke, na bežičnom terminalu. Gotovina se takođe plaća prilikom isporuke. Sam izbor načina plaćanja ili slanje porudžbine ne znači da je ona plaćena.
- Stripe paketi i tekstovi koji pominju buduće online plaćanje su ostaci ranije pripreme, a ne opis aktuelnih zahteva. U relevantnim izmenama koristiti jasno i tačno objašnjenje plaćanja pri isporuci.

## Tehnologije i struktura

- Next.js 16 App Router, React 19 i JavaScript/JSX; `@/` pokazuje na `src/`. Stilovi su u CSS modulima i `src/app/globals.css`.
- `src/app/page.jsx`, `o-nama/`, `poruci/`, `ketering/` i `placanje/` sadrže javne stranice; zajedničke komponente su u `src/components/`.
- `src/app/poruci/page.jsx` priprema Daily Fuel i Fuel Builder porudžbine u `sessionStorage` pod ključem `pendingOrderDraft`, zatim vodi na `/placanje?draft=1`. Unique Fuel šalje upit direktno, uz opcioni dokument. `ketering/page.jsx` direktno šalje ketering upit.
- `src/app/placanje/page.jsx` prikuplja podatke i izbor gotovine ili kartice, pa šalje porudžbinu; uprkos nazivu stranice, ne obavlja online naplatu.
- `src/app/api/narudzbine/route.js` čita i kreira porudžbine u PostgreSQL bazi, obrađuje priloge i pokušava slanje emailova preko Nodemailer/Gmail. Neuspeh emaila ne poništava sačuvanu porudžbinu. `src/app/api/narudzbine/[id]/attachment/route.js` preuzima najnoviji prilog porudžbine, uključujući podršku za stariji zapis u bazi.
- `src/app/admin/` i `admin/pretplate/` prikazuju i filtriraju podatke o porudžbinama. `src/lib/seo.js`, `sitemap.js` i `robots.js` sadrže SEO podešavanja; javne slike su u `public/`.

## Podaci i bezbednost

- Lokalna konfiguracija je u `.env.local`: `DATABASE_URL`, `ADMIN`, `ADMIN_PWD`, `EMAIL_ADDRESS`, `EMAIL_PASSWORD` i `EMAIL_TO`. Ne objavljivati vrednosti ni sadržaj env fajlova. Baza je potrebna za stvarno testiranje API-ja; email konfiguracija je potrebna za slanje poruka.
- Osnovna šema je u `scripts/setup.sql`; sadrži i testni INSERT. API pri radu kreira ili prilagođava tabelu priloga. Porudžbine se čuvaju u tabeli `narudzbine`, a sadržaj u JSONB polju `porudzbina`. Pri promeni strukture očuvati čitanje postojećih i starijih formata u adminu i emailovima.
- Prilozi se čuvaju u `public/uploads/`, a metapodaci u bazi; ograničenje je 20 MB. Taj direktorijum je javno dostupan i ignorisan u Git-u, a lokalni fajlovi možda neće opstati na svim hosting platformama. Ne tretirati ga kao privatno ili trajno skladište.
- Postojeća prijava proverava kredencijale kroz `/api/auth`, a admin stanje čuva samo u `sessionStorage`. GET za porudžbine i ruta za priloge nemaju proveru autentifikacije na serveru. To nije pouzdana zaštita podataka kupaca; ne pretpostavljati suprotno pri izmenama ili puštanju u rad.
- Skripte `seed.js`, `insert-test.js` i `setup.sql` upisuju podatke, dok `check-db.js` i `test-db.js` mogu ispisati podatke kupaca. Ne pokretati ih nad produkcionom bazom radi rutinske provere i ne izlagati lične podatke u izlazu.

## Rad i provera

- Nikada ne pokretati testove; korisnik ih pokreće sam. Pri predaji navesti šta treba proveriti i da testovi nisu pokrenuti.
- Instalacija: `npm ci`. Lokalni razvoj: `npm run dev`; produkciona izgradnja: `npm run build` i po potrebi `npm run start`. Statička provera: `npm run lint`. U `package.json` trenutno nema test skripte.
- Za promene toka poručivanja korisniku navesti da proveri pripremu i prenos nacrta, izbor načina plaćanja, slanje i prikaz u adminu, kao i email kada su dostupni odgovarajuća baza i konfiguracija. Za Unique Fuel navesti i proveru priloga. Za vizuelne promene navesti proveru desktop i mobilnog prikaza.
- Izmene cena, ponude, šeme podataka i korisničkih poruka sprovoditi usklađeno kroz formular, API, admin i email gde se ti podaci koriste. Ne menjati stvarnu bazu niti slati stvarne emailove kao deo rutinske provere bez odgovarajućeg testnog okruženja.
