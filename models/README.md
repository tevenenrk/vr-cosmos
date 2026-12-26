# Modele 3D

| Plik | Do czego | Skąd |
|---|---|---|
| `earth.glb` | **już nieużywany** – kontynenty na nim były wymyślone; Ziemię rysuje teraz `modes/globe.js` z prawdziwych map | Meshy AI („Earth from Space”), uproszczony: 340 tys. → 30 tys. trójkątów, 3,6 MB |
| `small_planet.glb` | planeta z ludzikami (Tryb 3) | Meshy AI („small planet”), uproszczony: 636 tys. → 190 tys. trójkątów, oryginalna tekstura 2K, kwantyzacja, 7,8 MB |
| `person.glb` | ludzik ze szkieletem: chód (Tryb 3) i stanie (człowiek w Trybie 6) | Meshy AI „Industrial Technician” (release `ludz`), 83 MB → 1,1 MB: tekstura 8192² PNG → 1024² JPEG, 33 tys. → 10 tys. trójkątów, zostawione animacje `Walking` i `Idle_11`, materiał matowy (było: metal) |
| `person_moves.bin` | 35 ruchów ludzika (taniec, salto, siadanie, upadki…) i dwie prostsze wersje jego siatki do rysowania z daleka | ruchy nagrane z programu `procanim` z paczki `ASSETY_VR` autora projektu, 0,5 MB |
| `assets/*.glb` | 21 lekkich modeli (razem 6,5 MB): budynki, auta i samoloty na planecie (Tryb 3), spadający meteoryt, wieża Eiffla i Everest (Tryby 5 i 6), wirus, DNA, włos, mrówka, mysz, Fobos i Amaltea (Tryb 6) | paczka `ASSETY_VR` od autora projektu (Meshy AI); uproszczone do 3,5–40 tys. trójkątów, tekstury WebP, kompresja meshopt; przód = +Z, podstawa na y = 0, wymiary w metrach |
| `assets/baza_3.glb`, `assets/mysliwiec_kosmiczny.glb`, `assets/kokpit_mysliwca.glb` | baza na Księżycu (Tryb 17), statek i jego kokpit (Tryb 22) | ta sama paczka, razem 2,9 MB |

Jeśli któregoś pliku brakuje, aplikacja działa dalej: rysuje proste kształty z kodu.

## Ludzik (`person.glb`)
- Format: `.glb` ze szkieletem (rig) i animacją chodu. Animacja jest wybierana po nazwie zawierającej „walk”
  (stała `PERSON_ANIMATION` w `main.js`); jeśli takiej nie ma, użyta zostanie pierwsza.
- Wzrost i ustawienie stóp na ziemi są dopasowywane automatycznie. Jeśli ludzik „idzie bokiem”, zmień
  `PERSON_MODEL_YAW_DEG` (np. 90 lub 180).
- Na planecie chodzi 30 kopii, więc model musi być lekki: najlepiej **do ~10 tys. trójkątów** i tekstura 1K.
- Nowego ludzika najłatwiej podmienić, dodając plik do Release na GitHubie (jak `ludz`) – przygotuję go tak samo.

## Jak zmniejszyć model (Quest ma ograniczoną moc)
Użyłem darmowego narzędzia **gltf-transform** (wymaga Node.js):
```
npx @gltf-transform/cli simplify wejście.glb uproszczony.glb --ratio 0.1 --error 0.004
npx @gltf-transform/cli jpeg uproszczony.glb wynik.glb --quality 82
npx @gltf-transform/cli resize wynik.glb wynik-1k.glb --width 1024 --height 1024   # opcjonalnie: mniejsze tekstury
```
Bez instalowania czegokolwiek można to zrobić w przeglądarce na <https://gltf.report/> (zakładka „Script”).
