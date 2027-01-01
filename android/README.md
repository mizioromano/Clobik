# Clobik per Quest 3 (app nativa)

App OpenXR per Meta Quest 3/3S: passthrough, telecamera sinistra a piena frequenza (Camera2), mani e controller.
Riconoscimento, guida e soluzione sono gli stessi file della versione web (`core.js`, `track.js`, `guide.js`, `scene.js`, `solve.js`…): vengono copiati dalla radice del repository a ogni compilazione e girano in V8 (Javet). `app.js` sostituisce `xr.js`.

- Compilare: `gradle assembleRelease` (SDK 34, NDK 27.2, CMake 3.22.1). Per firmare serve `firma.properties`, che non è nel repository.
- Prova senza visore: `node test/app.test.js` (`SEME=n` cambia la partita, `DBG=1` mostra gli eventi).
- Installare: `adb install -r app-release.apk`. Nel Quest: App, filtro «Origini sconosciute», Clobik.
- Diario delle prove: `adb logcat -s Clobik` oppure `adb pull /sdcard/Android/data/it.mizio.clobik/files/diario.txt`.
