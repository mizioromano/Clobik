package it.mizio.clobik;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.provider.Settings;
import android.view.WindowManager;

public class MainActivity extends Activity {
  static final String HEADSET = "horizonos.permission.HEADSET_CAMERA";
  private App app; private long asked; private boolean byHand, generic;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    Diario.open(this);
    ask();
    app = new App(this); app.start();
  }
  /** Serve proprio questo: il permesso generico CAMERA può dare solo la telecamera dell'avatar. */
  boolean allowed() { return checkSelfPermission(HEADSET) == PackageManager.PERMISSION_GRANTED; }
  /** Una richiesta alla volta: insieme a CAMERA, sul Quest 3 questa non è stata concessa. */
  void ask() { if (!allowed()) { asked = SystemClock.elapsedRealtime(); requestPermissions(new String[] {HEADSET}, 1); } }
  /** Dal pulsante del pannello: se il visore non mostra più la finestra, apre la pagina dei permessi dell'app. */
  void askAgain() { byHand = true; ask(); }
  void askGeneric() { if (!generic && checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) { generic = true; requestPermissions(new String[] {Manifest.permission.CAMERA}, 2); } }
  @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) { super.onRequestPermissionsResult(code, p, r); for (int i = 0; i < p.length; i++) Diario.log("permesso " + p[i] + ": " + (r[i] == PackageManager.PERMISSION_GRANTED));
    if (code == 1 && byHand && !allowed() && SystemClock.elapsedRealtime() - asked < 600) { Diario.log("richiesta non mostrata: apro le impostazioni dell'app"); try { startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Exception e) { Diario.log("impostazioni", e); } }
    if (code == 1) byHand = false;
  }
  @Override protected void onResume() { super.onResume(); app.visible = true; }
  @Override protected void onPause() { app.visible = false; super.onPause(); }
  @Override protected void onDestroy() { super.onDestroy(); app.stopNow(); System.exit(0); } // OpenXR tiene stato globale: la prossima apertura riparte pulita
}
