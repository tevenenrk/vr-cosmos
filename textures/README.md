# Tekstury planet

Wrzuć tu pliki tekstur o **dokładnie takich nazwach** (wielkość liter ma znaczenie na GitHub Pages).
Jeśli któregoś pliku brakuje, aplikacja działa dalej i używa prostej, kolorowej tekstury zastępczej.

| Plik                        | Ciało              | Skąd pobrać |
|-----------------------------|--------------------|-------------|
| `2k_sun.jpg`                | Słońce             | Solar System Scope |
| `2k_mercury.jpg`            | Merkury            | Solar System Scope |
| `2k_venus_surface.jpg`      | Wenus (powierzchnia) | **w repozytorium** – z modelu `wenus.glb` |
| `2k_earth_daymap.jpg`       | Ziemia             | Solar System Scope |
| `2k_mars.jpg`               | Mars               | **w repozytorium** – z modelu `mars.glb` |
| `2k_jupiter.jpg`            | Jowisz             | **w repozytorium** – z modelu `Jowisz.glb` |
| `2k_saturn.jpg`             | Saturn             | Solar System Scope |
| `2k_saturn_ring_alpha.png`  | Pierścienie Saturna| Solar System Scope |
| `2k_uranus.jpg`             | Uran               | Solar System Scope |
| `2k_neptune.jpg`            | Neptun             | **w repozytorium** – z modelu `neptun.glb` |
| `2k_pluto.jpg`              | Pluton             | NASA (patrz niżej) |
| `2k_moon.jpg`               | Księżyc (4096×2048)| **w repozytorium** – z modelu `ksiezyc.glb` |

## Tekstury z modeli 3D (już w repozytorium)
Księżyc, Wenus, Mars, Jowisz i Neptun mają tekstury przeliczone z modeli `.glb` (model ma własny rozkład tekstury,
więc kolor każdego punktu kuli został przepisany na zwykłą mapę równokątną 2:1, jak w pozostałych plikach).
Mars w modelu ma biegun wzdłuż osi X – przy przeliczaniu kula została obrócona tak, żeby czapy polarne były u góry i u dołu.

## Solar System Scope (CC BY 4.0)
1. Wejdź na <https://www.solarsystemscope.com/textures/>.
2. Przy każdej planecie kliknij wersję **2K** (2048×1024). Pliki mają już właściwe nazwy (np. `2k_mars.jpg`).
3. Licencja CC BY 4.0 wymaga podania autora. W README projektu jest już wpis:
   „Tekstury: Solar System Scope (solarsystemscope.com), CC BY 4.0”.

Wenus pokazuje powierzchnię (z modelu). Chcesz zamiast niej chmury? Pobierz `2k_venus_atmosphere.jpg` z Solar System Scope
i wpisz tę nazwę w tablicy `BODIES` w `main.js`.

## Pluton (NASA)
Solar System Scope nie ma Plutona. Użyj mapy z misji New Horizons (NASA/JHUAPL/SwRI, domena publiczna), np.
z <https://science.nasa.gov/> (szukaj „Pluto global map”) albo z USGS Astrogeology
(„Pluto New Horizons Global Mosaic”). Zmniejsz ją do 2048×1024 (np. w darmowym <https://www.photopea.com/>),
zapisz jako JPG i nazwij `2k_pluto.jpg`.

## Jak wrzucić pliki na GitHub (bez wiersza poleceń)
Otwórz repozytorium na github.com, wejdź do folderu `textures`, kliknij **Add file → Upload files**,
przeciągnij pliki i kliknij **Commit changes** (na tej samej gałęzi, z której działa GitHub Pages).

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

Wymagany podpis: „© ESA WorldCover project / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium”.
