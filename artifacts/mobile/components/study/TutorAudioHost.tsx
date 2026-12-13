import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Platform } from "react-native";
import { WebView } from "react-native-webview";
import { createPcmEngine, PCM_ENGINE_SOURCE, type PcmMessage, type PcmNotice } from "@/services/tutorPcmEngine";

export type TutorAudioHandle = { send: (message: PcmMessage) => void };
const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width"></head><body><script>
const engine=(${PCM_ENGINE_SOURCE})(m=>window.ReactNativeWebView.postMessage(JSON.stringify(m)));
window.tutorCommand=m=>{void engine.command(m);};
</script></body></html>`;
const source = { html, baseUrl: "about:blank" };

/** Offline audio-only bridge; all authenticated HTTP stays in the app client. */
export default forwardRef<TutorAudioHandle, { onNotice: (notice: PcmNotice) => void }>(function TutorAudioHost({ onNotice }, ref) {
  const webview = useRef<WebView<{}>>(null);
  const callback = useRef(onNotice); callback.current = onNotice;
  const engine = useRef<ReturnType<typeof createPcmEngine> | null>(null);
  const loaded = useRef(false), pending = useRef<PcmMessage[]>([]);
  const currentId = useRef(0);
  const lost = useRef(false);
  const [hostKey, setHostKey] = useState(0);
  const send = (message: PcmMessage) => {
    currentId.current = message.id;
    if (Platform.OS === "web") {
      if (!engine.current && message.action !== "init") return;
      try {
        engine.current ??= createPcmEngine(notice => callback.current(notice));
        void engine.current.command(message);
      } catch {
        callback.current({ id: message.id, type: "error", message: "Tutor playback is unavailable in this browser." });
      }
      return;
    }
    if (lost.current) {
      if (message.action !== "init") return;
      lost.current = false; loaded.current = false; pending.current = [message];
      setHostKey(value => value + 1);
      return;
    }
    if (!loaded.current) { pending.current.push(message); return; }
    webview.current?.injectJavaScript(`window.tutorCommand(${JSON.stringify(message)});true;`);
  };
  useImperativeHandle(ref, () => ({ send }));
  useEffect(() => () => { pending.current = []; void engine.current?.command({ id: currentId.current, action: "drop" }); }, []);
  if (Platform.OS === "web") return null;
  const unavailable = () => {
    lost.current = true; loaded.current = false; pending.current = [];
    callback.current({ id: currentId.current, type: "error", lost: true,
      message: "The Tutor audio session was lost. Generating again may use another Tutor credit." });
  };
  return <WebView<{}> key={hostKey} ref={webview} source={source} javaScriptEnabled allowsInlineMediaPlayback
    mediaPlaybackRequiresUserAction={false} allowFileAccess={false} originWhitelist={["*"]}
    onShouldStartLoadWithRequest={request => request.url === "about:blank"}
    onLoadEnd={() => { loaded.current = true; pending.current.splice(0).forEach(send); }}
    onMessage={event => {
      try { callback.current(JSON.parse(event.nativeEvent.data)); } catch { /* No untrusted navigation/content is loaded. */ }
    }}
    onError={unavailable} onContentProcessDidTerminate={unavailable} onRenderProcessGone={unavailable}
    pointerEvents="none" accessible={false} accessibilityElementsHidden
    style={{ position: "absolute", width: 1, height: 1, opacity: 0 }} />;
});
