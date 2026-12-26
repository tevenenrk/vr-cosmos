# Układ Słoneczny VR (WebXR, Meta Quest 3 / 3S)

Interaktywny Układ Słoneczny w goglach VR, działający w przeglądarce **Meta Quest Browser**.
Nie trzeba nic instalować w goglach: wystarczy otworzyć stronę i kliknąć **ENTER VR**.

**Dwa języki / two languages:** polski i angielski. Zmiana: przycisk „English” / „Polski” na stronie albo w menu
głównym (strona wczytuje się od nowa, w goglach trzeba jeszcze raz nacisnąć **ENTER VR**). Link od razu po angielsku:
`?lang=en`.

**Pomoc w każdym trybie:** przycisk **„Pomoc ?”** w menu (na PC także klawisz **H**). Pokazuje, co można w danym trybie
robić i jak. W goglach obok menu pojawia się panel z rysunkiem kontrolerów: naciskany przycisk świeci na zielono,
a wypróbowana czynność dostaje „✓”.

Dwadzieścia dwa tryby. Po uruchomieniu widzisz **menu główne** z kafelkami trybów – wskaż kafelek i naciśnij spust.
W trybie przycisk **◀ Menu główne** (na PC: **Esc**) wraca do wyboru; wtedy pamięć karty graficznej zajęta przez
tryb (tekstury, siatki) jest zwalniana, a następne wejście buduje tryb od nowa (jak po **Reset**):

- **Tryb 1 – Model:** cały układ do orbity Plutona w prawdziwej skali, z księżycami i pierścieniami.
  Planety krążą po eliptycznych orbitach (prawa Keplera) i obracają się wokół osi, księżyce krążą wokół planet.
  Czas można przyspieszać, zwalniać i zatrzymać. Układ da się trzymać w dłoni albo dolecieć do pojedynczej
  planety; po przelocie planeta jest „trzymana” przed Tobą (B puszcza/łapie ją z powrotem), a gałką lewo/prawo
  obracasz cały układ wokół niej, a lewą gałką także w drugiej osi (z góry i z dołu).
- **Tryb 2 – Planety:** Słońce, 8 planet, Pluton i 9 największych księżyców **w prawdziwych proporcjach**
  (1 cm = 1274 km, więc Słońce ma ok. 11 m średnicy). Wszystkie leżą jako **miniatury w galerii** (dwie półki
  przed Tobą); wyciągnięte z galerii rosną do prawdziwej wielkości (także Słońce), odłożone z powrotem maleją.
  Wyciągnięte można chwytać, rzucać, skalować i **przecinać nożem** (warstwy wnętrza zgodne z wiedzą naukową).
  **Stań na powierzchni:** wskaż planetę i naciśnij **X** – stoisz dokładnie w punkcie, w który celowałeś,
  a inne wyciągnięte ciała widzisz na niebie tak, jak je ustawiłeś (kierunek i wielkość kątowa z tego miejsca).
- **Tryb 3 – Ludziki:** planeta generowana w kodzie (średnica 1 m): kontynenty, góry, plaże, śnieżne szczyty
  i czapy polarne, ocean, 450 drzewek i chmurki. Chodzi po niej 30 ludzików z modelu 3D (1 cm wzrostu):
  chodzą, biegają, rozglądają się, machają w Twoją stronę, kucają, podchodzą do siebie i rozmawiają w parach
  i grupkach. Planetę chwytasz jak przedmiot (z daleka przylatuje do ręki). Planeta krąży po orbicie wokół Słońca,
  a Ty lecisz razem z nią: daleko w tle (kilkaset metrów) przesuwają się Słońce, inne planety i linie ich orbit.
  Jest dzień i noc. **Temperatura:** −30°C (epoka lodowa), 15°C, 40°C, 80°C (oceany parują, ludzie chowają się
  w domach), 300°C (jak Wenus); chmury i atmosfera (poświata wokół planety) zmieniają się razem z temperaturą.
  **Scenariusze:** zderzenie płyt tektonicznych (rosną góry) i trzęsienie ziemi, erupcja wulkanu (lawa spływa
  i stygnie), tornado, tsunami, meteoryt (najpierw kilka sekund ostrzeżenia: tor lotu i miejsce uderzenia),
  start rakiety (znacznik, odliczanie, orbita, ucieczka w kosmos), **Astronauta** (ten sam lot z wnętrza kabiny
  rakiety; po locie wracasz na swoje miejsce), efekt cieplarniany (CO₂ zatrzymuje ciepło).
  Zjawiska są bliższe prawdy (`modes/m3fx.js`): meteoryt świeci w powietrzu, robi błysk, kulę ognia i grzyb, wyrzuca
  skały po łukach, fala uderzeniowa kładzie drzewa, a krater ma wał, środkową górkę i stygnące stopione skały; lawa
  płynie w dół po rzeźbie terenu i zastyga; przy zmianie temperatury śnieg i lód rosną od biegunów i gór, trawa żółknie,
  morza parują i odsłaniają dno.
  Z bliska planeta wygląda jak miejsce: gładka linia brzegu, turkusowe płycizny, fale z pianą i mokry piasek, kępy trawy,
  świerki i drzewa liściaste kołyszące się na wietrze. Z poziomu ludzika niebo jest błękitne w dzień, czerwone o zachodzie,
  a nocą widać gwiazdy. Dom, który zasłania śledzonego ludzika, robi się w tym miejscu przezroczysty.
  Ludziki reagują: patrzą na zdarzenie, chowają się w domach, uciekają pod górę przed tsunami, przychodzą
  popatrzeć na start rakiety i machają.
  Mają 35 ruchów (`modes/moves.js`, plik `models/person_moves.bin`): sami z siebie przeciągają się, siadają, tańczą
  albo rozmawiają gestami; na mrozie trzęsą się z zimna, w upale ocierają pot, fala uderzeniowa ich przewraca,
  a po udanym starcie rakiety biją brawo. Mali i dalecy ludzicy są rysowani prościej (3000 albo 900 trójkątów).
  Ludziki idą po rzeźbie terenu (góry, doliny) i omijają morza. Na planecie są 2 wioski (kościół, domy z dachówką)
  i miasteczko (biurowce, bloki, domy) – większość ludzików tam mieszka i do nich wraca. Każda ma okrągłą ulicę,
  po której jeżdżą auta (hamują przed ludzikami, radiowóz miga światłem), a nad planetą latają dwa samoloty.
  Jest też wulkan z lawą w kraterze i dymem, chmura burzowa z deszczem
  i błyskawicami, a wokół krąży księżyc i sztuczny satelita (na sztywno związane z planetą).
  **Kamera za ludzikiem:** wybierz ludzika, a planeta ustawi się tak, że stoi on przed Tobą (powiększony),
  a świat kręci się pod jego stopami. Słońce i planety na niebie widać także wtedy (i zachodzi Słońce!).
- **Tryb 4 – Obiekty:** czarna dziura, pulsar, biały karzeł, Ziemia (dla porównania) i kometa. Są w wygodnych rozmiarach, a prawdziwe
  rozmiary podają tabliczki. Pulsar i białego karła można przeciąć.
  Obraz czarnej dziury jest liczony, a nie namalowany: dla każdego punktu sprawdzamy, jak grawitacja zagina promień
  światła (`modes/looks.js`), dlatego tył dysku widać nad i pod dziurą, a strona lecąca ku Tobie jest jaśniejsza.
- **Tryb 5 – Podróż (od człowieka do całego kosmosu):** jedna ciągła skala, tylko przybliżanie i oddalanie
  (bez obracania). Startujesz obok człowieka przed wejściem na **molo w Kołobrzegu** (1 m = 1 m). Pod Tobą maleje prawdziwe
  miejsce: plaża, molo, budynki i port ze zdjęć satelitarnych, potem Pomorze, Polska, Europa i cała Ziemia z chmurami
  i atmosferą – to jedna scena bez podmian obrazka (`modes/journey-earth.js`). Im wyżej jesteś, tym dalsze miasta i morza
  są podpisane. Po drodze mijasz autobus, wieżę Eiffla i Mount Everest (postawione tu tylko dla porównania wielkości) →
  niebo ciemnieje, pojawiają się gwiazdy → mijasz Księżyc tuż obok, po prawej (w prawdziwej odległości od Ziemi; przy
  mijaniu jest powiększony) → Układ Słoneczny: planety jako kulki z prawdziwą powierzchnią na podpisanych orbitach
  (z daleka powiększone, żeby było je widać), pas planetoid i pas Kuipera → najbliższe gwiazdy i pas Drogi Mlecznej na niebie →
  cała Droga Mleczna z ramionami, pyłem i gwiazdami → Grupa Lokalna i ponad tysiąc galaktyk → sieć kosmiczna aż po cały
  obserwowalny Wszechświat (kula o średnicy ok. 93 mld lat św., na brzegu promieniowanie tła). Pajęczyna ma kilka
  poziomów: każdy drobniejszy leży wzdłuż włókien grubszego, więc przy oddalaniu włókna płynnie wtapiają się w większe.
  Pas na niebie, dysk i gwiazdy Galaktyki pochodzą z jednego modelu, dlatego przechodzą w siebie bez przeskoku.
  Podpisy nie nakładają się na siebie: zostaje ważniejszy. Wszystko, czego potrzebuje karta graficzna, jest
  przygotowywane przy wejściu w tryb, żeby lot się nie zacinał.
  W pięciu miejscach lot sam zwalnia na kilka sekund: mijany Księżyc, cały Układ Słoneczny przed Tobą, gwiazdy
  mijające Cię koło głowy, cała Droga Mleczna i mijane galaktyki. Na pasku „Człowiek → Kosmos” w menu można te zwolnienia
  przesuwać, dodawać, usuwać, zmieniać ich siłę i długość oraz zapisać swoje ustawienie. Na środku widoku jest człowiek (aż widać całą Ziemię), potem Ziemia, a od
  Drogi Mlecznej – ona.
- **Tryb 6 – Skala:** podróż przez 33 rzędy wielkości, od atomu (0,1 nm) przez DNA, wirusa, bakterię, włos,
  mrówkę, mysz, człowieka, autobus, płetwala, wieżę Eiffla, Everest, księżyce, Ziemię, Jowisza, Słońce, Betelgezę,
  Układ Słoneczny, heliosferę, obłok Oorta, najbliższe gwiazdy, Plejady, Bąbel Lokalny i ramię Oriona po Drogę
  Mleczną i Grupę Lokalną galaktyk (39 obiektów). Kliknij obiekt – gałką obracasz się wokół niego i oglądasz
  inne skale „z jego perspektywy”; zoom działa dalej, ponowne kliknięcie wraca do zwykłego widoku.
- **Tryb 7 – Grawitacja (czasoprzestrzeń):** stoisz cały czas w środku siatki – 3D (linie z każdej strony) albo
  płachty 2D, której wysokość ustawiasz. Na **półce** leżą Księżyc, Mars, Wenus, Ziemia, Neptun, Saturn, Jowisz, Słońce,
  gwiazda neutronowa, czarna dziura i para czarnych dziur (wysyła fale grawitacyjne). Dopiero włożone w pole wyginają
  siatkę. Domyślnie **stoją w miejscu**; po włączeniu **ruchu** przyciągają się nawzajem, krążą i zderzają. Prędkość
  i kierunek nadajesz rzutem ręki, strzałką przy obiekcie (linia pokazuje przyszły tor) albo przyciskiem **Na orbity**.
  Kolor linii: niebieski = płasko, żółty/czerwony = mocne zakrzywienie (tam czas płynie wolniej; podpisy mówią o ile).
  Efekt jest mocno przesadzony, żeby było go widać. **Sondy-bliźniaki:** dwa statki z zegarami – postaw jeden przy
  czarnej dziurze, drugi daleko i porównaj, ile lat minęło każdemu.
- **Tryb 8 – Światło (prędkość światła):** statek przelatuje wzdłuż miarki z prędkością 0,1–0,999 prędkości
  światła (światło jest tu „zwolnione” do 2 m/s, żeby było widać, jak leci). Statek jest krótszy γ razy,
  a jego **zegar świetlny** (błysk odbijający się między lusterkami) tyka γ razy wolniej – z Twojego punktu
  widzenia błysk leci po skosie, więc dłuższą drogą. Pod torem stoi ten sam statek w spoczynku do porównania,
  a tablica pokazuje Twój zegar i zegar statku. **Widok z pokładu:** tak widzi kosmos załoga – aberracja
  światła (gwiazdy skupiają się przed statkiem, mijane bramki się wyginają) i efekt Dopplera (z przodu barwy
  przesunięte ku niebieskiemu i jaśniejsze, z tyłu ku czerwieni i ciemniejsze; kolorowe lampki zmieniają
  kolor albo znikają w podczerwieni/nadfiolecie).
- **Tryb 9 – Atom:** chmury prawdopodobieństwa elektronów. Orbitale 1s, 2s, 2p, 3s, 3p, 3d, 4f (z wariantami
  kształtu, np. pz/px/py), każdy punkt to jedno możliwe położenie elektronu wylosowane z |ψ|² (funkcje falowe
  atomu wodoru); kolor = znak funkcji falowej. Pierwiastki H, He, Li, C, O, Ne, Na – zajęte orbitale wg
  konfiguracji (kolor = powłoka). Biały błysk pokazuje, gdzie „zmierzylibyśmy” elektron w danej chwili.
  Dla porównania stary model Bohra (elektrony na torach jak planety).
- **Tryb 10 – Historia atomu:** animacja przed Tobą (kamera stoi w miejscu): 13,8 mld lat jednego protonu –
  od Wielkiego Wybuchu do Twojego ciała, w 16 rozdziałach. Kwarki łączą się w proton → pierwsze minuty (hel) →
  pierwsze atomy (wodór, promieniowanie tła) → ciemne wieki → pierwsza gwiazda → fuzja: hel, a potem węgiel
  (nasz proton staje się jednym z 6 protonów węgla) → supernowa → miliardy lat w Galaktyce → kolejna gwiazda
  (czerwony olbrzym, mgławica planetarna) → narodziny Słońca → Ziemia i Księżyc (CO₂ z wulkanu) → pierwsze
  komórki przy kominach na dnie oceanu → wapień, płyty i wulkany (obieg węgla) → paproć i dinozaur → pszenica
  i chleb → Ty (białko mięśnia). Obraz (`modes/atom-fx.js`): 30 tys. punktów (w goglach 20 tys.) liczonych przez kartę
  graficzną, które przelatują z kształtu jednego rozdziału w następny; niebo zmienia się z epoką (gorąca plazma wszędzie
  dookoła, potem ciemność bez gwiazd, ocean, dzień); gwiazdy z wrzącą powierzchnią, supernowa i mgławica z włóknami,
  Galaktyka z prawdziwej mapy, dzieląca się komórka, przekrój skorupy ziemskiej, las z zauropodem, dojrzewający łan.
  Nasz atom świeci złotem i zostawia ślad; tablica pod sceną mówi, kiedy to jest,
  czym atom akurat jest i co się dzieje. Oś czasu w menu przewija historię, a tempo zmienisz od ×¼ do ×4.
- **Tryb 11 – 4D:** bryły z czterema wymiarami przestrzennymi, które bierzesz do ręki: tesserakt (hipersześcian),
  5-komórka, 16-komórka, 24-komórka i hipersfera. Widzisz je na dwa sposoby: **przekrój** – to, co naprawdę
  zobaczyłby człowiek (część bryły leżąca w naszej przestrzeni; każda ściana w innym kolorze, bo każda jest
  kawałkiem innej komórki 3D) – i **cień**, czyli rzut 4D → 3D (kolor = położenie w 4. wymiarze: czerwone „ana”,
  niebieskie „kata”). Gałką obracasz bryłę w płaszczyznach z W (XW, YW, ZW – takich obrotów nie ma w 3D) i
  przesuwasz ją w 4. wymiarze. Pokazy: **Przejście** (bryła przelatuje przez naszą przestrzeń – przekrój pojawia
  się z niczego i znika), **Pudełko** (kulka 4D wyjęta z zamkniętego pudełka bez otwierania go), **Świat 2D**
  (analogia: płaski stwór widzi tylko przekrój sześcianu) i **podwójny obrót** (dwie płaszczyzny naraz).
- **Tryb 12 – Czarna dziura:** jesteś astronautą na spacerze kosmicznym. Obok Ciebie statek (wyszedłeś z jego
  śluzy i powoli od niego odpływasz) i kolega w skafandrze, połączony z Tobą luźną linką. Przed Tobą, nisko, świeci
  czarna dziura z dyskiem akrecyjnym – i wszyscy razem do niej spadacie, aż do osobliwości. Obraz nieba jest
  liczony naprawdę (śledzenie promieni światła w zakrzywionej czasoprzestrzeni): gwiazdy za dziurą wyginają się
  w pierścienie, tylna część dysku widać nad i pod cieniem, a od strony dziury światło jest jaśniejsze i
  bardziej niebieskie, za Tobą ciemniejsze i czerwone (Twój ruch + grawitacja). Pod horyzontem niebo widać już tylko
  za sobą i na boki, a pod koniec ściska się w jasny pas dookoła Ciebie. **Siły pływowe:** statek rozpada się na
  kawałki, a kolega (i Ty) rozciąga się w stronę dziury i ściska z boków – **spaghettifikacja**. Masa dziury
  decyduje, gdzie to się dzieje: przy 10 masach Słońca ciało rozrywa się daleko przed horyzontem, przy 10 tys.
  statek pęka przed horyzontem, a człowiek dopiero pod nim, przy 4 mln (jak w środku Drogi Mlecznej) przelatujesz
  przez horyzont nic nie czując. Tablica obok pokazuje odległość, prędkość spadania, ile zostało Twojego czasu,
  o ile mocniej grawitacja ciągnie stopy niż głowę i jak przesunięte są barwy.

- **Tryb 13 – Start rakiety:** siedzisz w kapsule na szczycie dwustopniowej rakiety na wymyślonym stanowisku przy plaży, 9 km od
  Kołobrzegu, i lecisz na orbitę – od odliczania (T−10 s) przez wyłączenie silnika drugiego stopnia (SECO, ok. T+8:50)
  aż po pełne okrążenie Ziemi. Rakieta leci **na zachód**: nad Danią, Atlantykiem, Karaibami, Kolumbią, Pacyfikiem,
  południem Australii, Indiami, Iranem i Kaukazem, a nad Polskę wraca od wschodu. Wzdłuż całej trasy teren i chmury są tak dokładne jak nad Europą
  (łańcuch wycinków map `CHAIN` w `modes/rocket.js`, wczytywanych w locie). Prawdziwe rakiety startują zwykle na wschód, bo Ziemia
  dodaje im wtedy prędkości; tu rakieta zużywa więcej paliwa i wiezie lżejszą kapsułę. Miasto, plaża, port i las są prawdziwe (dane w `textures/kolobrzeg/`). Lot jest liczony fizycznie (ciąg zależny od ciśnienia, ubywające paliwo, opór powietrza, grawitacja,
  obrót Ziemi) i trafia na orbitę ok. 200 × 215 km o nachyleniu 126° (pod prąd obrotu Ziemi). Po drodze: Max Q (dławienie silników),
  MECO, rozdzielenie stopni (pierwszy stopień obraca się i odpala silniki, żeby wyhamować), zapłon drugiego stopnia,
  granica kosmosu. **Czas** możesz zatrzymać, przewijać i zmieniać jego tempo od ×¼ do ×30. **Widoki:** *Kabina*
  (okna w ścianach, w podłodze i we włazie; maskotka na sznurku pokazuje przeciążenie i nieważkość), *Pościg*
  (z boku, jak z drona), *Z wieży*, *Z mola* w Kołobrzegu (dźwięk dochodzi z opóźnieniem), *Silniki*, *Kadłub*,
  *Znad nosa* i *Dookoła*. **Pora startu:** dzień albo zmierzch (rakieta dogania Słońce, więc wschodzi ono na zachodzie,
  w dole świecą miasta). Ekrany pokazują czas, wysokość, prędkość, przeciążenie, profil lotu i paliwo.
  Tryb jest w osobnym pliku i jest wczytywany dopiero po wybraniu go w menu. Przycisk **Na orbitę ▶** przenosi
  do Trybu 14.

  **Tryby 13, 14 i 15 to jedna podróż** (start → orbita → powrót): w nagłówku tych trybów są przyciski
  **◀ / ▶**, które przenoszą do poprzedniego / następnego z nich bez wracania do menu głównego (na PC: **PageUp / PageDown**).

- **Tryb 14 – Orbita:** patrzysz na Ziemię z wysokości stacji kosmicznej (410 km, orbita nachylona o 51,6° jak ISS)
  i oglądasz zjawiska tak, jak naprawdę wyglądałyby z orbity – z ich prawdziwymi rozmiarami i tempem:
  - **Lot nad Europą** (scenariusz na start): od Irlandii przez Anglię, Niemcy i Polskę po Ukrainę, z prawdziwymi chmurami
    z 26 VI 2024 i ich cieniami.
  - **Zorza polarna** nad Kanadą: spokojny łuk, subburza (kurtyny, promienie, różowy dolny brzeg, czerwień
    tlenu na 200–300 km, czyli na wysokości stacji), zorza pulsująca; nad brzegiem Ziemi zielona poświata nocnego nieba.
  - **Wulkan Hunga Tonga** (15 I 2022): kolumna erupcyjna do 57 km, parasol rosnący do ok. 600 km średnicy
    i rzucający cień na ocean, burza piorunów (w nocy), fala ciśnienia, która okrążyła Ziemię.
  - **Wybuch jądrowy 1 Mt** i **Car-bomba 50 Mt** w powietrzu nad bezludną, zaśnieżoną tajgą: błysk (oko „przymyka
    się” i powoli przyzwyczaja), kula ognista stygnąca od bieli do czerwieni, wznoszenie i grzyb (20 km / 64 km),
    pierścień fali uderzeniowej w chmurach, rozwiane chmury, spalony las i pożary (łuna w nocy).
    Widok „Z bliska” jest z ziemi: stoisz na zamarzniętym jeziorze 22 km (90 km dla Car-bomby) od wybuchu, najpierw
    jest cichy błysk, a podmuch ze śniegiem i huk dochodzą później (`modes/blast-ground.js`).
  - **Planetoida Chicxulub** (66 mln lat temu): 10-kilometrowy kamień nadlatuje z prędkością 20 km/s,
    wejście w atmosferę (6 s), błysk, pióropusz par skalnych uciekający w kosmos, kurtyna wyrzutu, krater
    (100 → 180 km), fala uderzeniowa, tsunami w Zatoce Meksykańskiej i świecące niebo, gdy wyrzucona skała
    wraca do atmosfery na całym świecie.
  - **Krater Ries** w Bawarii (ok. 15 mln lat temu): kamień 1,5 km uderza skośnie z południowego zachodu; krater 24 km,
    skały wyrzucone po torach Keplera i szkło (mołdawity) spadające na Czechy. Mapa jest dzisiejsza.
  - **Księżyc spada na Ziemię** (eksperyment myślowy, jednorazowy pokaz): Księżyc traci prędkość na orbicie i spada
    prosto na Ziemię. Ostatnie 4 godziny spadku (z 71 tys. km, coraz szybciej – do 9,9 km/s), pękanie za granicą
    Roche’a, zderzenie nad Afryką (3,6·10³⁰ J), Księżyc wbijający się i rozpłaszczający w Ziemi, tysiące rozżarzonych
    okruchów na torach balistycznych i ognista fala stopionej skały, która w ok. 3 godziny pokrywa całą planetę.
    Ten scenariusz ma własne, dalsze widoki (20, 30 i 75 tys. km oraz z ziemi – Księżyc nad głową zajmuje pół nieba);
    tempo samo zwalnia tuż przed zderzeniem.

  **Widoki:** *Kopuła* (okna modułu obserwacyjnego, prawdziwy przelot stacji obok miejsca zdarzenia),
  *Nad* (zawieszony na wysokości orbity), *Z boku* (zjawisko na tle brzegu Ziemi), *Z bliska* (z samolotu,
  a przy zorzy – z ziemi) i *Satelita* (wysoko, cała półkula). **Czas:** pauza, przewijanie i tempo od ×¼ do ×300.
  Pora dnia (dzień/noc), opis z liczbami (wysokość chmury, promień fali, odległość od Ciebie) i podgląd fali
  ciśnienia, której gołym okiem nie widać.

- **Tryb 15 – Lądowanie:** wracasz z orbity statkiem wielokrotnego użytku (własny projekt: stalowy kadłub 9 × 52 m,
  czarna osłona termiczna po jednej stronie, 4 klapy) i lądujesz na wieży z ramionami obok wyrzutni z Trybu 13:
  - **hamowanie** na orbicie 250 km – jeden silnik przez ok. 8 s zmniejsza prędkość tylko o 72 m/s (1%),
  - **lot swobodny** przez pół okrążenia (ok. 23 min); statek obraca się brzuchem (osłoną) do przodu,
  - **wejście w atmosferę** (120 km, 27 000 km/h) i **plazma**: powietrze przed osłoną świeci różowo
    i pomarańczowo, za statkiem ciągnie się świecąca smuga, a osłona rozgrzewa się do ok. 1300 °C;
    przeciążenie do ok. 3,5 g,
  - **opadanie brzuchem** jak spadochroniarz (ok. 300–450 km/h), klapy sterują,
  - **obrót do pionu** na wysokości ok. 1 km, hamowanie trzema silnikami i **złapanie przez ramiona wieży**.

  **Widoki:** *Kabina* (okna po stronie zawietrznej – w czasie plazmy płyną za nimi świecące smugi, przy lądowaniu
  widać przed sobą wieżę; maskotka na sznurku pokazuje przeciążenie i nieważkość), *Pościg* (z boku, jak z drona),
  *Spód* (pod statkiem z poziomym horyzontem – nad głową statek, pod stopami coraz bliższa Ziemia; przy lądowaniu
  kamera odsuwa się od płomieni) i *Z ziemi* (widz 0,7 km od wieży). **Czas:** tempo *Auto*
  (szybko przez spokojny lot, wolno w najciekawszych chwilach – cały powrót trwa ok. 5,5 min) albo ×1 … ×100;
  przycisk **Skok ⏭** przenosi do plazmy, a potem do lądowania. **Pora lądowania:** dzień (hamowanie nad oceanem
  o świcie) albo noc (plazma na tle czarnej Ziemi, wieża w świetle reflektorów).

- **Tryb 16 – Kwanty:** doświadczenia mechaniki kwantowej na stole przed Tobą (z tablicą z opisem, liczbami
  i wykresem po lewej). Wynik każdej pojedynczej cząstki jest losowy, ale z dokładnie takim prawdopodobieństwem,
  jakie daje teoria – po setkach cząstek widać rozkład z podręcznika:
  - **Paczka falowa** – cząstka jako fala (wysokość = prawdopodobieństwo |ψ|², kolor = faza). Wąska paczka szybko
    się rozpływa, szeroka powoli (Δx·Δp ≥ ħ/2). Przycisk **Pomiar** „łapie” cząstkę w jednym miejscu.
  - **Tunelowanie** – paczka uderza w barierę wyższą niż jej energia i częściowo przez nią przenika; przy pomiarze
    cząstka jest w całości po jednej stronie. Suwak: wysokość bariery.
  - **Dwie szczeliny** – cząstki lecą pojedynczo, a kropki na ekranie układają się w prążki. Z **detektorem**
    przy szczelinach prążki znikają. Można zamknąć jedną szczelinę i zmieniać odstęp.
  - **Interferometr** (Macha–Zehndera) – foton biegnie oboma ramionami naraz; płytka fazowa przesuwa prążek,
    a zasłona albo sam **znacznik drogi** niszczy interferencję.
  - **Spin** – magnesy Sterna–Gerlacha (Z, Z → Z, Z → θ, Z → X → Z): tylko dwa wyniki, P(+) = cos²(θ/2),
    pomiar X „kasuje” wiedzę o Z. Obok sfera Blocha ze spinem ostatniego atomu.
  - **Splątanie** – para atomów w stanie singletowym leci do Alicji i Boba. Po pomiarze Alicji spin Boba jest od razu
    przeciwny, ale Bob zawsze widzi 50% / 50%. **Test CHSH** z losowymi ustawieniami daje |S| ≈ 2,83, a przełącznik
    **Model: klasyczny** (ukryte zmienne) – najwyżej 2.

- **Tryb 17 – Księżyc:** lądowanie na Księżycu z orbity 100 km, a potem spacer po powierzchni. Lądownik okrąża
  Księżyc, robi manewr DOI (obniżenie orbity do 15 km), leci w ciemności nad nocną stroną (wschód Słońca, wschód
  Ziemi), a od PDI hamuje silnikiem – obraca się oknami do góry, przechodzi przez bramę wysoką i niską i siada
  pionowo z prędkością ok. 2 m/s. Widoki: *Kabina* (stoisz na miejscu dowódcy, przed lewym oknem lądownika, z ekranami: wysokość, prędkość, paliwo,
  schemat orbity, profil zejścia), *Pościg*, *Spód* (lądownik u góry, powierzchnia rośnie w dole) i *Z gruntu*.
  Tempo *Auto* (cały lot ok. 6 min) albo ×1 … ×100; **Skok ⏭** do następnego etapu.
  Po wylądowaniu przycisk **Wyjdź 👣** stawia Cię na powierzchni obok lądownika: chodzisz gałką, skaczesz
  (przy 1/6 grawitacji ziemskiej skok trwa prawie 2 s), zostawiasz ślady butów, wzbijasz pył, który spada
  bez chmury (brak powietrza), rzucasz kamieniem (lot ok. 6× dalej niż na Ziemi) i puszczasz **młotek z piórkiem** –
  spadają razem. Możesz też wsiąść do **łazika** i pojechać do **bazy** ok. 110 m dalej. Przełącznik grawitacji: **Księżyc / Ziemia / Mars** – to samo doświadczenie przy innym g.
  Nad horyzontem wisi Ziemia, cienie są czarne i ostre, a na niebie (gdy Słońce nie świeci w oczy) widać gwiazdy.

- **Tryb 18 – Mars:** cała misja oczami astronauty, w czterech etapach (dolny rząd przycisków przenosi do każdego z nich):
  1. **Start z Ziemi** – ten sam lot co w Trybie 13, z Kołobrzegu, z kabiny.
  2. **Lot na Marsa** – dokowanie, zapłon, Księżyc, bieżnia, ogródek, rozmowa z domem z opóźnieniem radia, burza słoneczna,
     Ziemia jako kropka, spanie na ścianie, Mars rosnący w oknie, przesiadka do lądownika. Rzeczy unoszą się i można je
     popychać. Odległości, opóźnienie i wielkości planet za oknem wynikają z toru lotu (elipsa wokół Słońca, 210 dni;
     w pobliżu planet uproszczony).
  3. **Lądowanie** – wejście w atmosferę (do ok. 8,6 g), spadochron i silniki.
  4. **Spacer i łazik** przy 3,71 m/s², burza pyłowa, wiry pyłowe i niebieski zachód Słońca z Ziemią jako jasną gwiazdą.
     Teren jest wymyślony (styl okolic krateru Jezero).
- **Tryb 19 – Zaćmienie:** całkowite zaćmienie Słońca nad Kołobrzegiem (wymyślone – następne w Polsce będzie w 2135 r.):
  z mola, z orbity (cień Księżyca biegnie po Europie), z daleka i na modelu; luneta z filtrem, wersja częściowa.
- **Tryb 20 – Spacer w kosmosie:** plecak odrzutowy przy stacji 415 km nad Ziemią. Ruch względem stacji liczony
  z równań Hilla; ograniczony gaz, lina 26 m, trzy zgubione narzędzia do złapania.
- **Tryb 21 – Obrona Ziemi:** sonda uderza w planetoidę (150, 400 albo 1000 m) i zmienia jej tor. Tory Keplera
  wokół Słońca i grawitacja Ziemi przy spotkaniu; wzmocnienie pchnięcia przez wyrzucone skały 3,6 jak w misji DART.
- **Tryb 22 – Myśliwiec:** lot nad pierścieniami Saturna między bryłami lodu: tor z 12 bramkami na czas, laser, widok
  z kokpitu i przełącznik fizyki „jak w filmie” / „jak naprawdę”.

**Dźwięk** (silniki, wiatr, oddech w skafandrze, muzyka do tańca) jest liczony w kodzie, bez plików. Jeden wspólny
włącznik: przycisk **Dźwięk** w menu głównym (zapamiętywany).

Ziemia i Mars oglądane jako kule (Tryby 1–8) to prawdziwe mapy z satelitów i sond (`modes/globe.js`): kontynenty, góry
z wysokości zmierzonych laserem i radarem, chmury z cieniami, światła miast po nocnej stronie i poświata atmosfery. W Trybach 13–15, 19 i 20 Ziemia jest liczona w shaderze
(kula + atmosfera, zdjęcia NASA) – dzięki temu wygląda dobrze i z wyrzutni, i z orbity.

---

## Sterowanie

Wspólne dla wszystkich trybów:

| Akcja | Kontrolery | Dłonie (hand tracking) |
|---|---|---|
| Przycisk w menu | wyceluj promieniem w panel, naciśnij spust | wyceluj, uszczypnij |
| **Przesuń menu** | wyceluj w tło panelu (nie w przycisk), przytrzymaj spust lub grip i przesuń | wyceluj w tło, uszczypnij i przesuń |
| **Schowaj / pokaż menu** | **Y** na lewym kontrolerze albo przycisk „Schowaj ✕”; schowane menu zostawia małą zakładkę „☰ Menu” w rogu widoku | zakładka „☰ Menu” |
| Chwyć | **spust lub grip** (oba działają tak samo, poza Trybem 1) | uszczypnięcie |
| Skaluj i obracaj (zoom) | chwyć obiema rękami, rozsuń/zsuń dłonie | uszczypnięcie obiema dłońmi |

### Tryb 1 – Model

| Akcja | Jak |
|---|---|
| Złap i przesuń/obróć cały układ | spust jednej ręki |
| Płynny zoom wokół dłoni | **gałka** w górę/dół |
| **Leć do planety / księżyca** | wyceluj promieniem w planetę (etykieta zrobi się żółta) i naciśnij **grip**; potem planeta jest trzymana przed Tobą |
| Puść / złap z powrotem planetę | **B** albo przycisk „Planeta” w menu (puszczona = widok ogólny, planety odlatują po orbitach) |
| Obrót widoku wokół planety | **prawa gałka w lewo/prawo**; **lewa gałka** – obrót w dwóch osiach (lewo/prawo i góra/dół) |
| Czas | przyciski w menu: **◀◀ Wolniej**, **❚❚ Pauza / ▶ Start**, **Szybciej ▶▶** (0,1–365 dni na sekundę); data w statusie |
| Pokaż układ księżyców tej planety | po przylocie naciśnij **grip** na tej samej planecie jeszcze raz |

Skala: od ok. **15 cm** (cały układ w dłoni) do **5 mln ×** (wtedy Ziemia ma ok. 60 cm średnicy).

### Tryby 2 i 4 – Planety, Obiekty i nóż

| Akcja | Jak |
|---|---|
| **Wyciągnij z galerii** (Tryb 2) | chwyć miniaturę i odsuń ją od półki – urośnie do prawdziwej wielkości; odłóż przy półce – zmaleje |
| **Stań na powierzchni** (Tryb 2) | wyceluj lewym promieniem w planetę i naciśnij **X** (albo przycisk w menu); **X** jeszcze raz – powrót |
| Złap obiekt z bliska | włóż kontroler w obiekt, naciśnij spust lub grip |
| Złap obiekt z daleka | wyceluj promieniem, naciśnij spust lub grip: obiekt przyleci do ręki |
| **Rzuć** | puść obiekt w ruchu: poleci chwilę i zatrzyma się jak w gęstej cieczy (bez grawitacji) |
| Skaluj/obracaj | złap obiekt obiema rękami (Europę można powiększyć z 2,4 cm do ~1 m) |
| Obróć Słońce | wyceluj w Słońce i obracaj dłonią (za duże, by je przyciągnąć) |
| Tabliczka z danymi i warstwami | pojawia się, gdy wskazujesz lub trzymasz obiekt |
| Nóż wł./wył. | **A** na prawym kontrolerze (albo przycisk „Nóż” w menu) |
| **Cięcie** | lewą ręką trzymaj obiekt, prawą ustaw tarczę noża; żółty okrąg pokazuje linię cięcia. Naciśnij **prawy spust** |
| Sklej | **B** na prawym kontrolerze (albo przycisk „Sklej”) |

### Tryb 3 – Ludziki

| Akcja | Jak |
|---|---|
| Złap planetę | spust/grip; z daleka (promieniem) przylatuje do ręki; obracaj dłonią |
| Powiększ / zmniejsz | **gałka** góra/dół albo obie ręce; gałka lewo/prawo obraca planetę |
| **Temperatura** | przyciski −30°C / 15°C / 40°C / 80°C / 300°C w menu |
| **Scenariusze** | przyciski: Płyty, Wulkan, Tornado, Tsunami, Meteoryt, Rakieta, Cieplarnia (każdy ok. 20–28 s; zmiany rzeźby zostają do „Reset”; na PC: **1–7**) |
| **Ruchy** | przycisk **Ruchy ▸** w menu: machanie, taniec, brawa, salto, pajacyki, pompki, ukłon i inne (16). Śledzisz ludzika – rusza się on; nikogo nie śledzisz – wszyscy naraz |
| **Wspólny taniec, piłka** | **Ruchy ▸** → **Wspólny taniec** albo **Gra w piłkę** (na PC: **N**, **G**) |
| **Odmachiwanie** | pomachaj ręką w goglach albo naciśnij **Pomachaj im** (na PC: **W**) |
| **Kamera za ludzikiem** | **B** (albo przycisk w menu), potem wyceluj promieniem w ludzika i naciśnij **spust** |
| **Steruj ludzikiem** | popatrz na ludzika (świeci nad nim żółta strzałka) i naciśnij **A**: lewa **gałka** = idź (mocno wychylona = biegnij), **A** = skok, **X** = pomachaj (inni odmachują), **spust** w planetę = biegnij w to miejsce, **B** = puść. Na PC: **E**, potem **WASD**, **Shift**, **spacja**, **F**, klik, **L** = puść. Ludzik sam omija wodę i domy (przy −30°C chodzi po lodzie) |
| W trybie kamery | **gałka** góra/dół = zoom (4× – 80×), lewo/prawo = obejście ludzika dookoła; **B** = puść ludzika |

### Tryb 5 – Podróż

| Akcja | Jak |
|---|---|
| Od człowieka do kosmosu i z powrotem | **gałka** góra/dół, oba spusty i rozsuwanie dłoni, albo przyciski **◀ Cały kosmos** / **Człowiek ▶** |
| Prędkość | **suwak** w menu |
| Obrót | nie ma – rozglądasz się głową |
| Skok w dowolne miejsce | **spust** na pasku „Człowiek → Kosmos” w menu (biała kropka = gdzie jesteś) |
| Wybierz zwolnienie | **spust** na pomarańczowej „górce” na pasku (wybrana robi się żółta); trzymając spust – **przeciągnij** ją w inne miejsce |
| Nowe zwolnienie | **Dodaj tutaj** – w miejscu, w którym akurat jesteś |
| Siła / długość zwolnienia | **Słabiej** / **Mocniej** (od 2× do ok. 65× wolniej), **Krócej** / **Dłużej**; na pasku widać, ile razy wolniej i ile sekund |
| Usuń / zapisz | **Usuń** wybrane; **Zapisz** – ustawienia zostają po ponownym otwarciu (w pamięci przeglądarki gogli); **Domyślne** – wraca do 5 zwolnień z kodu |

### Tryb 6 – Skala

| Akcja | Jak |
|---|---|
| Płynny zoom | **prawa gałka** w górę (przybliżanie) / w dół (oddalanie) |
| Skok do następnego większego / mniejszego obiektu | **A** / **B** (albo przyciski w menu) |
| Prędkość zoomu i skoków | **suwak** w menu (przeciągnij promieniem) |
| **Obracaj się wokół obiektu** | wyceluj w obiekt i naciśnij **spust**, potem **gałka lewo/prawo**; spust jeszcze raz – zwykły widok |

Napis pod obiektami podaje skalę, np. „1 m w goglach = 2,9 m naprawdę”.

### Tryb 7 – Grawitacja

| Akcja | Jak |
|---|---|
| Weź obiekt z półki i włóż w pole | spust/grip (półka po prawej ręce; z daleka obiekt przylatuje do dłoni) (na PC: przeciągnij albo kliknij) |
| Odłóż na półkę | puść przy jego miejscu; wszystko naraz: przycisk **Na półkę** (na PC: **P**) |
| Ruch / stop | **A** albo przycisk (na PC: **spacja**); tempo ×¼ … ×2 (na PC: **T**) |
| Nadaj prędkość | w ruchu: rzuć obiekt; gdy stoją: przeciągnij grot strzałki; wszystkim naraz: **B** – **Na orbity** (na PC: **O**) |
| Wyzeruj prędkości | przycisk **Prędkość 0** (na PC: **Z**) |
| Siatka 3D / płachta 2D | przycisk w menu (na PC: **S**) |
| Wysokość płachty | **gałka góra/dół** albo suwak w menu (na PC: **↑ ↓**); w siatce 3D gałka przesuwa obiekty wyżej/niżej |
| Obrót pola wokół siebie | **gałka lewo/prawo** (na PC: **← →**) |
| **Sondy-bliźniaki** | przycisk w menu (na PC: **B**); „Wyzeruj wiek sond” (na PC: **R**) zaczyna porównanie od nowa |

### Tryb 8 – Światło

| Akcja | Jak |
|---|---|
| Prędkość statku | przyciski 0,1 c / 0,5 c / 0,87 c (γ = 2) / 0,99 c / 0,999 c (na PC: **1–5**) |
| Zegary | „Wyzeruj zegary”, „Pauza” (na PC: **R**, **spacja**) |
| **Widok z pokładu** | przycisk w menu (na PC: **W**); prędkość tymi samymi przyciskami (0 c = postój, do porównania) |

### Tryb 9 – Atom

| Akcja | Jak |
|---|---|
| Orbital | przyciski 1s … 4f (na PC: **1–7**); „Kształt” zmienia wariant (np. pz → px → py; na PC: **V**) |
| Pierwiastek | przyciski H, He, Li, C, O, Ne, Na |
| Obracaj / powiększ | **spust** na atomie i obracaj dłonią; **gałka** lewo/prawo = obrót, góra/dół = powiększenie; dwie ręce |
| Model Bohra / chmury | przycisk w menu (na PC: **B**) |

### Tryb 10 – Historia atomu

| Akcja | Jak |
|---|---|
| Przewijanie czasu | **oś czasu** w menu (spust i przeciągnij) albo **prawa gałka** lewo/prawo |
| Pauza / start | przycisk w menu albo **A** (na PC: **spacja**) |
| Rozdział wstecz / dalej | przyciski **◀◀ Poprzedni** / **Następny ▶▶**, **B** = dalej (na PC: **← →**) |
| Tempo | przyciski ×¼, ×½, ×1, ×2, ×4 (na PC: **,** i **.**) |
| Obróć / przesuń scenę | **spust** na scenie i obracaj dłonią |

### Tryb 11 – 4D

| Akcja | Jak |
|---|---|
| Weź bryłę do ręki | **spust** lub **grip** na bryle (z daleka też) – obraca się jak dłoń (obroty 3D); dwie ręce – powiększanie |
| Obrót w 4D (z rozpędem) | **prawa gałka**: lewo/prawo – płaszczyzna XW, góra/dół – ZW; **lewa gałka** lewo/prawo – YW (na PC: **← →**) |
| Ruch w 4. wymiarze (W) | **lewa gałka** góra/dół albo suwak **W** w menu (na PC: **↑ ↓**); przy środku suwak „wskakuje” na W = 0 |
| Następna bryła | **A** albo przyciski w menu (na PC: **1–5**) |
| Widok: przekrój / cień / oba | **B** albo przyciski w menu (na PC: **V**) |
| Stały obrót | przyciski **Obrót XW / YW / ZW**, **Podwójny** (XY i ZW naraz, na PC: **D**), **Stop** (na PC: **spacja**) |
| Pokazy | **Przejście** (na PC: **P**), **Pudełko** (**O**), **Świat 2D** (**F**) |

### Tryb 12 – Czarna dziura

| Akcja | Jak |
|---|---|
| Pauza / dalej | **A** albo przycisk w menu (na PC: **spacja**) |
| Od początku | **B** albo przycisk w menu (na PC: **Home**) |
| Przewijanie | **prawa gałka** lewo/prawo albo pasek „Spadanie” w menu (na PC: **← →**); kreski na pasku: rozpad statku, horyzont, spaghettifikacja |
| Tempo | przyciski ×½, ×1, ×2, ×4 (przy ważnych chwilach spadanie samo zwalnia) |
| Masa dziury | **10 M☉**, **10 tys. M☉**, **4 mln M☉** (na PC: **1–3**) |
| Dysk akrecyjny | przycisk **Dysk** (na PC: **D**) – bez dysku widać samo zakrzywione niebo |
| Rozglądanie się | obracaj głową: dziura jest przed Tobą w dole, statek po lewej, kolega po prawej; pod horyzontem spójrz na boki i za siebie |

### Tryb 13 – Start rakiety

| Akcja | Jak |
|---|---|
| Pauza / dalej | **A** albo przycisk w menu (na PC: **spacja**) |
| Od początku (T−10 s) | przycisk **⟲ T−10** (na PC: **Home**) |
| Przewijanie | **prawa gałka** lewo/prawo albo pasek w menu (na PC: **← →** o 5 s); kreski na pasku: start, Mach 1, Max Q, MECO, zapłon 2. stopnia, 100 km, SECO |
| Tempo | przyciski **×¼ … ×30** albo **prawa gałka** góra/dół (na PC: **, .**) |
| Widok | **B** (następny) albo przyciski widoków (na PC: **V** lub **1–8**); **Nad Europę ⏩** (na PC: **E**) |
| Pora startu | przycisk **Dzień / Zmierzch** (na PC: **N**) |
| Dźwięk | przycisk **Dźwięk** (wspólny dla całej aplikacji, domyślnie włączony) |
| Rozglądanie się | obracaj głową; w kabinie: przód = nos rakiety, w dół = okno w podłodze (po obrocie rakiety widać przez nie Ziemię) |
| Do Trybu 14 | przycisk **Na orbitę ▶** (na PC: **O**) albo **▶** w nagłówku (na PC: **PageDown**) |

### Tryb 14 – Orbita

| Akcja | Jak |
|---|---|
| Scenariusz | przyciski **Zorza / Wulkan / Bomba 1 Mt / Car-bomba / Planetoida / Księżyc** (na PC: **S** – następny) |
| Pauza / dalej | **A** albo przycisk w menu (na PC: **spacja**) |
| Od początku | przycisk **⟲ Początek** (na PC: **Home**) |
| Przewijanie | **prawa gałka** lewo/prawo albo pasek w menu (na PC: **← →**); pasek jest nieliniowy – pierwsze sekundy wybuchu są szersze |
| Tempo | przyciski **×¼ … ×300** albo **prawa gałka** góra/dół (na PC: **, .**) |
| Widok | **B** (następny) albo przyciski **Kopuła / Nad / Z boku / Z bliska / Satelita** (na PC: **V** lub **1–5**) |
| Pora dnia | przycisk **Dzień / Noc** (na PC: **N**) |
| Opis | przycisk **Opis** – tablica z opisem i liczbami (na PC: **I**) |
| Fala ciśnienia | przycisk **Ciśnienie** – barwny pierścień (na PC: **P**) |
| Rozglądanie się | cel jest przed Tobą ok. 20° w dół; w kopule okna są pod Tobą i wokół, Ziemia w dole |
| Do Trybu 13 / 15 | przyciski **◀ Start** / **Lądowanie ▶** w nagłówku (na PC: **PageUp / PageDown**) |

### Tryb 15 – Lądowanie

| Akcja | Jak |
|---|---|
| Pauza / dalej | **A** albo przycisk w menu (na PC: **spacja**) |
| Od początku (na orbicie) | przycisk **⟲ Orbita** (na PC: **Home**) |
| Przewijanie | **prawa gałka** lewo/prawo albo pasek w menu (na PC: **← →**); pasek jest proporcjonalny do czasu oglądania w tempie *Auto* |
| Tempo | przyciski **Auto, ×1 … ×100** albo **prawa gałka** góra/dół (na PC: **, .**) |
| Przeskok | przycisk **Skok ⏭** – do plazmy, potem do lądowania (na PC: **K**) |
| Widok | **B** (następny) albo przyciski **Kabina / Pościg / Spód / Z ziemi** (na PC: **V** lub **1–4**) |
| Pora lądowania | przycisk **Dzień / Noc** (na PC: **N**) |
| Dźwięk | przycisk **Dźwięk** (wspólny dla całej aplikacji, domyślnie włączony) |
| Rozglądanie się | w kabinie przed Tobą są okna (strona zawietrzna), za plecami osłona termiczna; „podłoga” to ogon statku |
| Do Trybu 14 | przycisk **◀ Orbita** w nagłówku (na PC: **PageUp**) |

### Tryb 16 – Kwanty

| Akcja | Jak |
|---|---|
| Doświadczenie | przyciski **Paczka / Tunel / Szczeliny / Interfer. / Spin / Splątanie** albo **B** (następne) (na PC: **1–6**) |
| Pauza / dalej | **A** albo przycisk w menu (na PC: **spacja**) |
| Suwak doświadczenia | pasek u góry menu albo **prawa gałka** lewo/prawo (na PC: **← →**) |
| Tempo | przyciski **×¼ … ×8** albo **prawa gałka** góra/dół (na PC: **, .**) |
| Opcje doświadczenia | cztery przyciski w dolnym rzędzie, np. **Detektor**, **×100 naraz**, **Test CHSH** (na PC: **Q W E R**) |
| Większy stół | przycisk **Większy** (na PC: **B**) |
| Opis | przycisk **Opis** – tablica po lewej (na PC: **I**) |

Na panelu menu widać skalę i **FPS** (cel: 72).

### Tryb 17 – Księżyc

| Akcja | Jak |
|---|---|
| Pauza / dalej | **A** albo przycisk w menu (na PC: **spacja**) |
| Od początku | przycisk **⟲ Orbita** (na PC: **Home**) |
| Przewijanie | **prawa gałka** lewo/prawo albo pasek czasu w menu (na PC: **← →**) |
| Tempo | przyciski **Auto, ×1 … ×100** albo **prawa gałka** góra/dół (na PC: **, .**) |
| Widok | **B** albo przyciski **Kabina / Pościg / Spód / Z gruntu** (na PC: **V** albo **1–4**) |
| Następny etap | przycisk **Skok ⏭** (na PC: **K**) |
| Wyjście z lądownika | przycisk **Wyjdź 👣** po wylądowaniu (na PC: **X**) |

Na powierzchni:

| Akcja | Jak |
|---|---|
| Chodzenie | **lewa gałka** (w stronę, w którą patrzysz) (na PC: **WASD** albo strzałki) |
| Obrót | **prawa gałka** – skok o 30° (na PC: **Q / E**) |
| Skok | **A** albo przycisk **Skocz ⤒** (na PC: **spacja**) |
| Rzut kamieniem | **B** albo przycisk **Rzuć kamień** (na PC: **R**) |
| Młotek i piórko | **X** albo przycisk **Młotek i pióro** (na PC: **F**) |
| Grawitacja | przyciski **Księżyc / Ziemia / Mars** (na PC: **G** – następna) |
| Łazik i baza | przyciski **Łazik** i **Pod bazę** (na PC: **C** wsiądź, **E** wysiądź, **B** baza) |
| Powrót do lądownika | przycisk **Do lądownika** (na PC: **X**); **⟲ Od nowa** – znów z orbity |

### Tryby 18–22

Sterowanie w każdym z nich pokazuje przycisk **Pomoc ?** (treść: `lang/help.js`).

---

## Uruchomienie krok po kroku

### A. Szybki test na PC (bez gogli)

1. Zainstaluj **Python 3** (<https://www.python.org/downloads/>, w instalatorze zaznacz „Add Python to PATH”).
2. Pobierz projekt: na stronie repozytorium **Code → Download ZIP** i rozpakuj (albo `git clone`).
3. Otwórz terminal (Windows: w folderze projektu kliknij pasek adresu, wpisz `cmd`, Enter) i wpisz:
   ```
   python -m http.server 8000
   ```
4. W Chrome/Edge otwórz <http://localhost:8000>.
   Zobaczysz układ: myszą obracasz widok, kółkiem przybliżasz, klikasz w przyciski panelu.
   Skróty na PC: **M** = pokaż/schowaj menu; Tryb 1 – **podwójny klik** na planecie = przelot, **+ / −** = zoom układu;
   Tryby 2 i 4 – **C** = przetnij obiekt pod kursorem, **G** = sklej, **T** = rzuć obiekt pod kursorem;
   Tryb 6 – **+ / −** = zoom, **N / P** = następny/poprzedni obiekt, **[ / ]** = prędkość;
   Tryb 3 – **L** = kamera za ludzikiem (potem klik w ludzika), **+ / −** = przybliż, **strzałki** = obrót planety;
   Tryb 7 – mysz przeciąga obiekty, **spacja** = ruch, **O** = na orbity, **S** = siatka 3D / płachta 2D, **↑ ↓** = wysokość;
   Tryb 2 – **V** = stań na planecie pod kursorem / wróć; Tryb 3 – **1–8** = scenariusze, **T** = następna temperatura;
   Tryb 6 – klik w obiekt + **strzałki** = obrót wokół niego; Tryb 8 – **1–5** = prędkość, **R**, **spacja**;
   Tryb 1 – **spacja** = pauza, **, / .** = wolniej/szybciej; Tryb 5 – **+ / −** = zoom.
   > Nie otwieraj `index.html` podwójnym kliknięciem: przeglądarka zablokuje moduły JavaScript, bo plik nie idzie przez serwer.
5. *(Opcjonalnie)* Żeby przetestować VR na PC, zainstaluj w Chrome rozszerzenie
   **Immersive Web Emulator** (od Meta). Pojawi się przycisk ENTER VR i wirtualne kontrolery Questa
   w narzędziach deweloperskich (F12 → zakładka WebXR).

### B. Publikacja na GitHub Pages (WebXR wymaga HTTPS)

1. Repozytorium musi być **publiczne** (GitHub Pages dla prywatnych repo wymaga płatnego planu).
2. Na github.com otwórz repozytorium → **Settings** → **Pages**.
3. W „Build and deployment” wybierz **Source: Deploy from a branch**.
4. **Branch:** wybierz gałąź z kodem (np. `main` po zmergowaniu albo `ccr-b8e0a69c-pyaa3a`), folder **`/ (root)`** → **Save**.
5. Po 1–3 minutach strona będzie pod adresem:
   **`https://tevenenrk.github.io/vr-cosmos/`**
   (status publikacji: zakładka **Actions**).

### C. Test na Meta Quest 3S

1. Załóż gogle, otwórz aplikację **Przeglądarka (Meta Quest Browser)**.
2. Wpisz adres `https://tevenenrk.github.io/vr-cosmos/` (najłatwiej: dodaj zakładkę na PC w tym samym koncie Meta
   albo wpisz ręcznie wirtualną klawiaturą).
3. Kliknij **ENTER VR** na dole strony. Pozwól na dostęp do VR, jeśli przeglądarka zapyta.
4. Układ pojawi się przed Tobą, a panel menu nieco niżej. Złap spustem i baw się.
5. Po zmianach w kodzie odśwież stronę. Jeśli widzisz starą wersję, wyczyść pamięć podręczną przeglądarki
   albo dopisz do adresu `?v=2`.

> **Tip (zaawansowane):** gogle podłączone kablem z włączonym trybem dewelopera mogą otworzyć serwer z PC przez
> `adb reverse tcp:8000 tcp:8000` i adres `http://localhost:8000` (localhost nie wymaga HTTPS).

---

## Konfiguracja

Wszystkie ustawienia są na samej górze pliku **`main.js`** (sekcja `KONFIGURACJA`), m.in.:

| Stała | Znaczenie |
|---|---|
| `SYSTEM_DIAMETER_M` | średnica orbity Plutona przy skali 1 (domyślnie 5 m) |
| `SYSTEM_SCALE_MIN / MAX` | zakres skali Trybu 1 (0,03 = 15 cm, 5e6 = planety jak piłki) |
| `FOCUS_*`, `STICK_ZOOM_RATE` | przelot do planety, zoom gałką |
| `MOONS`, `MOON_*` | księżyce: rozmiary, orbity, kolory; od kiedy są widoczne |
| `MARKER_SIZE_PX`, `BODY_SWITCH_PX` | rozmiar kropek-markerów; od ilu pikseli rysować prawdziwą bryłę |
| `TIME_SPEEDS`, `TIME_SPEED_DEFAULT_INDEX`, `TIME_START_PAUSED` | prędkości czasu w Trybie 1 (dni na sekundę) |
| `ORBIT_ELEMENTS`, `MOON_PERIODS` | mimośrody, peryhelia, doby planet, okresy obiegu księżyców |
| `SPIN_MAX_DEG_S`, `MOON_MAX_DEG_S` | ograniczenie widocznej prędkości obrotu (przy szybkim czasie byłoby migotanie) |
| `USE_REAL_POSITIONS` | planety w przybliżonych pozycjach z dnia uruchomienia |
| `THROW_*` | rzucanie: opór „gęstej cieczy”, maksymalna prędkość |
| `MODE2_*` | Tryb 2: rozmiar Ziemi (reszta w tej samej skali), łuk, położenie Słońca, limity skali |
| `KNIFE_*`, `CUT_*`, `LAYERS` | nóż, przekrój i warstwy wnętrza każdego ciała |
| `MODE3_*` | Tryb 3: średnica planety, liczba/wzrost/prędkość ludzików, kolory |
| `OBJECTS`, `MODE4_*`, `PULSAR_*`, `BLACK_HOLE_*` | Tryb 4: lista obiektów, rozmiary, animacje |
| `GALAXY_*`, `WEB_*`, `WEB3D_*`, `MODE5_*` | Tryb 5 (Podróż), etap kosmosu: galaktyki, tło, trójwymiarowy fragment sieci, najmocniejsze oddalenie |
| `MODE3_BEHAVIOR`, `MODE3_CLOUD_*`, `MODE3_MINI_COSMOS`, `MODE3_YEAR_S` | Tryb 3: czynności ludzików (szanse, czasy), chmurki, Słońce i planetki w tle, długość „roku” |
| `MODE3_VILLAGES`, `MODE3_VILLAGE_RADIUS_RAD`, `MODE3_ROAD_RAD`, `MODE3_BUILDINGS`, `MODE3_CARS`, `MODE3_CAR_SPEED_MPS`, `MODE3_HOME_SHARE`, `MODE3_VOLCANO`, `MODE3_STORM`, `MODE3_MOON` | Tryb 3: wioski (wielkość, ulica, budynki, auta i ich prędkość), wulkan, burza, księżyc i satelita (`false` = wyłącz) |
| `MODE3_FOLLOW_SCALE`, `MODE3_FOLLOW_DISTANCE_M`, `MODE3_FOLLOW_DROP_M` | Tryb 3: kamera za ludzikiem (powiększenie, odległość ludzika od Ciebie) |
| `MODE3_PLANET_DETAIL`, `MODE3_SEA_LEVEL`, `MODE3_MOUNTAIN_HEIGHT`, `MODE3_TREE_COUNT` | Tryb 3: wygląd planety generowanej w kodzie (`MODE3_USE_MODEL_PLANET_FILE = true` – planeta z pliku) |
| `MW_*` | Tryb 5 (Podróż), etap Galaktyki: liczba gwiazd, pochylenie, prędkość zoomu (`MW_SPEED_MIN/MAX` – zakres suwaka), `MW_STAR_DENSITY` – gęstość gwiazd, `MW_NEAR_REAL_LY` – do jakiej odległości prawdziwa, `MW_NEAR_SLOPE` / `MW_NEAR_RADIUS_LY` – gęsty fragment ramienia (jak szybko rzednie i jak daleko sięga), `MW_NEAR_THIN` – jak szybko gwiazdy rzedną przy oddalaniu, `MW_NEAR_FADE_FROM/TO` – kiedy fragment znika, `MW_NEAR_GAIN` – jak ciemnieje, `MW_SKY_M` – sfera nieba, `MW_ECLIPTIC_TILT_DEG` – nachylenie orbit do dysku Galaktyki |
| `MODE3_ORBIT_RADIUS_M`, `MODE3_SUN_RADIUS_M`, `MODE3_YEAR_S` | Tryb 3: jak daleko jest Słońce, jak duże, ile trwa rok planety |
| `modes/gravity.js` (początek pliku) | Tryb 7: obiekty i ich masy (`DEFS`), oczka siatki, głębokość lejków, długość strzałek, tempo |
| `GALLERY_*`, `SURFACE_*` | Tryb 2: galeria miniatur (odległość, odstępy, rozmiar), widok z powierzchni |
| `J_SCALE_START_M`, `J_SUN_ELEVATION_DEG`, `J_PLACES` | Tryb 5: skala na starcie (1 = człowiek w prawdziwej wielkości), wysokość Słońca, podpisy miast i mórz (współrzędne oraz wysokości, z których je widać) |
| `J_MOON_*` | Tryb 5: Księżyc – jak duży jest, gdy go mijasz (`J_MOON_PASS_R_M`), jak blisko nad jego powierzchnią lecisz (`J_MOON_SKIM`), jak długo jest powiększony (`J_MOON_BIG_*`) i kiedy przesuwa się na bok Ziemi (`J_MOON_AWAY`) |
| `J_OBS_R`, `J_WEB_*`, `J_GAL_FADE_*`, `J_CMB_*` | Tryb 5: sieć kosmiczna i obserwowalny Wszechświat – promień, liczba węzłów i poziomów pajęczyny, kiedy drobny poziom gaśnie (`J_WEB_HIDE_M`), kiedy znikają obrazki galaktyk i pojawia się brzeg |
| `J_TILT45_*`, `J_TILT_*`, `J_UNTILT_*`, `J_*_POS_M` | Tryb 5, etap Ziemi: kiedy kamera unosi się do 45°, kiedy schodzi do widoku prostopadle na grunt i kiedy wraca do poziomu; gdzie stoją autobus, wieża Eiffla i Everest (względem człowieka) |
| `J_SLOW_AT`, `J_SLOW_FACTOR`, `J_SLOW_HALF`, `J_SLOW_RAMP` | Tryb 5: domyślne zwolnienia (przycisk **Domyślne**) – gdzie lot zwalnia (skale widoków), jak bardzo, na jakim odcinku i jak płynnie; `J_SLOW_FACTORS` / `J_SLOW_HALVES` – kroki przycisków Słabiej/Mocniej i Krócej/Dłużej |
| `HIST_POINTS`, `HIST_POINTS_VR`, `HIST_BLEND_S`, `HIST_SPEEDS`, `HIST_DISTANCE_M` | Tryb 10 (w sekcji Trybu 10): liczba punktów (komputer / gogle), czas przejścia między scenami, tempa, odległość sceny; długość rozdziałów – pole `dur` w tablicy `HIST` |
| `T4_*` | Tryb 11: rozmiar i odległość bryły, siła perspektywy cienia (`T4_EYE_W`), zakres ruchu w 4. wymiarze, prędkość obrotu i rozpędu gałki |
| `BH_*` | Tryb 12 (w sekcji Trybu 12): masy dziury do wyboru (`BH_MASSES`), tempo spadania (`BH_PACE`: sekunda pokazu → odległość), zwolnienia przy wydarzeniach, położenie dziury (`BH_DOWN_DEG`) i dysku (nachylenie, brzegi, temperatura, jasność), wytrzymałość ciała, statku (`*_BREAK_G` – różnica przyspieszeń w g, przy której pęka), położenie statku i kolegi na starcie, dokładność śledzenia promieni (`BH_NPSI`, `BH_NPHI`) |
| `SR_*` | Tryb 8: „prędkość światła” w goglach, długość toru i statku, wysokość zegara świetlnego, prędkości do wyboru |
| `MODEL_FILES`, `PERSON_*` | pliki modeli 3D; nazwa animacji chodu i obrót modelu ludzika |
| `SCALE_*`, `SCALE_OBJECTS` | Tryb 6: lista obiektów (rozmiar, opis), progi znikania, prędkość zoomu |
| `MENU_*` | panel menu: rozmiar, odległość, położenie zakładki schowanego menu |
| `MENU_TOGGLE_BUTTON`, `FOCUS_BUTTON`, `KNIFE_BUTTON`, `RESET_BUTTON` | przypisanie przycisków kontrolerów |
| `FRAMEBUFFER_SCALE`, `FOVEATION`, `SPHERE_SEGMENTS_*` | wydajność |
| `BODIES` | dane ciał: promienie, odległości, kolory, nazwy plików tekstur |

## Jak to działa

- Cały układ to jedna `THREE.Group`. 1 j.a. = 2,5 m / 39,48 przy skali 1. **Promienie i odległości są w tej samej,
  rzeczywistej skali**, dlatego planety są mikroskopijne (średnica Ziemi to ok. 0,005 mm przy skali 1).
- Co klatkę liczony jest rozmiar każdej bryły w pikselach (z kąta widzenia i rozdzielczości gogli).
  Jeśli bryła ma ponad 1 px, rysowana jest kula z teksturą, a jeśli mniej, świecąca kropka stałej wielkości.
- Orbity planet są elipsami (Słońce w ognisku, położenie z równania Keplera) w jednej płaszczyźnie; księżyce
  krążą w płaszczyźnie równika swojej planety (np. przechylony Uran). Przy przyspieszonym czasie prędkości
  obrotu i obiegu księżyców są ograniczone do kilkudziesięciu stopni na sekundę, żeby nie migotały.
- Etykiety mają stały rozmiar kątowy. Gdy kilka ciał nakłada się w polu widzenia, wygrywają ważniejsze
  (Słońce, potem planety zewnętrzne).
- Przelot do planety zmienia skalę logarytmicznie, więc zoom ×10 000 wygląda płynnie. Przy bardzo dużej skali orbity
  planet są ukrywane, bo z bliska i tak byłyby prostymi liniami.
- **Warstwy wnętrza** są w prawdziwych proporcjach, np. skorupa Ziemi ma ok. 0,5% promienia, dlatego na przekroju
  jest cienką linią. Źródła: sejsmologia Ziemi, Księżyca (Apollo) i Marsa (InSight 2023: ciekłe jądro ~1675 km
  z warstwą stopionych krzemianów), Juno i Cassini (rozmyte jądra Jowisza i Saturna), Galileo i Cassini (oceany
  Europy, Ganimedesa, Tytana, Enceladusa), New Horizons (Pluton). Warstwy niepewne mają w nazwie „(?)”.
  Tabliczka podaje głębokość każdej warstwy w km.
- **Rzucanie:** z ruchu obiektu w ostatnich 0,1 s liczona jest prędkość i obrót. Potem prędkość maleje
  wykładniczo (`THROW_DRAG`), co daje wrażenie gęstej cieczy bez grawitacji.
- **Kosmos (koniec Podróży):** 16 różnych galaktyk, dysk i pas Drogi Mlecznej to obrazy policzone dla tej aplikacji
  (`textures/cosmos`, razem ok. 0,6 MB). Galaktyka nigdy nie jest cieńsza ani mniejsza niż kilka pikseli – zamiast migotać,
  ciemnieje. Sieć kosmiczna to punkty i miękka poświata, budowana po ok. 2,5 ms na klatkę.
- **Nóż (Tryby 2 i 4):** bez geometrii boolowskiej. Planeta jest zastępowana dwoma klonami z przeciwnymi płaszczyznami
  przycinającymi (`renderer.localClippingEnabled`). W miejscu cięcia leży płaska tarcza z koncentrycznymi warstwami
  (skorupa, płaszcz, jądro). Ich promienie są liczone dla odległości płaszczyzny od środka, więc cięcie z boku
  pokazuje tylko zewnętrzne warstwy.
- **Ludziki (Tryb 3):** 3 obiekty `InstancedMesh` (nogi, tułów, głowa) to 3 wywołania rysowania dla wszystkich
  ludzików. Każdy idzie po wielkim kole planety z lekkim losowym skręcaniem. Są dziećmi planety, więc skalują się
  i obracają razem z nią.
- Wydajność: `logarithmicDepthBuffer` (ogromny zakres skali), brak cieni, mało segmentów kul w Trybie 1,
  foveation, kilkadziesiąt wywołań rysowania na klatkę.

- **Tryb 6:** zamiast przesuwać kamerę, aplikacja skaluje obiekty. `log10(ile metrów naprawdę = 1 m w goglach)`
  zmienia się płynnie. Obiekty stoją na łuku: każdy zajmuje tyle stopni, ile wynosi jego rozmiar kątowy, więc się
  nie zasłaniają, a większe stoją dalej. Obiekty mniejsze niż 4 mm i większe niż 60 m (w goglach) płynnie znikają.
- **Planeta w Trybie 3** to ikosfera (~83 tys. trójkątów) wypchnięta szumem fraktalnym: wysokość decyduje o kolorze
  (plaża, łąka, las, skały, śnieg), poniżej poziomu morza jest ocean. Wysokość gruntu pod ludzikami liczy się
  wprost z tego samego wzoru. Machanie, kucanie i gestykulacja przy rozmowie to obroty kości szkieletu Mixamo
  dokładane do animacji stania (plik nie ma takich animacji).
- **Podróż (Tryb 5):** każda warstwa (Galaktyka, sąsiedztwo Słońca, Układ Słoneczny, Ziemia, grunt w metrach) ma
  własną skalę i jest ustawiona względem punktu zoomu, więc liczby zmiennoprzecinkowe nie tracą dokładności przy
  zoomie ×10²⁴. Gwiazdy dalej niż 3 km (w goglach) shader rysuje na sferze nieba w tym samym kierunku – stąd pas Drogi
  Mlecznej z bliska Ziemi. Planetę rysuje ten sam shader co w Trybach 13–15 (`modes/earth.js`, odmiana „scaled”): położenie oka
  liczone jest w podwójnej precyzji, więc działa to i przy 1 m = 1 m, i z kosmosu, a każde oko ma swój punkt widzenia.
- **Tryb 7** (`modes/gravity.js`, `modes/gravity-sim.js`): linie siatki są wyginane w shaderze wierzchołków (do 12 mas
  naraz): w 3D punkty przestrzeni są ściągane w stronę mas, na płachcie głębokość lejka to potencjał grawitacyjny; fale
  grawitacyjne to dwuramienna spirala rozchodząca się od pary czarnych dziur. Siatka idzie za Tobą, przeskakując o całe
  oczka, więc nie widać jej końca. Ruch: każde ciało przyciąga każde (siła ~ m₁·m₂/r²), całkowanie metodą „leapfrog”
  z krokiem 1/300 s; przy zderzeniu masa i pęd się dodają. Masy są umowne: kolejność jest prawdziwa, ale różnice dużo
  mniejsze niż w rzeczywistości, a wygięcie od planet dodatkowo wzmocnione.
- **Ludziki na planecie z modelu (opcjonalnie):** trójkąty planety są posortowane w siatkę 128 × 64 kierunków, więc „promień od
  środka” sprawdza tylko kilkadziesiąt trójkątów. Model jest dwuwarstwową skorupą, więc grunt to drugie trafienie.
  Woda jest rozpoznawana po kolorze tekstury (niebieskie = morze).

### Tryb 11 – 4D
- Bryła to lista wierzchołków o 4 współrzędnych; krawędzie, ściany i komórki (ściany 3D) liczy kod. Obrót to
  macierz 4×4 (obrót zawsze w jednej z 6 płaszczyzn: XY, XZ, YZ, XW, YW, ZW). Ręka obraca bryłę tylko w 3D –
  obroty z W są na gałce.
- **Przekrój:** punkty, w których krawędzie przebijają naszą przestrzeń (w = 0). Punkty leżące na tej samej
  komórce tworzą jedną ścianę przekroju (wielokąt) – dlatego każda ściana ma kolor swojej komórki.
- **Cień:** rzut perspektywiczny jak zdjęcie z „oka” stojącego w 4. wymiarze (`T4_EYE_W`): bliższe w W –
  większe. To dlatego tesserakt wygląda jak sześcian w sześcianie.
- **Hipersfera:** przekrój to kula o promieniu √(1 − w²); cień to 36 okręgów Hopfa (każde dwa splecione),
  a kropki na kuli pokazują, gdzie te okręgi przebijają naszą przestrzeń.

### Tryb 12 – Czarna dziura
- Dziura Schwarzschilda (bez obrotu); długości w jednostkach M = GM/c² (horyzont r = 2M). Spadasz swobodnie
  z „zerową prędkością w nieskończoności”, więc Twoja prędkość względem stojących obserwatorów to β = √(2M/r).
- **Niebo:** dla 512 kątów patrzenia ψ (gęściej przy brzegu cienia) procesor co kilka klatek śledzi wstecz promień
  światła (równanie toru fotonu d²u/dφ² = −u + 3u², u = M/r, metoda RK4). Twój ruch wchodzi przez parametr
  zderzenia b = r·sinψ/(1 − β·cosψ). Promień albo ucieka (wtedy shader bierze z mapy nieba kierunek, z którego
  naprawdę przyszło światło), albo wpada pod horyzont (czerń). Tablica u(φ) trafia do tekstury, a shader na sferze
  nieba czyta ją dla każdego piksela – obraz jest symetryczny wokół kierunku na dziurę, więc wystarcza jedna tablica.
- **Barwy:** częstotliwość światła z nieba rośnie o g = 1/(1 − β·cosψ). Mapa nieba zapisuje dla każdego punktu
  jasność i temperaturę gwiazd; po przesunięciu shader rysuje barwę ciała doskonale czarnego o temperaturze T·g
  (z bardzo przesuniętych ku czerwieni zostaje podczerwień – niewidoczna).
- **Dysk:** przecięcia promienia z płaszczyzną dysku (do 3 – stąd obraz tylnej części dysku nad cieniem i pod nim).
  Gaz krąży po orbitach kołowych; przesunięcie barwy łączy Twój ruch, ruch gazu (Doppler) i grawitację. Temperatura
  jak w cienkim dysku (r^−3/4), ale przeskalowana do światła widzialnego – prawdziwy dysk świeci w promieniach X.
- **Siły pływowe:** różnica przyspieszeń na długości L to 2GM·L/R³. Gdy przekroczy wytrzymałość (statek 30 g,
  ciało 100 g), części lecą dalej osobno: odległości wzdłuż kierunku do dziury rosną jak 0,2x² + 0,8/√x, w bok
  maleją jak 2√x − x (x = r/r₀; rozwiązania równania dewiacji geodezyjnych dla takiego spadku). To samo odsuwa statek:
  był bliżej dziury niż Ty, więc spada szybciej. Kolega trzyma się obok Ciebie plecakiem odrzutowym (naprawdę siły
  pływowe zepchnęłyby go też na linię Ty–dziura), żeby jego rozciąganie było widać z boku.
- Czas do osobliwości liczony Twoim zegarem: τ = (√2/3)·(r/M)^1,5 · GM/c³; spadanie w pokazie jest bardzo
  zwolnione (przy 10 tys. mas Słońca od horyzontu do osobliwości mija naprawdę ok. 0,07 s).

### Tryb 13 – Start rakiety
- **Rozdzielenie stopni** (`modes/rocket-sep.js`): popychacze rozsuwają stopnie z prędkością 2,3 m/s, ze złącza ucieka gaz i lecą kawałki
  lodu; pierwszy stopień obraca się wokół własnego środka masy dyszami na zimny gaz, rozkłada stery kratowe i 24 s później hamuje silnikami;
  drugi po 7,5 s odpala silnik w próżni (rosnąca bańka gazu, rozżarzająca się dysza, odpadający pierścień). Kamery „Pościg” i „Dookoła” odjeżdżają
  wtedy tak, żeby było widać oba stopnie; przycisk „Rozdzielenie ⏩” przenosi 6 s wcześniej. Siły i czasy są zbliżone do prawdziwych rakiet, kształt gazu – poglądowy.
- **Płynność:** wszystkie programy karty graficznej powstają przy odliczaniu (`warm` w `modes/rocket.js`, `warmRender` w `main.js`), a „zdjęcia” chmur
  kłębiastych (`modes/cumulus.js`) liczą się po małym pasku na klatkę.
- **Tor lotu** (`modes/rocket-flight.js`) liczony raz przy wejściu (ok. 30 ms), krok 0,02 s, w płaszczyźnie toru
  (r, θ): ciąg między wartością przy ziemi a w próżni (zależnie od ciśnienia), zużycie paliwa z impulsu właściwego,
  opór 0,5·ρ·v²·Cd·S, grawitacja GM/r² i siła odśrodkowa. Sterowanie: pionowo do T+9 s, mały obrót na zachód (2,8°), potem
  „zakręt grawitacyjny” (ciąg wzdłuż prędkości). Dławienie do 72% w gęstym powietrzu (Max Q) i ograniczenie
  przeciążenia do ok. 3,9 g. Drugi stopień: kąt ciągu z prawa „liniowej tangensy” (tg φ = a − b·t), wyłączenie,
  gdy perygeum osiągnie 200 km. Parametry dobrane przeszukaniem, żeby SECO wypadło ok. T+8:50 przy prędkości
  7,8 km/s. Pierwszy stopień po rozdzieleniu: obrót o 180° i odpalenie 3 silników „z powrotem” (hamowanie przed lądowaniem
  na barce), potem spadanie z oporem powietrza.
- **Ziemia** (`modes/earth.js`): dla każdego piksela promień od oka przecina kulę o promieniu 6371 km (wzór bez
  odejmowania wielkich liczb, więc działa i 2 m nad ziemią, i na orbicie). Atmosfera: rozpraszanie Rayleigha
  (błękit), Mie (mgiełka i jasna poświata wokół Słońca) i ozon; 10 próbek wzdłuż promienia, a przepuszczanie
  światła słonecznego z funkcji Chapmana (przybliżenie Schülera, gotowa tabela) – stąd niebo ciemnieje z wysokością,
  zachody są czerwone, a z orbity widać cienki niebieski brzeg. Powierzchnia: mapa świata 8192 px i dokładniejsze
  wycinki w rejonach pokazów i wzdłuż całej trasy rakiety z Trybu 13 (`earth.route()`: dwa miejsca na mapę na zmianę, wysyłka na kartę graficzną po kawałku, łagodne pojawianie; Europa, Pomorze, Floryda, Jukatan, Tonga, Syberia; do ok. 270 m na piksel). Chmury
  z prawdziwych zdjęć satelitów pogodowych mają wysokość (im grubsza chmura, tym wyższa: ok. 1,3–12,8 km, dobrane z jasności,
  nie zmierzone), więc widać ich boki; rzucają cień na ziemię i na siebie nawzajem. Do tego światła
  miast i błyskawice nocą, odblask Słońca na falach (wzór Coxa–Munka), poświata nocnego nieba i gwiazdy. Gdy gogle
  nie nadążają, program sam zmniejsza dokładność atmosfery i chmur (najniższy stopień: bez wysokości i cieni chmur). Ziemia zapisuje głębię, więc
  przesłania to, co jest za horyzontem.
- Przy wyrzutni leży prawdziwy teren okolic Kołobrzegu (`modes/kolobrzeg.js`): zdjęcie satelitarne, wysokości, budynki
  i drzewa 3D, molo; wyżej płynnie przechodzi w zdjęcie Pomorza i Europy, a chmury 3D (`modes/cumulus.js`) w chmury satelitarne. Dym to kilkaset billboardów liczonych w shaderze z czasu
  (przewijanie działa w obie strony); płomień to stożek z miękkimi brzegami, który rozszerza się, gdy maleje
  ciśnienie powietrza, a z daleka – jasny punkt.
- Świat jest w metrach, w układzie „wyrzutni” (x = wschód, y = góra, z = południe). Zamiast ruszać kamerą,
  przesuwamy cały świat tak, żeby wybrany punkt widzenia wypadał w Twoich oczach.

### Tryb 14 – Orbita
- **Orbita** (`modes/orbit.js`): kołowa, 410 km, nachylenie 51,64°, okres ok. 92,7 min; położenie liczone
  w układzie inercjalnym i obracane razem z Ziemią. W widoku *Kopuła* orbita jest dobrana tak, żeby stacja przeleciała
  obok miejsca zdarzenia; gdy miejsce schowa się za horyzontem, zaczyna się kolejny przelot. Słońce stoi w miejscu
  w przestrzeni, więc w czasie długich scenariuszy granica dnia i nocy przesuwa się po Ziemi.
- **Ziemia** – ten sam shader co w Trybie 13 (`modes/earth.js`) z dodatkami (włączanymi tylko tutaj):
  światło błysku oświetlające ziemię, chmury i powietrze (mgiełka wokół kuli ognistej), pierścień fali w chmurach,
  rozwiane chmury, spalony teren i pożary, krater ze stopioną skałą, tsunami na wodzie, cień parasola/kapelusza
  na ziemi, świecące niebo (warstwa 50–90 km) i poświata nocnego nieba (zielona warstwa ok. 95 km – liczona
  analitycznie jako długość drogi promienia w warstwie, dlatego najjaśniejsza przy brzegu Ziemi).
- **Wybuch jądrowy** (Glasstone i Dolan, *The Effects of Nuclear Weapons*; skalowanie z mocą W): największy
  promień kuli ognistej 60 m·W^0,4 (1 Mt ≈ 1 km, 50 Mt ≈ 4,6 km), impuls cieplny P ∝ x²·e^(2(1−x)), x = t/t_max,
  t_max = 0,0417·W^0,44 s (35% energii); temperatura kuli → barwa (krzywa Plancka) i jasność w świetle widzialnym
  (prawo Wiena). Fala uderzeniowa: Sedow–Taylor R = 1,03·(E t²/ρ)^(1/5), potem prędkość dźwięku. Chmura wznosi się
  ze stałą czasową ok. 150 s do szczytu 20 km (1 Mt) / 64 km (50 Mt); kapelusz 21 / 95 km. Kolor: rdzawy od tlenków
  azotu, potem biały od skroplonej pary.
- **Hunga Tonga**: kolumna do 57,5 km (stała czasowa 7 min), parasol na 31 km rośnie jak t^(2/3) (prąd grawitacyjny),
  fala Lamba 318 m/s, pioruny losowane z częstością do 45/s (proces Poissona w czasie sceny).
- **Chicxulub**: 10 km, 20 km/s, 60° z północnego wschodu; krater przejściowy 100 km w ok. 100 s, końcowy 180 km;
  kurtyna wyrzutu z rzutu ukośnego pod 45° (podstawa tam, gdzie właśnie spada skała: g·t²/2, góra – okruchy 2,5 km/s);
  fala w powietrzu Sedow–Taylor z energią 2·10²² J; czoło spadających sferul ok. 5 km/s po powierzchni.
- **Spadający Księżyc**: spadek radialny w problemie dwóch ciał (μ = G(M_Z + M_K)): r = r₀(1 + cos η)/2,
  t = √(r₀³/8μ)·(η + sin η) – z 384 400 km trwa 4,8 doby, zetknięcie przy 8108 km z prędkością 9,87 km/s.
  Księżyc ma stały kierunek w przestrzeni, więc nad obracającą się Ziemią przesuwa się na wschód (15°/h).
  Granica Roche’a dla ciała płynnego ok. 18 tys. km; przypływ równowagowy h ≈ 1,5·(m/M)·(R/d)³·R. Po zetknięciu model
  przybliżony, wzorowany na symulacjach wielkich zderzeń: zagłębienie ze stałą czasową ok. 4 min, spłaszczenie
  w ok. 40 min, czoło ognistej fali 4 km/s (zwalnia), płaszcz pary skalnej 1500–2200 K (barwa z krzywej Plancka).
  1800 okruchów: prędkości 2,5–12 km/s, tory liczone raz metodą żabiego skoku w polu grawitacyjnym Ziemi
  (w układzie inercjalnym, z prędkością obrotu Ziemi), co 60 s, potem interpolowane. Pęknięcia Księżyca i skorupa
  na magmie – komórki Voronoja w shaderze.
- **Zorza**: 3 kurtyny (po 2400 odcinków) wokół bieguna geomagnetycznego (80,7°N, 72,7°W) na ok. 25–28° od niego;
  fałdy i ich ruch – szum w shaderze. Barwa z wysokości: zieleń tlenu (557,7 nm) z ostrym dolnym brzegiem ok. 100 km,
  czerwień tlenu (630 nm) powyżej 200 km, fiolet azotu na dole w czasie burzy. Kurtyna jest cienka, więc świeci
  najmocniej oglądana z boku (droga w warstwie ∝ 1/cos).
- **Chmury** (grzyb, kolumna, parasol, pióropusz, kurtyna) są przestrzenne (`modes/volcloud.js`):
  promień idzie krokami przez bryłę z kłębów (szum 3D), zbiera światło i zacienienie od strony Słońca oraz własny żar;
  uwzględniona jest krzywizna Ziemi dla chmur o rozmiarach setek km.
- **Oko**: ekspozycja dopasowuje się do jasności błysku – szybko się przymyka (0,1 s), powoli otwiera (ok. 2 s).

### Tryb 15 – Lądowanie
- **Tor** (`modes/landing-flight.js`, liczony raz przy wejściu, ok. 50 ms): ten sam płaski model co przy starcie –
  grawitacja, atmosfera wykładnicza obracająca się z Ziemią. Siła normalna na kadłub jak dla walca w opływie
  newtonowskim (∝ sin²α), kąt natarcia ok. 62° w locie hipersonicznym, potem coraz większy aż do 90° (spadanie
  brzuchem). Przechył (składowa siły nośnej w płaszczyźnie toru) jest dobierany tak, żeby statek schodził łagodnie
  i nie odbił się od atmosfery. Tor jest przesuwany wzdłuż ziemi tak, żeby obrót wypadł ok. 130 m za wieżą.
- **Ciepło**: strumień w punkcie spiętrzenia ze wzoru Suttona–Gravesa (q ∝ √ρ·v³); temperatura osłony z równowagi
  promieniowania (σεT⁴ = q). Jasność plazmy rośnie z q, a jej barwa przechodzi od różu (świecący azot w rzadkim
  powietrzu) do pomarańczu (najgoręcej).
- **Lądowanie**: od obrotu do złapania tor jest wielomianem 5. stopnia (zgodne położenie, prędkość i przyspieszenie
  na początku, spoczynek na końcu); kierunek ciągu = przyspieszenie − grawitacja, więc statek pochyla się,
  przesuwając się do wieży. Przeciążenie do ok. 1,5 g.

### Tryb 16 – Kwanty
- **Fala** (`modes/quantum-wave.js`): równanie Schrödingera iψ̇ = −½∇²ψ + Vψ (ħ = m = 1) na siatce 320 × 200 liczone
  na karcie graficznej: część rzeczywista i urojona w teksturze zmiennoprzecinkowej, schemat „żabi skok” (Visscher),
  który zachowuje prawdopodobieństwo; brzegi pochłaniają falę. Ok. 120 kroków na sekundę przy ×1. Potrzebny WebGL 2
  z teksturami float (Quest ma) – bez tego działają doświadczenia 4–6.
- **Pomiar**: wynik losowany z rozkładu |ψ|²; potem fala jest „przycinana” do wybranej strony i skalowana tak,
  żeby prawdopodobieństwo znów wynosiło 1 (redukcja stanu). Szansa przejścia przez barierę jest liczona dokładnie dla
  tej samej siatki (macierz przejścia) i uśredniona po pędach w paczce.
- **Szczeliny**: miejsce trafienia jest losowane z całki Huygensa po otworach (fale walcowe e^{ikr}/√r), dla
  detektora – z sumy natężeń zamiast sumy amplitud. Fala na stole liczona jest niezależnie i daje te same prążki.
- **Spin**: P(+ wzdłuż n) = (1 + s·n)/2, po pomiarze spin = ±n. **Splątanie**: stan singletowy,
  E(a, b) = −cos(a − b); ustawienia CHSH 0°, 90° (Alicja) i 45°, 135° (Bob) dają S = 2√2. Model klasyczny:
  każda para niesie z góry kierunek λ, wyniki sign(cos(λ − a)) – daje E liniowe w kącie i |S| = 2.

### Tryb 17 – Księżyc
- **Lot** (`modes/moon-flight.js`): ruch w płaszczyźnie orbity w polu grawitacyjnym Księżyca (μ = 4,9·10¹² m³/s²,
  R = 1737,4 km). Orbita kołowa 100 km, manewr DOI (19,5 m/s, ok. 24 s ciągu) daje elipsę 100 × 15 km. Od PDI
  lądownik (15,1 t, ciąg do 44 kN, Isp 311 s) jest prowadzony algorytmem E-guidance (a = 6·ZEM/t² − 2·ZEV/t)
  przez trzy etapy z celami jak w misjach Apollo (hamowanie, brama wysoka, brama niska), na końcu pionowo 1 m/s.
  Kąt PDI jest dobierany bisekcją tak, żeby ciąg w hamowaniu nie przekraczał 97%. Masa maleje zgodnie ze
  spalaniem paliwa (zostaje ok. 0,9 t). Cały tor jest liczony raz przy wejściu w tryb (co 0,1 s) i interpolowany.
- **Powierzchnia** (`modes/moon-shaders.js`): kula Księżyca liczona w shaderze (tekstura NASA) z proceduralnymi
  kraterami w 12 skalach (od 24 km do 1,8 m): każdy kwadrat siatki ma co najwyżej jeden krater o losowym
  promieniu i głębokości, z wałem i analitycznym cieniem wewnątrz. Ten sam kod w JS liczy wysokość gruntu dla
  siatki 3D wokół miejsca lądowania (8 km) i dla chodzenia. Jasność: prawo Lommela–Seeligera z „efektem
  opozycji” (regolit świeci najjaśniej przy Słońcu za plecami). Cienie lądownika i astronauty są liczone
  w shaderze gruntu (bryły analityczne), kamieni – płaskimi plamami. Ekspozycja dopasowuje się do jasności sceny.
- **Spacer**: ruch liczony co 10 ms przy g = 1,62 m/s² (albo 9,81 / 3,71), skok z prędkością 1,7 m/s, chodzenie
  1,5 m/s; ziarna pyłu i kamień lecą po parabolach (bez oporu powietrza), młotek i piórko spadają tak samo.
  Wynik (czas skoku, zasięg rzutu, czas spadania) widać na panelu w porównaniu z Ziemią.

### Menu główne i pamięć
- Wszystkie tryby są w jednym pliku i ich obiekty powstają przy starcie strony, ale rysowany i liczony jest
  tylko aktywny tryb – liczba trybów nie zmienia płynności żadnego z nich.
- Przy powrocie do menu głównego `freeGpu()` zwalnia z karty graficznej siatki i tekstury trybu (lista obiektów
  trybu: `modeRoots()`); three.js wysyła je ponownie przy następnym wejściu. Shadery zostają (są małe, a ich
  ponowna kompilacja zacinałaby wejście). Niebo czarnej dziury jest usuwane całkiem i liczone od nowa.
- Nowe tryby (od Trybu 13) są w osobnych plikach w folderze `modes/`. `loadExtMode()` wczytuje plik dopiero po
  kliknięciu kafelka (`import()`), a po powrocie do menu `unloadExtMode()` usuwa tryb w całości – także jego dane
  w JS. Takich trybów można dodawać dowolnie wiele bez spowalniania aplikacji. Tryb dostaje od `main.js` kilka
  narzędzi (rysowanie menu, położenie oczu itd.) i oddaje obiekt z funkcjami `update`, `layout`, `dispose`,
  listą swoich przycisków i obsługą kontrolerów.
- Modele z teksturą z `models/assets/` (budynki, auta, samoloty, wieża Eiffla, Everest, wirus itd.) wczytuje
  `loadAsset()` dopiero po wejściu w tryb, który ich używa (Tryby 3, 5 i 6) – start strony się nie wydłuża.
  Zanim się wczytają (albo gdy pliku brakuje), widać prostsze kształty z kodu.

### Języki i pomoc
- Teksty w kodzie są po polsku i przechodzą przez funkcję `$t` (`lang/lang.js`). Polski tekst jest zarazem kluczem
  w słowniku angielskim `lang/en.js`, który wczytuje się tylko dla wersji angielskiej. Gdy brakuje tłumaczenia,
  zostaje tekst polski. Nowy tekst: napisz go w `$t('…')` i dopisz parę „polski: angielski” w `lang/en.js`.
- Treść samouczka w obu językach jest w `lang/help.js` (co można robić, kontrolery, klawisze), a jego wygląd
  w `lang/help-view.js`. Oba pliki wczytują się dopiero po pierwszym otwarciu pomocy.
- Napisy dłuższe niż przycisk lub tabliczka same się zmniejszają (`fitFont`).

## Struktura plików

```
index.html          – strona startowa (przycisk ENTER VR, import three.js)
main.js             – aplikacja (Tryby 1–12, menu, sterowanie); konfiguracja na górze pliku
lang/               – języki (lang.js, en.js) i samouczek (help.js, help-view.js)
modes/              – tryby wczytywane osobno: rocket.js (Tryb 13), rocket-flight.js (tor lotu), orbit.js (Tryb 14),
                      landing.js (Tryb 15), landing-flight.js (tor powrotu), earth.js (Ziemia z atmosferą,
                      wspólna dla Trybów 13–15), pad-ground.js (teren wokół wyrzutni, Tryby 13 i 15),
                      volcloud.js (przestrzenne chmury katastrof, Tryb 14), blast-ground.js (jezioro w tajdze, Tryb 14),
                      atom-fx.js (obraz Historii atomu, Tryb 10), journey-earth.js (Ziemia w Trybie 5), m3fx.js (efekty Trybu 3),
                      quantum.js (Tryb 16), quantum-wave.js (równanie Schrödingera na karcie graficznej),
                      looks.js (Słońce, korona, czarna dziura, pulsar, warkocze, pierścienie, gwiazdy w tle),
                      moves.js (ruchy ludzików), scale-models.js (autobus, wieloryb, Burj Khalifa w Trybie 6),
                      moonland.js (Tryb 17), moon-flight.js (tor lądowania), moon-shaders.js (Księżyc, niebo, grunt),
                      rover.js (łazik), mars*.js (Tryb 18: mission – etapy, trip i ship – lot, reszta – Mars), eclipse.js (Tryb 19), spacewalk.js (Tryb 20),
                      defense.js (Tryb 21), fighter.js (Tryb 22), kolobrzeg.js i cumulus.js (Kołobrzeg i chmury),
                      rocket-model.js (rakieta), rocket-sep.js (rozdzielenie stopni), ejecta.js (skały z kraterów), people-play.js (zabawy ludzików),
                      gravity.js i gravity-sim.js (Tryb 7),
                      sound.js (dźwięk), kit.js i shell.js (wspólne narzędzia nowych trybów)
lib/                – three.js r170 + dodatki (VRButton, OrbitControls, GLTFLoader, SkeletonUtils, dekoder meshoptimizer), licencja MIT
models/             – modele 3D .glb (patrz models/README.md); models/assets/ – lekkie modele do Trybów 3, 5 i 6
textures/           – tekstury planet (patrz textures/README.md); textures/earth/ – Ziemia z bliska; textures/kolobrzeg/ – teren przy wyrzutni
```

## Źródła i licencje

- **three.js** r170, licencja MIT (`lib/LICENSE-three.txt`).
- **meshoptimizer** (dekoder skompresowanych modeli), licencja MIT, Arseny Kapoulkine.
- **Mapy Merkurego, Plutona, Charona i księżyców:** NASA / JPL / USGS Astrogeology, domena publiczna (szczegóły w `textures/README.md`).
- **Tekstury:** Solar System Scope (<https://www.solarsystemscope.com/textures/>), licencja **CC BY 4.0**.
  Księżyc, Wenus, Mars, Jowisz i Neptun – tekstury przeliczone z modeli 3D dostarczonych przez autora projektu (pliki w `textures/`).
  Pluton: NASA/JHUAPL/SwRI (New Horizons), domena publiczna.
  Ziemia z bliska (`textures/earth/`, w repozytorium): NASA Blue Marble Next Generation (NASA Earth Observatory,
  domena publiczna); chmury – satelity NOAA GOES-16/18 i JMA Himawari-9 (NOAA Open Data), uzupełnione z Solar System
  Scope; wycinki – © ESA WorldCover project / Contains modified Copernicus Sentinel data (2021) processed by ESA
  WorldCover consortium (CC BY 4.0); światła nocne – Solar System Scope (CC BY 4.0); maska wody – three.js (MIT).
  Plików tekstur nie ma w repozytorium. Jak je pobrać i nazwać, opisuje [`textures/README.md`](textures/README.md).
  Bez nich aplikacja działa na kolorowych teksturach zastępczych.
- **Okolice Kołobrzegu, Pomorze i Europa:** Contains modified Copernicus Sentinel data (2021, 2025); © ESA WorldCover project;
  Copernicus DEM © DLR / Airbus, dostarczone w ramach programu Copernicus przez Unię Europejską i ESA; budynki i drogi:
  © OpenStreetMap contributors, Overture Maps Foundation (ODbL); chmury nad Europą: NOAA VIIRS (NOAA-20), 26 VI 2024.
- **Modele 3D:** Ziemia, mała planeta, ludzik (animacje Mixamo) i modele w `models/assets/` wygenerowane w Meshy AI (pliki od autora projektu), uproszczone
  narzędziem gltf-transform.
- **Dane planet:** NASA Planetary Fact Sheet (<https://nssdc.gsfc.nasa.gov/planetary/factsheet/>).
