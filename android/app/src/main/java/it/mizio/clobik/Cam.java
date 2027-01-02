package it.mizio.clobik;

import android.annotation.SuppressLint;
import android.content.Context;
import android.graphics.Rect;
import android.graphics.SurfaceTexture;
import android.hardware.camera2.CameraCaptureSession;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraDevice;
import android.hardware.camera2.CameraManager;
import android.hardware.camera2.CaptureRequest;
import android.hardware.camera2.CaptureResult;
import android.hardware.camera2.TotalCaptureResult;
import android.hardware.camera2.params.OutputConfiguration;
import android.hardware.camera2.params.SessionConfiguration;
import android.hardware.camera2.params.StreamConfigurationMap;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.SystemClock;
import android.util.Range;
import android.util.Size;
import android.view.Surface;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

/** Telecamera sinistra del visore (Camera2), con posa e ottica vere. Le immagini arrivano in una texture. */
final class Cam {
  static final int W = 1280;
  /** 1280 se il visore dà l'immagine quadrata: vede anche più in basso, dove stanno le mani. Altrimenti 960. */
  static volatile int H = 960;
  private static final CameraCharacteristics.Key<Integer> SOURCE = new CameraCharacteristics.Key<>("com.meta.extra_metadata.camera_source", Integer.class), POSITION = new CameraCharacteristics.Key<>("com.meta.extra_metadata.position", Integer.class);
  final AtomicInteger fresh = new AtomicInteger();
  /** Lunghezza focale in pixel e matrice telecamera (x destra, y basso, z avanti) -> testa, per colonne. */
  volatile double focal = 868; volatile double[] toHead = nominal(-1);
  private final CameraManager man; private final SurfaceTexture tex; private final Handler h; private final HandlerThread th;
  private CameraDevice dev; private CameraCaptureSession ses; private Surface surface; private boolean wanted, opening; private long openedAt; private int gen; private final Runnable denied;

  Cam(Context c, SurfaceTexture t, Runnable denied) {
    this.denied = denied;
    man = c.getSystemService(CameraManager.class); tex = t; tex.setDefaultBufferSize(W, H); th = new HandlerThread("telecamera", android.os.Process.THREAD_PRIORITY_DISPLAY); th.start(); h = new Handler(th.getLooper());
    tex.setOnFrameAvailableListener(x -> fresh.incrementAndGet(), h); surface = new Surface(tex);
  }
  void start() { h.post(() -> { wanted = true; open(); }); }
  void stop() { h.post(() -> { wanted = false; close(); }); }
  /** Le immagini si sono fermate: chiude e riapre. */
  void revive() { h.post(() -> { if (!wanted || SystemClock.elapsedRealtime() - openedAt < 2500) return; Diario.log("telecamera ferma, riapro"); close(); open(); }); }
  void quit() { h.post(() -> { wanted = false; close(); th.quitSafely(); }); }

  private void close() { gen++; opening = false; try { if (ses != null) ses.close(); } catch (Exception ignored) { } try { if (dev != null) dev.close(); } catch (Exception ignored) { } ses = null; dev = null; }
  private void retry() { int g = gen; h.postDelayed(() -> { if (wanted && g == gen && dev == null) open(); }, 1000); }

  private static <T> T get(CameraCharacteristics c, CameraCharacteristics.Key<T> k) { try { return c.get(k); } catch (Exception e) { return null; } }
  private String pick() throws Exception {
    String left = null, any = null;
    for (String id : man.getCameraIdList()) {
      CameraCharacteristics c = man.getCameraCharacteristics(id); Integer s = get(c, SOURCE), p = get(c, POSITION), f = get(c, CameraCharacteristics.LENS_FACING);
      Diario.log("telecamera " + id + ": source " + s + " position " + p + " facing " + f); if (s == null || s != 0) continue; if (p != null && p == 0) left = id; any = id;
    }
    return left != null ? left : any;
  }
  @SuppressLint("MissingPermission") private void open() {
    if (!wanted || opening || dev != null) return; opening = true; openedAt = SystemClock.elapsedRealtime(); int g = ++gen;
    try {
      String id = pick(); if (id == null) { Diario.log("nessuna telecamera del visore"); opening = false; retry(); return; }
      CameraCharacteristics c = man.getCameraCharacteristics(id); StreamConfigurationMap map = get(c, CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP); Size[] sizes = map == null ? null : map.getOutputSizes(SurfaceTexture.class);
      H = sizes != null && Arrays.asList(sizes).contains(new Size(1280, 1280)) ? 1280 : 960; tex.setDefaultBufferSize(W, H); Diario.log("misure " + Arrays.toString(sizes) + ", scelta " + W + "x" + H); calibrate(c);
      man.openCamera(id, new CameraDevice.StateCallback() {
        @Override public void onOpened(CameraDevice d) { if (g != gen) { d.close(); return; } dev = d; opening = false; try { stream(c, g); } catch (Exception e) { Diario.log("avvio telecamera", e); close(); retry(); } }
        @Override public void onDisconnected(CameraDevice d) { d.close(); if (g != gen) return; Diario.log("telecamera scollegata"); close(); retry(); }
        @Override public void onError(CameraDevice d, int e) { d.close(); if (g != gen) return; Diario.log("errore telecamera " + e); close(); retry(); }
      }, h);
    } catch (Exception e) { Diario.log("apertura telecamera", e); if (e instanceof SecurityException) denied.run(); close(); retry(); }
  }
  private void stream(CameraCharacteristics c, int g) throws Exception {
    Range<Integer> best = null; Range<Integer>[] all = get(c, CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES);
    if (all != null) for (Range<Integer> r : all) if (best == null || r.getUpper() > best.getUpper() || (r.getUpper().equals(best.getUpper()) && r.getLower() > best.getLower())) best = r;
    Diario.log("frequenze " + Arrays.toString(all) + ", scelta " + best);
    CaptureRequest.Builder q = dev.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW); q.addTarget(surface); if (best != null) q.set(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE, best);
    dev.createCaptureSession(new SessionConfiguration(SessionConfiguration.SESSION_REGULAR, List.of(new OutputConfiguration(surface)), h::post, new CameraCaptureSession.StateCallback() {
      @Override public void onConfigured(CameraCaptureSession s) { if (g != gen) return; ses = s; try { s.setRepeatingRequest(q.build(), white(c, q, g), h); Diario.log("telecamera avviata"); } catch (Exception e) { Diario.log("richiesta immagini", e); close(); retry(); } }
      @Override public void onConfigureFailed(CameraCaptureSession s) { if (g != gen) return; Diario.log("telecamera non configurata"); close(); retry(); }
    }));
  }

  // Il bianco automatico cambia i colori mentre si gira il cubo: appena si è assestato resta fermo. Se il visore non lo permette non succede nulla, e lo dice il diario.
  private CameraCaptureSession.CaptureCallback white(CameraCharacteristics c, CaptureRequest.Builder q, int g) {
    boolean can = Boolean.TRUE.equals(get(c, CameraCharacteristics.CONTROL_AWB_LOCK_AVAILABLE)); long t0 = System.nanoTime();
    return new CameraCaptureSession.CaptureCallback() {
      boolean done;
      @Override public void onCaptureCompleted(CameraCaptureSession s, CaptureRequest r, TotalCaptureResult x) {
        double age = (System.nanoTime() - t0) / 1e9; if (done || g != gen || age < 2) return; Integer w = x.get(CaptureResult.CONTROL_AWB_STATE);
        if (age < 6 && (w == null || w != CaptureResult.CONTROL_AWB_STATE_CONVERGED)) return; done = true;
        Diario.log("bianco: stato " + w + " guadagni " + x.get(CaptureResult.COLOR_CORRECTION_GAINS) + " esposizione " + x.get(CaptureResult.SENSOR_EXPOSURE_TIME) + " iso " + x.get(CaptureResult.SENSOR_SENSITIVITY) + " blocco " + can);
        if (!can || w == null || w != CaptureResult.CONTROL_AWB_STATE_CONVERGED) return;
        try { q.set(CaptureRequest.CONTROL_AWB_LOCK, true); s.setRepeatingRequest(q.build(), null, h); } catch (Exception e) { Diario.log("bianco fermo", e); }
      }
    };
  }

  // ---- calibrazione ----
  private void calibrate(CameraCharacteristics c) {
    float[] k = get(c, CameraCharacteristics.LENS_INTRINSIC_CALIBRATION), q = get(c, CameraCharacteristics.LENS_POSE_ROTATION), t = get(c, CameraCharacteristics.LENS_POSE_TRANSLATION); Rect a = get(c, CameraCharacteristics.SENSOR_INFO_PRE_CORRECTION_ACTIVE_ARRAY_SIZE);
    Integer p = get(c, POSITION); Diario.log("ottica " + Arrays.toString(k) + " area " + a + " rotazione " + Arrays.toString(q) + " posizione " + Arrays.toString(t) + " riferimento " + get(c, CameraCharacteristics.LENS_POSE_REFERENCE) + " orologio " + get(c, CameraCharacteristics.SENSOR_INFO_TIMESTAMP_SOURCE));
    double f = 868, cx = W / 2.0, cy = H / 2.0; double[] base = nominal(p != null && p == 1 ? 1 : -1);
    if (k != null && k.length >= 4 && a != null && a.width() > 0) { // l'immagine è il ritaglio centrale del sensore, riscalato
      double s = Math.max((double) W / a.width(), (double) H / a.height()), f1 = k[0] * s, x = k[2] * s - (a.width() * s - W) / 2, y = k[3] * s - (a.height() * s - H) / 2;
      if (f1 > W * 0.55 && f1 < W * 0.85 && Math.abs(x - cx) < 60 && Math.abs(y - cy) < 60) { f = f1; cx = x; cy = y; } else Diario.log("ottica fuori dai valori attesi: uso quella tipica");
    }
    double[] m = pose(q, t, base); if (m == null) { Diario.log("posa della telecamera non valida: uso quella tipica"); m = base; }
    // Il riconoscimento considera il centro ottico al centro dell'immagine: lo scarto vero diventa una piccola rotazione.
    focal = f; toHead = mul(m, rot(Math.atan((cy - H / 2.0) / f), Math.atan((cx - W / 2.0) / f))); Diario.log("fuoco " + f + " centro " + cx + "," + cy + " posa " + Arrays.toString(toHead));
  }
  /**
   * Posa dai metadati. La documentazione non fissa il verso della rotazione, quindi fra le letture possibili
   * (diretta o inversa, assi Android o già da telecamera) vale quella vicina alla posa tipica del Quest 3, entro 12 gradi.
   */
  static double[] pose(float[] q, float[] t, double[] base) {
    if (q == null || q.length < 4) return null; double n = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]); if (n < 0.5) return null;
    double x = q[0] / n, y = q[1] / n, z = q[2] / n, w = q[3] / n, best = Math.cos(Math.toRadians(12)) * 2 + 1; double[] out = null;
    for (int inv = 0; inv < 2; inv++) for (int flip = 0; flip < 2; flip++) {
      double s = inv == 1 ? -1 : 1, a = x * s, b = y * s, c = z * s, g = flip == 1 ? -1 : 1;
      double[] m = {1 - 2 * (b * b + c * c), 2 * (a * b + c * w), 2 * (a * c - b * w), 0, g * 2 * (a * b - c * w), g * (1 - 2 * (a * a + c * c)), g * 2 * (b * c + a * w), 0, g * 2 * (a * c + b * w), g * 2 * (b * c - a * w), g * (1 - 2 * (a * a + b * b)), 0, 0, 0, 0, 1};
      double tr = 0; for (int i : new int[] {0, 1, 2, 4, 5, 6, 8, 9, 10}) tr += m[i] * base[i]; if (tr > best) { best = tr; out = m; }
    }
    if (out == null) return null; for (int i = 0; i < 3; i++) out[12 + i] = base[12 + i];
    if (t != null && t.length >= 3 && Math.abs(t[0] - base[12]) < 0.02 && Math.abs(t[1] - base[13]) < 0.04 && Math.abs(Math.abs(t[2]) - Math.abs(base[14])) < 0.04) { out[12] = t[0]; out[13] = t[1]; out[14] = -Math.abs(t[2]); }
    return out;
  }
  static double[] nominal(int side) { double c = Math.cos(0.19), s = Math.sin(0.19); return new double[] {1, 0, 0, 0, 0, -c, s, 0, 0, -s, -c, 0, 0.032 * side, -0.0125, -0.075, 1}; }
  /** Rotazione nella telecamera: porta l'asse ottico verso l'alto di up e verso sinistra di left. */
  static double[] rot(double up, double left) { double c = Math.cos(up), s = Math.sin(up), d = Math.cos(left), e = Math.sin(left); return new double[] {d, 0, e, 0, -s * e, c, s * d, 0, -c * e, -s, c * d, 0, 0, 0, 0, 1}; }
  static double[] mul(double[] a, double[] b) { double[] o = new double[16]; for (int c = 0; c < 4; c++) for (int r = 0; r < 4; r++) for (int k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; }
}
