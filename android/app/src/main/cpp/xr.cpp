// Strato sottile sopra OpenXR: sessione, passthrough, occhi, testa, mani e controller. Tutto il resto è in Java e JavaScript.
#include <jni.h>
#include <android/log.h>
#include <EGL/egl.h>
#include <GLES3/gl3.h>
#include <GLES2/gl2ext.h>
#include <time.h>
#include <math.h>
#include <string.h>
#include <string>
#include <vector>
#define XR_USE_PLATFORM_ANDROID
#define XR_USE_GRAPHICS_API_OPENGL_ES
#define XR_USE_TIMESPEC
#include <openxr/openxr.h>
#include <openxr/openxr_platform.h>

#define LOG(...) __android_log_print(ANDROID_LOG_INFO, "Clobik", __VA_ARGS__)
namespace {
std::string error;
XrInstance inst = XR_NULL_HANDLE; XrSystemId sys = 0; XrSession ses = XR_NULL_HANDLE; XrSpace local = XR_NULL_HANDLE, view = XR_NULL_HANDLE;
bool running = false, ending = false, frameOpen = false; XrFrameState fs{XR_TYPE_FRAME_STATE};
bool hasHands = false, hasAim = false, hasRate = false, hasPerf = false;
struct Eye { XrSwapchain sc = XR_NULL_HANDLE; int w = 0, h = 0; std::vector<XrSwapchainImageOpenGLESKHR> img; std::vector<GLuint> fbo; GLuint depth = 0; bool held = false; } eyes[2];
XrView views[2]; XrCompositionLayerProjectionView pv[2];
XrPassthroughFB pass = XR_NULL_HANDLE; XrPassthroughLayerFB passLayer = XR_NULL_HANDLE;
XrHandTrackerEXT hand[2] = {XR_NULL_HANDLE, XR_NULL_HANDLE};
XrActionSet set = XR_NULL_HANDLE; XrAction aimA, trigA; XrPath side[2]; XrSpace aimS[2] = {XR_NULL_HANDLE, XR_NULL_HANDLE};
PFN_xrConvertTimespecTimeToTimeKHR toXr = nullptr; PFN_xrConvertTimeToTimespecTimeKHR fromXr = nullptr;
PFN_xrLocateHandJointsEXT locateJoints = nullptr;
PFNGLFRAMEBUFFERTEXTURE2DMULTISAMPLEEXTPROC texMS = nullptr; PFNGLRENDERBUFFERSTORAGEMULTISAMPLEEXTPROC rbMS = nullptr;
EGLDisplay dpy; EGLContext ctx; EGLConfig cfg; EGLSurface srf;

bool ok(XrResult r, const char* what) {
  if (XR_SUCCEEDED(r)) return true;
  char b[XR_MAX_RESULT_STRING_SIZE] = ""; if (inst) xrResultToString(inst, r, b); else snprintf(b, sizeof b, "%d", r);
  error = std::string(what) + ": " + b; LOG("ERRORE %s", error.c_str()); return false;
}
template <class F> bool fn(const char* n, F& f) { f = nullptr; return XR_SUCCEEDED(xrGetInstanceProcAddr(inst, n, (PFN_xrVoidFunction*)&f)) && f; }

bool egl() {
  dpy = eglGetDisplay(EGL_DEFAULT_DISPLAY); eglInitialize(dpy, nullptr, nullptr);
  const EGLint a[] = {EGL_RENDERABLE_TYPE, EGL_OPENGL_ES3_BIT, EGL_SURFACE_TYPE, EGL_PBUFFER_BIT, EGL_RED_SIZE, 8, EGL_GREEN_SIZE, 8, EGL_BLUE_SIZE, 8, EGL_ALPHA_SIZE, 8, EGL_NONE}; EGLint n = 0;
  if (!eglChooseConfig(dpy, a, &cfg, 1, &n) || !n) { error = "EGL config"; return false; }
  const EGLint c[] = {EGL_CONTEXT_CLIENT_VERSION, 3, EGL_NONE}, p[] = {EGL_WIDTH, 16, EGL_HEIGHT, 16, EGL_NONE};
  ctx = eglCreateContext(dpy, cfg, EGL_NO_CONTEXT, c); srf = eglCreatePbufferSurface(dpy, cfg, p);
  if (!eglMakeCurrent(dpy, srf, srf, ctx)) { error = "EGL context"; return false; }
  texMS = (PFNGLFRAMEBUFFERTEXTURE2DMULTISAMPLEEXTPROC)eglGetProcAddress("glFramebufferTexture2DMultisampleEXT"); rbMS = (PFNGLRENDERBUFFERSTORAGEMULTISAMPLEEXTPROC)eglGetProcAddress("glRenderbufferStorageMultisampleEXT");
  const char* ext = (const char*)glGetString(GL_EXTENSIONS); if (!ext || !strstr(ext, "GL_EXT_multisampled_render_to_texture")) texMS = nullptr;
  return true;
}
bool instance(JavaVM* vm, jobject act) {
  PFN_xrInitializeLoaderKHR init = nullptr; xrGetInstanceProcAddr(XR_NULL_HANDLE, "xrInitializeLoaderKHR", (PFN_xrVoidFunction*)&init);
  if (!init) { error = "OpenXR loader"; return false; }
  XrLoaderInitInfoAndroidKHR li{XR_TYPE_LOADER_INIT_INFO_ANDROID_KHR}; li.applicationVM = vm; li.applicationContext = act;
  if (!ok(init((XrLoaderInitInfoBaseHeaderKHR*)&li), "xrInitializeLoader")) return false;
  uint32_t n = 0; if (!ok(xrEnumerateInstanceExtensionProperties(nullptr, 0, &n, nullptr), "estensioni")) return false;
  std::vector<XrExtensionProperties> av(n, {XR_TYPE_EXTENSION_PROPERTIES}); xrEnumerateInstanceExtensionProperties(nullptr, n, &n, av.data());
  auto has = [&](const char* e) { for (auto& x : av) if (!strcmp(x.extensionName, e)) return true; return false; };
  std::vector<const char*> use;
  for (const char* e : {XR_KHR_ANDROID_CREATE_INSTANCE_EXTENSION_NAME, XR_KHR_OPENGL_ES_ENABLE_EXTENSION_NAME, XR_KHR_CONVERT_TIMESPEC_TIME_EXTENSION_NAME, XR_FB_PASSTHROUGH_EXTENSION_NAME}) { if (!has(e)) { error = std::string("manca ") + e; return false; } use.push_back(e); }
  auto maybe = [&](const char* e) { bool h = has(e); if (h) use.push_back(e); return h; };
  hasHands = maybe(XR_EXT_HAND_TRACKING_EXTENSION_NAME); hasAim = hasHands && maybe(XR_FB_HAND_TRACKING_AIM_EXTENSION_NAME); hasRate = maybe(XR_FB_DISPLAY_REFRESH_RATE_EXTENSION_NAME); hasPerf = maybe(XR_EXT_PERFORMANCE_SETTINGS_EXTENSION_NAME);
  XrInstanceCreateInfoAndroidKHR ai{XR_TYPE_INSTANCE_CREATE_INFO_ANDROID_KHR}; ai.applicationVM = vm; ai.applicationActivity = act;
  XrInstanceCreateInfo ci{XR_TYPE_INSTANCE_CREATE_INFO, &ai}; strcpy(ci.applicationInfo.applicationName, "Clobik"); ci.applicationInfo.applicationVersion = 1; strcpy(ci.applicationInfo.engineName, "Clobik"); ci.applicationInfo.apiVersion = XR_API_VERSION_1_0;
  ci.enabledExtensionCount = use.size(); ci.enabledExtensionNames = use.data();
  return ok(xrCreateInstance(&ci, &inst), "xrCreateInstance");
}
bool session() {
  XrSystemGetInfo gi{XR_TYPE_SYSTEM_GET_INFO}; gi.formFactor = XR_FORM_FACTOR_HEAD_MOUNTED_DISPLAY; if (!ok(xrGetSystem(inst, &gi, &sys), "xrGetSystem")) return false;
  PFN_xrGetOpenGLESGraphicsRequirementsKHR req; if (!fn("xrGetOpenGLESGraphicsRequirementsKHR", req)) return false;
  XrGraphicsRequirementsOpenGLESKHR gr{XR_TYPE_GRAPHICS_REQUIREMENTS_OPENGL_ES_KHR}; req(inst, sys, &gr);
  XrGraphicsBindingOpenGLESAndroidKHR gb{XR_TYPE_GRAPHICS_BINDING_OPENGL_ES_ANDROID_KHR}; gb.display = dpy; gb.config = cfg; gb.context = ctx;
  XrSessionCreateInfo si{XR_TYPE_SESSION_CREATE_INFO, &gb}; si.systemId = sys; if (!ok(xrCreateSession(inst, &si, &ses), "xrCreateSession")) return false;
  XrReferenceSpaceCreateInfo rs{XR_TYPE_REFERENCE_SPACE_CREATE_INFO}; rs.poseInReferenceSpace.orientation.w = 1;
  rs.referenceSpaceType = XR_REFERENCE_SPACE_TYPE_LOCAL; if (!ok(xrCreateReferenceSpace(ses, &rs, &local), "spazio")) return false;
  rs.referenceSpaceType = XR_REFERENCE_SPACE_TYPE_VIEW; if (!ok(xrCreateReferenceSpace(ses, &rs, &view), "spazio")) return false;
  fn("xrConvertTimespecTimeToTimeKHR", toXr); fn("xrConvertTimeToTimespecTimeKHR", fromXr);
  // occhi
  uint32_t n = 0; XrViewConfigurationView vc[2] = {{XR_TYPE_VIEW_CONFIGURATION_VIEW}, {XR_TYPE_VIEW_CONFIGURATION_VIEW}};
  if (!ok(xrEnumerateViewConfigurationViews(inst, sys, XR_VIEW_CONFIGURATION_TYPE_PRIMARY_STEREO, 2, &n, vc), "viste")) return false;
  uint32_t nf = 0; xrEnumerateSwapchainFormats(ses, 0, &nf, nullptr); std::vector<int64_t> fm(nf); xrEnumerateSwapchainFormats(ses, nf, &nf, fm.data()); int64_t fmt = fm.empty() ? GL_RGBA8 : fm[0]; for (auto f : fm) if (f == GL_SRGB8_ALPHA8) fmt = f;
  for (int i = 0; i < 2; i++) {
    Eye& e = eyes[i]; e.w = vc[i].recommendedImageRectWidth; e.h = vc[i].recommendedImageRectHeight;
    XrSwapchainCreateInfo sc{XR_TYPE_SWAPCHAIN_CREATE_INFO}; sc.usageFlags = XR_SWAPCHAIN_USAGE_COLOR_ATTACHMENT_BIT | XR_SWAPCHAIN_USAGE_SAMPLED_BIT; sc.format = fmt; sc.sampleCount = sc.faceCount = sc.arraySize = sc.mipCount = 1; sc.width = e.w; sc.height = e.h;
    if (!ok(xrCreateSwapchain(ses, &sc, &e.sc), "swapchain")) return false;
    uint32_t k = 0; xrEnumerateSwapchainImages(e.sc, 0, &k, nullptr); e.img.assign(k, {XR_TYPE_SWAPCHAIN_IMAGE_OPENGL_ES_KHR}); if (!ok(xrEnumerateSwapchainImages(e.sc, k, &k, (XrSwapchainImageBaseHeader*)e.img.data()), "immagini")) return false;
    glGenRenderbuffers(1, &e.depth); glBindRenderbuffer(GL_RENDERBUFFER, e.depth); if (texMS && rbMS) rbMS(GL_RENDERBUFFER, 4, GL_DEPTH_COMPONENT24, e.w, e.h); else glRenderbufferStorage(GL_RENDERBUFFER, GL_DEPTH_COMPONENT24, e.w, e.h);
    e.fbo.resize(k); glGenFramebuffers(k, e.fbo.data());
    for (uint32_t j = 0; j < k; j++) { glBindFramebuffer(GL_FRAMEBUFFER, e.fbo[j]); if (texMS && rbMS) texMS(GL_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_TEXTURE_2D, e.img[j].image, 0, 4); else glFramebufferTexture2D(GL_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_TEXTURE_2D, e.img[j].image, 0); glFramebufferRenderbuffer(GL_FRAMEBUFFER, GL_DEPTH_ATTACHMENT, GL_RENDERBUFFER, e.depth);
      GLenum s = glCheckFramebufferStatus(GL_FRAMEBUFFER); if (s != GL_FRAMEBUFFER_COMPLETE) { error = "framebuffer " + std::to_string(s); return false; } }
  }
  glDisable(0x8DB9); // GL_FRAMEBUFFER_SRGB_EXT: i colori sono già in sRGB, come nella versione web
  // la stanza dietro al disegno
  PFN_xrCreatePassthroughFB cp; PFN_xrCreatePassthroughLayerFB cl; if (!fn("xrCreatePassthroughFB", cp) || !fn("xrCreatePassthroughLayerFB", cl)) { error = "passthrough"; return false; }
  XrPassthroughCreateInfoFB pi{XR_TYPE_PASSTHROUGH_CREATE_INFO_FB}; pi.flags = XR_PASSTHROUGH_IS_RUNNING_AT_CREATION_BIT_FB; if (!ok(cp(ses, &pi, &pass), "passthrough")) return false;
  XrPassthroughLayerCreateInfoFB pl{XR_TYPE_PASSTHROUGH_LAYER_CREATE_INFO_FB}; pl.passthrough = pass; pl.purpose = XR_PASSTHROUGH_LAYER_PURPOSE_RECONSTRUCTION_FB; pl.flags = XR_PASSTHROUGH_IS_RUNNING_AT_CREATION_BIT_FB; if (!ok(cl(ses, &pl, &passLayer), "passthrough")) return false;
  // mani
  if (hasHands) { PFN_xrCreateHandTrackerEXT ch; if (fn("xrCreateHandTrackerEXT", ch) && fn("xrLocateHandJointsEXT", locateJoints)) for (int i = 0; i < 2; i++) { XrHandTrackerCreateInfoEXT hi{XR_TYPE_HAND_TRACKER_CREATE_INFO_EXT}; hi.hand = i ? XR_HAND_RIGHT_EXT : XR_HAND_LEFT_EXT; hi.handJointSet = XR_HAND_JOINT_SET_DEFAULT_EXT; if (XR_FAILED(ch(ses, &hi, &hand[i]))) hand[i] = XR_NULL_HANDLE; } }
  // controller
  auto path = [](const char* s) { XrPath p; xrStringToPath(inst, s, &p); return p; }; side[0] = path("/user/hand/left"); side[1] = path("/user/hand/right");
  XrActionSetCreateInfo as{XR_TYPE_ACTION_SET_CREATE_INFO}; strcpy(as.actionSetName, "clobik"); strcpy(as.localizedActionSetName, "Clobik"); if (!ok(xrCreateActionSet(inst, &as, &set), "azioni")) return false;
  XrActionCreateInfo ac{XR_TYPE_ACTION_CREATE_INFO}; ac.countSubactionPaths = 2; ac.subactionPaths = side;
  ac.actionType = XR_ACTION_TYPE_POSE_INPUT; strcpy(ac.actionName, "aim"); strcpy(ac.localizedActionName, "Punta"); if (!ok(xrCreateAction(set, &ac, &aimA), "azioni")) return false;
  ac.actionType = XR_ACTION_TYPE_FLOAT_INPUT; strcpy(ac.actionName, "trigger"); strcpy(ac.localizedActionName, "Premi"); if (!ok(xrCreateAction(set, &ac, &trigA), "azioni")) return false;
  XrActionSuggestedBinding b[4] = {{aimA, path("/user/hand/left/input/aim/pose")}, {aimA, path("/user/hand/right/input/aim/pose")}, {trigA, path("/user/hand/left/input/trigger/value")}, {trigA, path("/user/hand/right/input/trigger/value")}};
  XrInteractionProfileSuggestedBinding sb{XR_TYPE_INTERACTION_PROFILE_SUGGESTED_BINDING}; sb.interactionProfile = path("/interaction_profiles/oculus/touch_controller"); sb.countSuggestedBindings = 4; sb.suggestedBindings = b; ok(xrSuggestInteractionProfileBindings(inst, &sb), "controller");
  for (int i = 0; i < 2; i++) { XrActionSpaceCreateInfo sp{XR_TYPE_ACTION_SPACE_CREATE_INFO}; sp.action = aimA; sp.subactionPath = side[i]; sp.poseInActionSpace.orientation.w = 1; if (!ok(xrCreateActionSpace(ses, &sp, &aimS[i]), "azioni")) return false; }
  XrSessionActionSetsAttachInfo at{XR_TYPE_SESSION_ACTION_SETS_ATTACH_INFO}; at.countActionSets = 1; at.actionSets = &set; return ok(xrAttachSessionActionSets(ses, &at), "azioni");
}
void started() {
  if (hasRate) { PFN_xrEnumerateDisplayRefreshRatesFB en; PFN_xrRequestDisplayRefreshRateFB rq; if (fn("xrEnumerateDisplayRefreshRatesFB", en) && fn("xrRequestDisplayRefreshRateFB", rq)) { uint32_t n = 0; en(ses, 0, &n, nullptr); std::vector<float> r(n); en(ses, n, &n, r.data()); float best = 0; for (float x : r) if (x <= 90.5f && x > best) best = x; if (best > 0) rq(ses, best); } }
  if (hasPerf) { PFN_xrPerfSettingsSetPerformanceLevelEXT pl; if (fn("xrPerfSettingsSetPerformanceLevelEXT", pl)) pl(ses, XR_PERF_SETTINGS_DOMAIN_CPU_EXT, XR_PERF_SETTINGS_LEVEL_SUSTAINED_HIGH_EXT); }
}
void put(const XrPosef& p, double* d) { d[0] = p.position.x; d[1] = p.position.y; d[2] = p.position.z; d[3] = p.orientation.x; d[4] = p.orientation.y; d[5] = p.orientation.z; d[6] = p.orientation.w; }
void forward(const XrPosef& p, double* d) { auto q = p.orientation; d[0] = -2 * (q.x * q.z + q.w * q.y); d[1] = -2 * (q.y * q.z - q.w * q.x); d[2] = -(1 - 2 * (q.x * q.x + q.y * q.y)); }
const XrSpaceLocationFlags VALID = XR_SPACE_LOCATION_POSITION_VALID_BIT | XR_SPACE_LOCATION_ORIENTATION_VALID_BIT;
}  // namespace

extern "C" {
JNIEXPORT jstring JNICALL Java_it_mizio_clobik_Xr_init(JNIEnv* env, jclass, jobject act) {
  JavaVM* vm; env->GetJavaVM(&vm); jobject keep = env->NewGlobalRef(act);
  return egl() && instance(vm, keep) && session() ? nullptr : env->NewStringUTF(error.c_str());
}
// 0 in attesa, 1 attiva, 2 da chiudere
JNIEXPORT jint JNICALL Java_it_mizio_clobik_Xr_poll(JNIEnv*, jclass) {
  XrEventDataBuffer e{XR_TYPE_EVENT_DATA_BUFFER};
  while (xrPollEvent(inst, &e) == XR_SUCCESS) {
    if (e.type == XR_TYPE_EVENT_DATA_SESSION_STATE_CHANGED) {
      auto s = ((XrEventDataSessionStateChanged*)&e)->state; LOG("sessione: stato %d", s);
      if (s == XR_SESSION_STATE_READY) { XrSessionBeginInfo b{XR_TYPE_SESSION_BEGIN_INFO}; b.primaryViewConfigurationType = XR_VIEW_CONFIGURATION_TYPE_PRIMARY_STEREO; if (ok(xrBeginSession(ses, &b), "xrBeginSession")) { running = true; started(); } }
      else if (s == XR_SESSION_STATE_STOPPING) { running = false; xrEndSession(ses); }
      else if (s == XR_SESSION_STATE_EXITING || s == XR_SESSION_STATE_LOSS_PENDING) { running = false; ending = true; }
    } else if (e.type == XR_TYPE_EVENT_DATA_INSTANCE_LOSS_PENDING) { running = false; ending = true; }
    e = {XR_TYPE_EVENT_DATA_BUFFER};
  }
  return ending ? 2 : running ? 1 : 0;
}
// Apre un fotogramma. d: 0-6 testa, 7-17 occhio sinistro (posa, fov), 18-28 destro, 29.. due mani da 12:
// [attiva, punta valida, punta xyz, raggio valido, origine xyz, direzione xyz] a 53,54 pizzico o grilletto, a 55,56 distanza fra pollice e indice (0: nessuna mano). Restituisce true se c'è da disegnare.
JNIEXPORT jboolean JNICALL Java_it_mizio_clobik_Xr_begin(JNIEnv* env, jclass, jdoubleArray out) {
  double d[64] = {0}; XrFrameWaitInfo wi{XR_TYPE_FRAME_WAIT_INFO}; fs = {XR_TYPE_FRAME_STATE}; if (!ok(xrWaitFrame(ses, &wi, &fs), "xrWaitFrame")) return false;
  XrFrameBeginInfo bi{XR_TYPE_FRAME_BEGIN_INFO}; if (!ok(xrBeginFrame(ses, &bi), "xrBeginFrame")) return false; frameOpen = true;
  XrTime t = fs.predictedDisplayTime; XrViewLocateInfo li{XR_TYPE_VIEW_LOCATE_INFO}; li.viewConfigurationType = XR_VIEW_CONFIGURATION_TYPE_PRIMARY_STEREO; li.displayTime = t; li.space = local;
  views[0] = views[1] = {XR_TYPE_VIEW}; XrViewState vs{XR_TYPE_VIEW_STATE}; uint32_t n = 0; XrSpaceLocation hl{XR_TYPE_SPACE_LOCATION};
  bool good = XR_SUCCEEDED(xrLocateViews(ses, &li, &vs, 2, &n, views)) && (vs.viewStateFlags & XR_VIEW_STATE_ORIENTATION_VALID_BIT) && (vs.viewStateFlags & XR_VIEW_STATE_POSITION_VALID_BIT) && XR_SUCCEEDED(xrLocateSpace(view, local, t, &hl)) && (hl.locationFlags & VALID) == VALID;
  if (!good || !fs.shouldRender) return false;
  put(hl.pose, d); for (int i = 0; i < 2; i++) { double* e = d + 7 + i * 11; put(views[i].pose, e); e[7] = views[i].fov.angleLeft; e[8] = views[i].fov.angleRight; e[9] = views[i].fov.angleUp; e[10] = views[i].fov.angleDown; }
  XrActiveActionSet aa{set, XR_NULL_PATH}; XrActionsSyncInfo sy{XR_TYPE_ACTIONS_SYNC_INFO}; sy.countActiveActionSets = 1; sy.activeActionSets = &aa; xrSyncActions(ses, &sy);
  for (int i = 0; i < 2; i++) {
    double* h = d + 29 + i * 12; XrActionStateGetInfo gi{XR_TYPE_ACTION_STATE_GET_INFO}; gi.subactionPath = side[i]; gi.action = aimA; XrActionStatePose ps{XR_TYPE_ACTION_STATE_POSE}; xrGetActionStatePose(ses, &gi, &ps);
    if (hand[i] && locateJoints) {
      XrHandJointLocationEXT jl[XR_HAND_JOINT_COUNT_EXT]; XrHandTrackingAimStateFB as{XR_TYPE_HAND_TRACKING_AIM_STATE_FB}; XrHandJointLocationsEXT ls{XR_TYPE_HAND_JOINT_LOCATIONS_EXT, hasAim ? &as : nullptr}; ls.jointCount = XR_HAND_JOINT_COUNT_EXT; ls.jointLocations = jl;
      XrHandJointsLocateInfoEXT jli{XR_TYPE_HAND_JOINTS_LOCATE_INFO_EXT}; jli.baseSpace = local; jli.time = t;
      if (XR_SUCCEEDED(locateJoints(hand[i], &jli, &ls)) && ls.isActive) {
        auto& tip = jl[XR_HAND_JOINT_INDEX_TIP_EXT]; auto& thumb = jl[XR_HAND_JOINT_THUMB_TIP_EXT]; h[0] = 1; d[55 + i] = 1;
        if (tip.locationFlags & thumb.locationFlags & XR_SPACE_LOCATION_POSITION_VALID_BIT) { auto a = tip.pose.position, b = thumb.pose.position; d[55 + i] = sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y) + (a.z - b.z) * (a.z - b.z)); } if (tip.locationFlags & XR_SPACE_LOCATION_POSITION_VALID_BIT) { h[1] = 1; h[2] = tip.pose.position.x; h[3] = tip.pose.position.y; h[4] = tip.pose.position.z; }
        if (hasAim && (as.status & XR_HAND_TRACKING_AIM_VALID_BIT_FB) && !(as.status & XR_HAND_TRACKING_AIM_SYSTEM_GESTURE_BIT_FB)) { h[5] = 1; h[6] = as.aimPose.position.x; h[7] = as.aimPose.position.y; h[8] = as.aimPose.position.z; forward(as.aimPose, h + 9); d[53 + i] = (as.status & XR_HAND_TRACKING_AIM_INDEX_PINCHING_BIT_FB) ? 1 : 0; }
      }
    }
    if (ps.isActive) { XrSpaceLocation al{XR_TYPE_SPACE_LOCATION}; if (XR_SUCCEEDED(xrLocateSpace(aimS[i], local, t, &al)) && (al.locationFlags & VALID) == VALID) {
      h[0] = 1; h[5] = 1; h[6] = al.pose.position.x; h[7] = al.pose.position.y; h[8] = al.pose.position.z; forward(al.pose, h + 9); gi.action = trigA; XrActionStateFloat tv{XR_TYPE_ACTION_STATE_FLOAT}; xrGetActionStateFloat(ses, &gi, &tv); d[53 + i] = tv.isActive && tv.currentState > 0.6f ? 1 : 0; } }
  }
  env->SetDoubleArrayRegion(out, 0, 64, d); return true;
}
// posa della testa in un istante passato (nanosecondi dell'orologio monotono)
JNIEXPORT jboolean JNICALL Java_it_mizio_clobik_Xr_headAt(JNIEnv* env, jclass, jlong ns, jdoubleArray out) {
  if (!toXr) return false; timespec ts{(time_t)(ns / 1000000000LL), (long)(ns % 1000000000LL)}; XrTime t; if (XR_FAILED(toXr(inst, &ts, &t))) return false;
  XrSpaceLocation l{XR_TYPE_SPACE_LOCATION}; if (XR_FAILED(xrLocateSpace(view, local, t, &l)) || (l.locationFlags & VALID) != VALID) return false; double d[7]; put(l.pose, d); env->SetDoubleArrayRegion(out, 0, 7, d); return true;
}
JNIEXPORT jboolean JNICALL Java_it_mizio_clobik_Xr_eye(JNIEnv*, jclass, jint i) {
  Eye& e = eyes[i]; uint32_t k = 0; XrSwapchainImageAcquireInfo ai{XR_TYPE_SWAPCHAIN_IMAGE_ACQUIRE_INFO}; if (!ok(xrAcquireSwapchainImage(e.sc, &ai, &k), "acquire")) return false; e.held = true;
  XrSwapchainImageWaitInfo wi{XR_TYPE_SWAPCHAIN_IMAGE_WAIT_INFO}; wi.timeout = XR_INFINITE_DURATION; if (!ok(xrWaitSwapchainImage(e.sc, &wi), "wait")) return false;
  glBindFramebuffer(GL_FRAMEBUFFER, e.fbo[k]); glViewport(0, 0, e.w, e.h); return true;
}
JNIEXPORT void JNICALL Java_it_mizio_clobik_Xr_release(JNIEnv*, jclass, jint i) {
  Eye& e = eyes[i]; if (!e.held) return; e.held = false; const GLenum dd = GL_DEPTH_ATTACHMENT; glInvalidateFramebuffer(GL_FRAMEBUFFER, 1, &dd); glBindFramebuffer(GL_FRAMEBUFFER, 0); XrSwapchainImageReleaseInfo ri{XR_TYPE_SWAPCHAIN_IMAGE_RELEASE_INFO}; xrReleaseSwapchainImage(e.sc, &ri);
}
JNIEXPORT void JNICALL Java_it_mizio_clobik_Xr_end(JNIEnv*, jclass, jboolean drawn) {
  if (!frameOpen) return; frameOpen = false;
  XrCompositionLayerPassthroughFB pl{XR_TYPE_COMPOSITION_LAYER_PASSTHROUGH_FB}; pl.flags = XR_COMPOSITION_LAYER_BLEND_TEXTURE_SOURCE_ALPHA_BIT; pl.layerHandle = passLayer;
  for (int i = 0; i < 2; i++) { pv[i] = {XR_TYPE_COMPOSITION_LAYER_PROJECTION_VIEW}; pv[i].pose = views[i].pose; pv[i].fov = views[i].fov; pv[i].subImage.swapchain = eyes[i].sc; pv[i].subImage.imageRect = {{0, 0}, {eyes[i].w, eyes[i].h}}; }
  XrCompositionLayerProjection pr{XR_TYPE_COMPOSITION_LAYER_PROJECTION}; pr.layerFlags = XR_COMPOSITION_LAYER_BLEND_TEXTURE_SOURCE_ALPHA_BIT; pr.space = local; pr.viewCount = 2; pr.views = pv;
  const XrCompositionLayerBaseHeader* ls[2] = {(XrCompositionLayerBaseHeader*)&pl, (XrCompositionLayerBaseHeader*)&pr};
  XrFrameEndInfo ei{XR_TYPE_FRAME_END_INFO}; ei.displayTime = fs.predictedDisplayTime; ei.environmentBlendMode = XR_ENVIRONMENT_BLEND_MODE_OPAQUE; ei.layerCount = !fs.shouldRender ? 0 : drawn ? 2 : 1; ei.layers = ls; ok(xrEndFrame(ses, &ei), "xrEndFrame");
}
JNIEXPORT void JNICALL Java_it_mizio_clobik_Xr_exit(JNIEnv*, jclass) { if (running) xrRequestExitSession(ses); }
JNIEXPORT void JNICALL Java_it_mizio_clobik_Xr_destroy(JNIEnv*, jclass) {
  if (inst) xrDestroyInstance(inst); inst = XR_NULL_HANDLE; eglMakeCurrent(dpy, EGL_NO_SURFACE, EGL_NO_SURFACE, EGL_NO_CONTEXT); eglDestroyContext(dpy, ctx); eglDestroySurface(dpy, srf);
}
}
