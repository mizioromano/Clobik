# Clobik

Web app in realtà mista per Meta Quest 3: riconosce il cubo di Rubik con le telecamere del visore e mostra con frecce le mosse per risolverlo.

Si apre dal browser del Quest, in HTTPS. Il permesso «Headset cameras» si dà nella pagina, prima di entrare in AR.

## Come funziona

- `xr.js`: sessione WebXR, telecamera, pannello, mani e controller.
- `detector-worker.js` e `core.js`: trovano le facce nel fotogramma e la posa del cubo, fuori dal ciclo grafico.
- `guide.js`: raccoglie le sei facce, segue le mosse, corregge quelle sbagliate.
- `solver-worker.js`: soluzione in due fasi con [cubejs](https://github.com/ldez/cubejs) (MIT, `cube.js` e `solve.js`).
- `scene.js`: disegno WebGL. `render.js`: cubo animato della pagina iniziale.

Il browser del Quest non comunica la posizione della telecamera: `CAL0` in `xr.js` contiene valori di partenza e il pulsante **Allinea** li corregge.

## Prove

`cd test && npm install && npx playwright install chromium && npm test` usa un visore e una telecamera simulati.
