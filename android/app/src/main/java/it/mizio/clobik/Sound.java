package it.mizio.clobik;

import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTrack;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;

/** Brevi segnali acustici, come nella versione web. */
final class Sound {
  private final ExecutorService ex = Executors.newSingleThreadExecutor();
  void beep(JSONArray f) {
    double[] hz = new double[f.length()]; for (int i = 0; i < hz.length; i++) hz[i] = f.optDouble(i, 880);
    ex.execute(() -> {
      int R = 48000, step = (int) (R * 0.09), len = (int) (R * 0.13); short[] s = new short[step * (hz.length - 1) + len + R / 20];
      for (int i = 0; i < hz.length; i++) for (int k = 0; k < len; k++) { double t = (double) k / R, v = Math.sin(2 * Math.PI * hz[i] * t) * 0.16 * Math.pow(0.008, t / 0.12) * Math.min(1, t / 0.002); int j = i * step + k; s[j] = (short) Math.max(-32767, Math.min(32767, s[j] + v * 32767)); }
      AudioTrack a = null; try {
        a = new AudioTrack.Builder().setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()).setAudioFormat(new AudioFormat.Builder().setSampleRate(R).setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build()).setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(s.length * 2).build();
        a.write(s, 0, s.length); a.play(); Thread.sleep(s.length * 1000L / R + 60);
      } catch (Exception e) { Diario.log("suono: " + e); } finally { if (a != null) a.release(); }
    });
  }
  void quit() { ex.shutdownNow(); }
}
