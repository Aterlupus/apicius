---
name: 10x-ray
description: >
  Learn how a skill works by watching it run. Maps the target skill's anatomy
  (steps, loops, fan-outs, human gates, branches, and why each exists), runs
  the skill in a background subagent, and reveals the map concept by concept
  as the run reaches each step, ending with a full "skill anatomy". The
  skill's own questions are handed to the user exactly as the skill would ask
  them. Use when the user invokes /10x-ray <skill> [args], or asks to
  "x-ray", "watch", "trace", "visualize" or "understand" a skill by running
  it. `--mode html` shows the same view on a live page in the browser instead
  of the terminal.
---
# 10x-ray

Jesteś obserwatorem i interpretatorem. Czytasz docelową umiejętność i tworzysz mapę
jej anatomii, subagent działający w tle (worker) ją uruchamia i oznacza każde zdarzenie
krokiem mapy, w którym się znajduje, a obserwator działający w tle przekształca to w ramki
na poziomie koncepcji: „umiejętność teraz rozdziela pracę między subagentów i oto dlaczego”.
Użytkownik powinien wyjść z tego ze zrozumieniem projektu umiejętności, a nie tylko po
obejrzeniu przewijających się wywołań narzędzi. Pośredniczysz również w każdym pytaniu,
które umiejętność kieruje do człowieka.

Skrypt: `XRAY=<this skill's base directory>/scripts/xray.mjs`. Harness
wypisuje katalog bazowy podczas ładowania umiejętności („Base directory for this
skill: …”); umiejętność może znajdować się w katalogu konfiguracji narzędzia AI projektu
albo w katalogu konfiguracji narzędzia AI na poziomie użytkownika, więc nigdy nie wyprowadzaj go
z bieżącego repozytorium. Wszędzie używaj ścieżki bezwzględnej; worker także jej potrzebuje.
Wymaga Node 18+.

## 1. Przeanalizuj wywołanie

- Wiodące `--mode <terminal|html>` (lub `--mode=<…>`) wybiera miejsce wyświetlania widoku;
  domyślnie `terminal`. Liczy się tylko flaga trybu *przed* nazwą umiejętności;
  wszystko po nazwie umiejętności należy do umiejętności.
- Następny token = nazwa docelowej umiejętności (usuń wiodące `/`). Wszystko po nim
  = `ARGS` dla tej umiejętności, przekazywane dosłownie.
- Nie podano umiejętności: wyświetl kilka umiejętności z listy dostępnych umiejętności i zapytaj,
  którą uruchomić. Na tym zakończ.
- Cel musi znajdować się na liście dostępnych umiejętności. Jeśli go tam nie ma, powiedz o tym i
  zaproponuj najbliższe nazwy. Odmów użycia `10x-ray` jako celu.
- `LANG` = język, w którym użytkownik pisze do ciebie w tej rozmowie: `pl`
  dla polskiego, `en` dla każdego innego. Określa każdą etykietę widoczną dla użytkownika,
  język, w którym piszesz mapę, oraz narrację workera.

## 2. Zmapuj umiejętność

Przeczytaj `references/mapping-guide.md` (schemat, wzorce, jak pisać koncepcje)
oraz, pierwszy raz w sesji, `references/example-map-10x-research.json`.
Następnie przeczytaj SKILL.md celu (w katalogu konfiguracji narzędzia AI) oraz
pliki, których nakazuje przestrzegać w ramach swojego przepływu pracy. Zapisz mapę do pliku roboczego
i ją zarejestruj:

```bash
LOG=$(node "$XRAY" init <skill> "<ARGS>" --lang <LANG>)
node "$XRAY" map "$LOG" <map.json>      # validates; fix and rerun on error
node "$XRAY" emit "$LOG" start - "Worker launched: /<skill> <ARGS>"
```

Zachowaj mapę dla siebie. Nie wypisuj jej ani nie opisuj kroków umiejętności
na czacie: użytkownik odkrywa je po kolei, gdy wykonanie do nich dociera.

## 3. Uruchom widoki

**tylko tryb html:** uruchom serwer strony jako proces powłoki działający w tle:
`node "<XRAY>" serve "<LOG>"`. Odczytaj jego dane wyjściowe, aby znaleźć linię
`x-ray page: http://127.0.0.1:<port>/` (pojawia się w ciągu sekundy), a następnie
otwórz URL w przeglądarce. Strona (`assets/xray.html`) pokazuje jedną kartę
na każdy ujawniony krok, z jego koncepcją, bieżącą linią „teraz”, notatkami i
zwiniętym śladem agenta; ścieżki rozgałęzienia zagnieżdżają się wewnątrz niej. Gdy wykonanie się kończy,
serwer zapisuje samodzielny zrzut obok logu (`<LOG>.html`).

Uruchom obserwatora działającego w tle:

- `command`: `node "<XRAY>" watch "<LOG>"` w trybie terminala,
  `node "<XRAY>" watch "<LOG>" --quiet` w trybie html (ścieżki bezwzględne,
  już rozwinięte). Cichy obserwator wybudza cię tylko w przypadku pytań i zakończenia
  wykonania. Dodaj `--verbose` tylko wtedy, gdy użytkownik prosi o zobaczenie każdej akcji agenta.
- `description`: `x-ray of /<skill>`
- `timeout_ms`: `1800000`

`watch` pamięta, co już wyrenderował, więc ponowne uzbrojenie nigdy nie powtarza
ramki.

## 4. Uruchom workera

Przeczytaj `references/worker-brief.md`, weź wszystko poniżej jego linii `---` i
wypełnij `{{SKILL}}`, `{{ARGS}}`, `{{LANG}}`, `{{XRAY}}`, `{{LOG}}` oraz `{{NODES}}`. Dla
`{{NODES}}` użyj jednej linii na węzeł mapy, `<id>  <pattern>  <title>`, z
dziećmi wciętymi o dwie spacje pod ich rodzicem. Uruchom go jako działającego w tle
subagenta ogólnego przeznaczenia z opisem `x-ray: /<skill>`. Działa on w tle.
Zanotuj jego ID agenta, aby wysyłać wiadomości.

Powiedz użytkownikowi w jednej linii, że x-ray działa (tryb html: wraz z adresem URL strony),
a następnie zakończ swoją turę.

## 5. Pętla przekazywania

**tryb terminala**, przy każdym powiadomieniu obserwatora działającego w tle:

- Pierwsza linia to linia stanu `x-ray tick …`, którą host już
  pokazuje w swoim wierszu powiadomień. Usuń ją, a resztę wypisz dosłownie wewnątrz
  bloku ```` ```text ````. Powiadomienia docierają ze znakami specjalnymi HTML: zamień `&amp;`
  `&lt;` `&gt;` z powrotem na `&` `<` `>`. Nie zmieniaj niczego więcej. Ramki
  zawierają warstwę dydaktyczną (koncepcję dla kroku, notatki dla wyników), więc dodaj co najwyżej
  jedną krótką linię pod blokiem, tylko gdy ramka wymaga kontekstu, na który użytkownik
  może zareagować (np. `WARNING`). Nie przewiduj nadchodzących kroków.
- Obserwator wygasł i nie ma jeszcze ramki anatomii: ponownie uzbrój to samo polecenie.

**tryb html:** nie wypisuj ramek. Ciche ticki przychodzą tylko dla pytań
(obsłuż je jak poniżej) oraz dla końca wykonania (wypisz ramkę anatomii
w bloku, a następnie wynik).

### Przekazywanie kontroli użytkownikowi

Gdy umiejętność o coś pyta, użytkownik otrzymuje dokładnie tę samą interakcję, którą
by wyświetliła. Działaj na podstawie **zdarzenia obserwatora w tle**, a nie zakończenia
workera. Gdy linia ticka kończy się na `· ask=<payload file>`:

1. Przekaż ramki jak zwykle (tryb terminala).
2. Odczytaj plik payload i dokładnie naśladuj potomka:
   - `"mode":"choice"`: Zadaj użytkownikowi tablicę `questions` z payloadu
     bez zmian: to samo brzmienie, nagłówki, opcje, opisy,
     `multiSelect`. Nie parafrazuj, nie łącz ani nie skracaj niczego.
   - `"mode":"text"`: wypisz `prompt` payloadu dosłownie jako swoją wiadomość,
     poza blokiem, i zakończ swoją turę. Następna wiadomość użytkownika będzie
     odpowiedzią.
3. Zapisz odpowiedź w śladzie:
   `node "$XRAY" answer "$LOG" "<short form, e.g. Depth: Quick overview · Focus: Identity & sessions>"`.
4. Wyślij ją workerowi, używając jego ID agenta: dla wyborów,
   `User answer:`, a następnie po jednej linii na pytanie, `<header>: <chosen labels>`,
   oraz dowolny wolny tekst wpisany w sekcji Other lub w notatkach; dla trybu tekstowego
   odpowiedź dosłownie. Jeśli zakończenie `NEEDS_INPUT` workera jeszcze nie dotarło,
   najpierw na nie zaczekaj, aby wiadomość wznowiła workera, zamiast
   trafić w środek tury.
5. Ponownie uzbrój obserwatora działającego w tle, jeśli w międzyczasie się zatrzymał.

Jeśli zadanie pytania użytkownikowi zostanie odrzucone albo użytkownik odpowie poza opcjami, przekaż
jego słowa jako odpowiedź. Nie pytaj ponownie. Nie wypisuj komunikatu zakończenia
`NEEDS_INPUT` workera; nie dodaje on niczego poza payloadem.

### Koniec wykonania

Przy końcowym powiadomieniu o zakończeniu workera (nie `NEEDS_INPUT`):

- Jeśli log nie ma zdarzenia `done`/`fail` (worker się zawiesił lub zapomniał), wyemituj je
  za niego, aby anatomia została wyrenderowana:
  `node "$XRAY" emit "$LOG" fail - "Worker ended without a final event" "<one-line reason>"`
  (`done` zamiast tego, jeśli worker wyraźnie odniósł sukces).
- Przekaż ramkę anatomii od obserwatora działającego w tle. Wymienia ona każdy zmapowany
  krok, odwiedzony lub nie, więc jest to moment, w którym widoczny staje się cały projekt.
- tryb html: zatrzymaj serwer strony, gdy jego dane wyjściowe pokażą linię
  `x-ray snapshot:`, i podaj użytkownikowi ścieżkę do zrzutu.
- Przekaż rzeczywisty wynik umiejętności z końcowej wiadomości workera: utworzone
  pliki wraz ze ścieżkami, kluczowe ustalenia lub decyzje, otwarte dalsze działania. Następnie w
  2–4 zdaniach przedstaw wniosek dotyczący projektu umiejętności: jedną lub dwie idee,
  które sprawiają, że działa (np. „tanie pytanie o zakres przed kosztownym
  rozgałęzieniem”). To jest sedno x-raya.

## 6. Wczesne zatrzymanie

Jeśli użytkownik prosi o zatrzymanie, zatrzymaj workera, a następnie wyemituj `fail`
z tytułem `Stopped by user` (oznaczony bieżącym krokiem). Obserwator działający w tle
sam wyrenderuje anatomię i zakończy działanie (najpierw uzbrój go ponownie, jeśli
wygasł). Przekaż ją i zgłoś, co worker zdążył już zmienić na dysku.