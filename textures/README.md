# Tekstury planet

Wrzuć tu pliki tekstur o **dokładnie takich nazwach** (wielkość liter ma znaczenie na GitHub Pages).
Jeśli któregoś pliku brakuje, aplikacja działa dalej i używa prostej, kolorowej tekstury zastępczej.

| Plik | Ciało | Skąd (wszystkie są już w repozytorium) |
|---|---|---|
| `2k_sun.jpg` | Słońce | zrobiona w kodzie: ziarnistość i grupy plam (układ plam wymyślony) |
| `2k_mercury.jpg` | Merkury | MESSENGER, NASA/JHUAPL/USGS; barwy przygaszone z mapy o wzmocnionych kolorach |
| `2k_venus_surface.jpg` | Wenus (powierzchnia) | z modelu `wenus.glb` |
| `2k_mars.jpg` | Mars (Tryb 18, z daleka) | zmniejszona mapa z `mars/globe_mars.webp` |
| `2k_jupiter.jpg`, `2k_neptune.jpg` | Jowisz, Neptun | z modeli `.glb` |
| `2k_moon.jpg` (4096×2048) | Księżyc | z modelu `ksiezyc.glb` |
| `2k_saturn.jpg`, `2k_uranus.jpg` | Saturn, Uran | zrobione w kodzie: pasy w prawdziwych barwach, drobne szczegóły wymyślone |
| `2k_saturn_ring_alpha.png` | pierścienie Saturna | zrobione w kodzie z prawdziwych odległości (pierścienie C, B, A, F, przerwy Cassiniego i Enckego) |
| `2k_pluto.jpg`, `1k_charon.jpg` | Pluton, Charon | New Horizons, NASA/JHUAPL/SwRI/USGS |
| `2k_io.jpg`, `2k_europa.jpg`, `2k_ganymede.jpg`, `2k_callisto.jpg` | księżyce Jowisza | Voyager i Galileo, NASA/JPL/USGS |
| `1k_enceladus.jpg`, `1k_tethys.jpg`, `1k_dione.jpg`, `1k_rhea.jpg`, `1k_titan.jpg`, `1k_iapetus.jpg` | księżyce Saturna | Cassini, NASA/JPL/SSI/USGS |
| `2k_triton.jpg` | Tryton | Voyager 2, NASA/JPL/USGS |
| `1k_phobos.jpg` | Fobos | Viking, NASA/JPL/USGS |

## Mapy NASA / USGS (domena publiczna)
Mapy pochodzą z USGS Astrogeology i zostały zmniejszone do 2048×1024 albo 1024×512. Dwie rzeczy są **przybliżone**:
- **kolory** – wiele map jest czarno-białych (albo ma kolory wzmocnione); nadałem im barwy zbliżone do prawdziwych;
- **białe plamy** – części Plutona, Charona, Trytona i kilku innych księżyców żadna sonda nie sfotografowała
  (np. południe Plutona, północ Trytona). Te miejsca są wypełnione wymyśloną, pasującą powierzchnią.

## Tekstury z modeli 3D (już w repozytorium)
Księżyc, Wenus, Jowisz i Neptun mają tekstury przeliczone z modeli `.glb` (model ma własny rozkład tekstury,
więc kolor każdego punktu kuli został przepisany na zwykłą mapę równokątną 2:1, jak w pozostałych plikach).

## Chcesz inną teksturę?
Podmień plik na własny o tej samej nazwie (mapa równokątna 2:1). Gotowe mapy planet ma np. Solar System Scope
(<https://www.solarsystemscope.com/textures/>, CC BY 4.0 – trzeba podać autora). Wenus pokazuje powierzchnię; jeśli wolisz
chmury, pobierz stamtąd `2k_venus_atmosphere.jpg` i wpisz tę nazwę w tablicy `BODIES` w `main.js`.

## Jak wrzucić pliki na GitHub (bez wiersza poleceń)
Otwórz repozytorium na github.com, wejdź do folderu `textures`, kliknij **Add file → Upload files**,
przeciągnij pliki i kliknij **Commit changes** (na tej samej gałęzi, z której działa GitHub Pages).

## Ziemia i Mars jako kule (`modes/globe.js`)
| Plik | Zawartość | Źródło |
|---|---|---|
| `earth/globe_day.webp` | kolor Ziemi 4096×2048, alfa = chmury | NASA Blue Marble (październik, z pakietu npm `three-globe`, domena publiczna), barwy lekko ożywione, morza przemalowane; chmury z `earth_cloud8k_*`, nad Azją z Solar System Scope (CC BY 4.0) |
| `earth/globe_relief.jpg` | R, G = pochylenie terenu (góry przesadzone ok. 9×), B = woda / ląd / światła miast | wysokości: Terrain Tiles na AWS (SRTM, GMTED i inne); reszta z `earth_aux_4k.jpg` |
| `mars/globe_mars.webp` | kolor Marsa 4096×2048, alfa = cienkie chmury (wymyślone, tam gdzie bywają naprawdę) | mozaika Viking, NASA/JPL/USGS (domena publiczna); sztucznie niebieskie ciemne miejsca zmienione na naturalne barwy |
| `mars/globe_mars_relief.jpg` | R, G = pochylenie terenu | wysokości z lasera MOLA (Mars Global Surveyor), NASA/USGS |

## Ziemia z bliska – folder `earth/` (Tryby 13–15, już w repozytorium)
| Plik | Zawartość | Źródło |
|---|---|---|
| `earth_lum8k_*.jpg` (8 kafelków) | jasność powierzchni, 8192×4096 | NASA Blue Marble Next Generation, domena publiczna (ocean przyciemniony, bez rysunku dna) |
| `earth_color_2k.jpg` | kolor powierzchni, 2048×1024 | jw. |
| `earth_cloud8k_*.jpg` (8 kafelków) | prawdziwe chmury z 20 IV 2023, 8192×4096 | satelity NOAA GOES-16, GOES-18 i JMA Himawari-9 (NOAA Open Data na AWS); Europa, Afryka i bieguny: Solar System Scope (CC BY 4.0). Nad Syberią chmury usunięte |
| `earth_atlantic.webp` | wycinek 98°W–8°W, 5–50°N, ok. 2,4 km/piksel; kanał alfa = chmury | Blue Marble + GOES-16 |
| `earth_florida.webp`, `earth_yucatan.webp` | ok. 430 m/piksel; alfa = chmury | Sentinel-2 (ESA WorldCover 2021, CC BY 4.0) + GOES-16 |
| `earth_tongaisl.webp`, `earth_tonga.webp` | ok. 270 m i 1,1 km/piksel; alfa = chmury | jw., GOES-18 |
| `earth_siberia.webp` | 66–114°E, 46–66°N, ok. 0,9 km/piksel, bez chmur | Sentinel-2 (jw.); śnieg na rzekach i polanach dodany obliczeniowo |
| `earth_aux_4k.jpg` | kanały: R = światła miast nocą, G = chmury (zapas), B = ląd / woda | Solar System Scope (CC BY 4.0); three.js (MIT) – maska wody |
| `earth_day_4k.jpg` | Ziemia w dzień, 4096×2048 (Tryb 17) | Blue Marble |
| `earth_europa.webp` | 12°W–36°E, 40–62°N; alfa = chmury z 26 VI 2024 | Sentinel-2 (ESA WorldCover 2021) + NOAA VIIRS (NOAA-20) |
| `earth_karaiby.webp` | 92–58°W, 20°S–28°N; alfa = chmury z 20 IV 2023 | Sentinel-2 (ESA WorldCover 2021) + NOAA GOES-16 |
| `earth_pacyfik.webp`, `earth_pacyfikpd.webp` | Pacyfik na trasie rakiety; alfa = chmury z 20 IV 2023 | Blue Marble + NOAA GOES-18 |
| `earth_nowazelandia.webp`, `earth_australia.webp` | 142°E–170°W, 60–34°S i 112–156°E, 45–17°S; alfa = chmury z 20 IV 2023 | Sentinel-2 (jw.) + JMA Himawari-9 |
| `earth_indyjski.webp` | 76–120°E, 34°S–8°N; alfa = chmury z 4 X 2024 | jw. |
| `earth_indie.webp`, `earth_iran.webp` | 56–94°E, 2–34°N i 28–72°E, 22–58°N; alfa = chmury z 4 X 2024 | Sentinel-2 (jw.) + NOAA VIIRS (NOAA-20) |
| `earth_pomorze.webp` | 12,6–18,6°E, 52,6–55,8°N; alfa = chmury | jw. |

## Okolice Kołobrzegu – folder `kolobrzeg/` (Tryby 13, 15 i 19)
| Plik | Zawartość | Źródło |
|---|---|---|
| `bliz.webp`, `okolica.webp` | zdjęcia terenu z góry | Copernicus Sentinel-2 (2025) |
| `wysokosci.bin` | wysokości terenu | Copernicus DEM GLO-30 |
| `budynki.bin`, `maska.png` | bryły budynków, drogi, las, woda | Overture Maps / © OpenStreetMap contributors (ODbL); las i brzeg: ESA WorldCover 2021 |
| `drzewa.bin`, `drzewa.webp` | miejsca i wygląd drzew | rozmieszczone losowo w lesie z ESA WorldCover; obrazek zrobiony w kodzie |

Wymagane podpisy: „© OpenStreetMap contributors”, „Contains modified Copernicus Sentinel data 2025”, „© ESA WorldCover project / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium”.

## cosmos/
`droga_mleczna.webp` (dysk Drogi Mlecznej z góry), `pas_drogi_mlecznej.webp` (ten sam model widziany z miejsca Słońca)
i `galaktyki.webp` (16 galaktyk, 4 × 4) – obrazy policzone od zera dla tej aplikacji, bez cudzych zdjęć.
