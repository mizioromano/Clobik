package it.mizio.clobik;

import android.content.Context;
import android.util.Log;
import java.io.File;
import java.io.FileWriter;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Registro delle prove: logcat (tag Clobik) e Android/data/it.mizio.clobik/files/diario.txt. Nessuna immagine, niente esce dal visore. */
final class Diario {
  private static FileWriter out;
  private static final SimpleDateFormat T = new SimpleDateFormat("HH:mm:ss.SSS", Locale.ITALY);
  static synchronized void open(Context c) {
    try { File d = c.getExternalFilesDir(null), f = new File(d, "diario.txt"); if (f.length() > 2_000_000) f.renameTo(new File(d, "diario-vecchio.txt")); out = new FileWriter(f, true); log("--- avvio " + new Date()); } catch (Exception e) { Log.w("Clobik", e); }
  }
  static synchronized void log(String s) { Log.i("Clobik", s); if (out != null) try { out.write(T.format(new Date()) + " " + s + "\n"); out.flush(); } catch (Exception e) { out = null; } }
  static void log(String s, Throwable e) { log(s + ": " + Log.getStackTraceString(e)); }
  private Diario() { }
}
