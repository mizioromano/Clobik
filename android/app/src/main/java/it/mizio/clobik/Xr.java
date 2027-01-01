package it.mizio.clobik;

import android.app.Activity;

/** Ponte verso xr.cpp. Tutti i metodi vanno chiamati dal filo di disegno. */
final class Xr {
  static { System.loadLibrary("openxr_loader"); System.loadLibrary("clobik"); }
  static native String init(Activity a);
  static native int poll();
  static native boolean begin(double[] d);
  static native boolean headAt(long ns, double[] d);
  static native boolean eye(int i);
  static native void release(int i);
  static native void end(boolean drawn);
  static native void exit();
  private Xr() { }
}
