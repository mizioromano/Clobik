package it.mizio.clobik;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.view.WindowManager;

public class MainActivity extends Activity {
  static final String HEADSET = "horizonos.permission.HEADSET_CAMERA";
  private App app;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    Diario.open(this);
    if (!allowed()) requestPermissions(new String[] {HEADSET, Manifest.permission.CAMERA}, 1);
    app = new App(this); app.start();
  }
  /** Basta uno dei due permessi: quello del visore o quello generico delle telecamere. */
  boolean allowed() { return checkSelfPermission(HEADSET) == PackageManager.PERMISSION_GRANTED || checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED; }
  @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) { super.onRequestPermissionsResult(code, p, r); for (int i = 0; i < p.length; i++) Diario.log("permesso " + p[i] + ": " + (r[i] == PackageManager.PERMISSION_GRANTED)); }
  @Override protected void onResume() { super.onResume(); app.visible = true; }
  @Override protected void onPause() { app.visible = false; super.onPause(); }
  @Override protected void onDestroy() { super.onDestroy(); app.stopNow(); System.exit(0); } // OpenXR tiene stato globale: la prossima apertura riparte pulita
}
