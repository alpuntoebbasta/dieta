# Cucina

Web app per iPhone che legge il menu e la spesa dal Google Sheet "Ricettario Fitness".

- **Oggi:** i 5 pasti del giorno, con kcal, proteine e indicazione se prenderli dal frigo o dal freezer. Tocca un pasto per vedere ingredienti e procedimento.
- **Settimana:** il menu da lunedì a venerdì. Tocca un giorno per aprirlo.
- **Spesa:** la lista della settimana con le caselle da spuntare. Le spunte finiscono nella colonna Preso del foglio, anche se le metti senza rete (partono appena torna la connessione).
- **Cucina:** le preparazioni del weekend in ordine, prima il forno e poi le cotture più lunghe. Per ogni piatto vedi le porzioni totali, quante vanno in frigo e quante in freezer, e gli ingredienti già moltiplicati. Se una porzione supera i giorni di conservazione, l'app ti dice di prepararla la sera prima.
- **Ricette:** tutte le ricette del database, con ingredienti, procedimento, giorni in frigo, se si possono congelare, costo e voto. Si possono filtrare (pranzi e cene, colazioni, spuntini, congelabili) e cercare per nome o ingrediente.

L'app legge solo quello che scrive l'attività programmata del sabato: menu, ricette e spesa si cambiano nel foglio, non qui.

## Installazione (una volta sola)

### 1. Lo script Google

Questo è un progetto Apps Script **separato** da quello dell'app Allenamento.

1. Vai su [script.google.com](https://script.google.com) e premi **Nuovo progetto**. Rinominalo "Cucina".
2. Cancella il contenuto di `Codice.gs` e incolla tutto `apps-script/Code.gs`. Salva.
3. Apri **Impostazioni progetto** (l'ingranaggio):
   - come fuso orario scegli `(GMT+01:00) Roma`;
   - in **Proprietà script** aggiungi `TOKEN` con una chiave segreta nuova, diversa da quella dell'app Allenamento.
4. Premi **Esegui il deployment > Nuovo deployment** e scegli il tipo **App web**. Imposta Esegui come: **Me** e Chi ha accesso: **Chiunque**.
5. Autorizza l'accesso. Se compare "app non verificata", scegli **Avanzate > Vai a … (non sicuro)**.
6. Copia l'URL che finisce con `/exec`.

### 2. GitHub Pages

Nel repository vai su **Settings > Pages**, scegli il branch `main` e la cartella `/ (root)`, poi premi **Save**.

### 3. Sull'iPhone

1. Apri l'indirizzo di GitHub Pages con **Safari**, poi **Condividi > Aggiungi alla schermata Home**.
2. Apri l'app dall'icona, tocca l'ingranaggio e incolla URL e chiave. Poi tocca **Salva e prova**.

## Aggiornare

- **App:** carica i file nuovi e cambia `VERSION` in `sw.js`.
- **Script:** incolla il codice nuovo, poi vai su **Esegui il deployment > Gestisci deployment**, tocca la matita e scegli **Nuova versione**. L'URL non cambia.

## Note

L'app si basa sulle colonne attuali delle schede Ricette (A-N), Menu settimana (A-I) e Spesa (A-D). Nella Spesa, una riga senza casella nella colonna Preso viene mostrata come titolo di reparto.
