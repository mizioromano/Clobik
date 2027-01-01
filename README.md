# Clobik

Web app in realtà mista per Meta Quest 3: riconosce il cubo di Rubik con le telecamere del visore e mostra su un cubo virtuale le mosse per risolverlo.

Si apre dal browser del Quest, in HTTPS. Il permesso «Headset cameras» si dà nella pagina, prima di entrare in AR.

## Come funziona

- `xr.js`: sessione WebXR, telecamera, pannello, mani e controller.
- `detector-worker.js` e `core.js`: trovano le facce e la posa del cubo, in due worker fuori dal ciclo grafico. La scheda grafica (`Eye` in `scene.js`) ritaglia la zona del cubo, la sfoca e calcola i bordi.
- `track.js`: segue la singola striscia mentre ruota, confrontando l’immagine con un cubo che ha uno strato a qualsiasi angolo.
- `guide.js`: raccoglie le sei facce, confronta di continuo i colori visti con lo stato e si riallinea se una mossa è saltata o sbagliata.
- `solver-worker.js`: soluzione in due fasi con [cubejs](https://github.com/ldez/cubejs) (MIT, `cube.js` e `solve.js`).
- `scene.js`: disegno WebGL. `render.js`: cubo animato della pagina iniziale.

La guida è un cubo virtuale isometrico accanto al pannello, più lontano del cubo vero e girato come lui. Il bordo del pannello è verde quando il cubo è inquadrato bene, giallo con un suggerimento quando non lo è. Il browser del Quest non comunica la posizione della telecamera: `cal` in `xr.js` contiene valori tipici.

## Prove

`node test/striscia.test.js` prova, con immagini finte, che il giro di una sola striscia non venga scambiato per il giro di tutto il cubo.

`node test/partita.test.js` gioca una partita intera con immagini finte: dita, cubo voltato, uscite dall’inquadratura (`MEZZI=1` solo mezzi giri, `STACCO=2` mosse sfuggite).

`node test/guida.test.js` prova lettura e guida senza browser, con luci variabili, dita e mosse sbagliate.

`cd test && npm install && npx playwright install chromium && npm test` usa un visore e una telecamera simulati.
