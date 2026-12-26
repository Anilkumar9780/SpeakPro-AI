import React, { useEffect, useRef, useState } from "react";
import { ScrollView, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Audio } from "expo-av";
import * as Haptics from "expo-haptics";
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { Mic, MicOff, Phone, PhoneOff, Send, Volume2 } from "lucide-react-native";
import { colors } from "@flexspeak/design-tokens";
import { formatCallDuration, toWebSocketUrl } from "@flexspeak/utilities";
import { ScreenContainer } from "@/components/ScreenContainer";
import { speakOffline } from "@/services/onDeviceAi";
import { useMobileStore } from "@/store/useMobileStore";

export default function MobileVoiceCallScreen() {
  const { serverUrl, accessToken, operatingMode, theme } = useMobileStore();
  const palette = colors[theme];

  const [callActive, setCallActive] = useState(false);
  const [muted, setMuted] = useState(false);
  const [speakerMode, setSpeakerMode] = useState(true);
  const [status, setStatus] = useState<"idle" | "listening" | "thinking" | "speaking">("idle");
  const [durationSec, setDurationSec] = useState(0);
  const [transcript, setTranscript] = useState<Array<{ role: "user" | "assistant"; text: string }>>([]);
  const [correction, setCorrection] = useState<{ corrected: string; explanation_hi?: string } | null>(null);
  const [textInput, setTextInput] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const recordingRef = useRef<Audio.Recording | null>(null);
  const soundRef = useRef<Audio.Sound | null>(null);
  const orbScale = useSharedValue(1);

  useEffect(() => {
    orbScale.value =
      status === "speaking"
        ? withRepeat(withTiming(1.16, { duration: 600 }), -1, true)
        : status === "listening"
        ? withRepeat(withTiming(1.06, { duration: 1000 }), -1, true)
        : withTiming(1);
  }, [status, orbScale]);

  const orbStyle = useAnimatedStyle(() => ({
    transform: [{ scale: orbScale.value }],
  }));

  useEffect(() => {
    if (!callActive) return;
    const t = setInterval(() => setDurationSec((d) => d + 1), 1000);
    return () => clearInterval(t);
  }, [callActive]);

  const stopPlayback = async () => {
    if (soundRef.current) {
      await soundRef.current.stopAsync().catch(() => {});
      await soundRef.current.unloadAsync().catch(() => {});
      soundRef.current = null;
    }
  };

  const endCall = async () => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    await stopPlayback();
    if (recordingRef.current) {
      await recordingRef.current.stopAndUnloadAsync().catch(() => {});
      recordingRef.current = null;
    }
    wsRef.current?.close();
    wsRef.current = null;
    setCallActive(false);
    setStatus("idle");
  };

  const startCall = async () => {
    setErrorMsg(null);
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

    const perm = await Audio.requestPermissionsAsync();
    if (!perm.granted) {
      setErrorMsg("Microphone permission is required for AI Voice Calls.");
      return;
    }

    await Audio.setAudioModeAsync({
      allowsRecordingIOS: true,
      playsInSilentModeIOS: true,
      staysActiveInBackground: true,
      playThroughEarpieceAndroid: !speakerMode,
    });

    if (operatingMode === "on_device") {
      setCallActive(true);
      setStatus("listening");
      speakOffline("On-device mode active. Type or speak to practice offline.");
      return;
    }

    const wsUrl = toWebSocketUrl(serverUrl, `/api/v1/ws/voice${accessToken ? `?token=${accessToken}` : ""}`);
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: "config", mode: "free", topic: "Mobile Voice Practice" }));
      setCallActive(true);
      setDurationSec(0);
      setStatus("listening");
    };

    ws.onmessage = async (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.type === "status") setStatus(msg.status);
      else if (msg.type === "user_transcript") {
        setTranscript((prev) => [...prev, { role: "user", text: msg.text }]);
      } else if (msg.type === "grammar_feedback" && msg.grammar?.has_errors) {
        setCorrection(msg.grammar);
      } else if (msg.type === "barge_in_ack") {
        await stopPlayback();
      } else if (msg.type === "ai_complete") {
        setTranscript((prev) => [...prev, { role: "assistant", text: msg.text }]);
        if (msg.audio_base64) {
          const { sound } = await Audio.Sound.createAsync(
            { uri: `data:audio/wav;base64,${msg.audio_base64}` },
            { shouldPlay: true }
          );
          soundRef.current = sound;
          sound.setOnPlaybackStatusUpdate((st) => {
            if (st.isLoaded && st.didJustFinish) {
              ws.send(JSON.stringify({ type: "ai_playback_ended" }));
            }
          });
        } else {
          speakOffline(msg.text);
          ws.send(JSON.stringify({ type: "ai_playback_ended" }));
        }
      } else if (msg.type === "error") {
        setErrorMsg(msg.message);
      }
    };

    ws.onerror = () => setErrorMsg("Unable to connect to laptop AI server. Check Server Connection.");
  };

  const sendTextTurn = () => {
    if (!textInput.trim()) return;
    const text = textInput.trim();
    setTextInput("");
    setTranscript((prev) => [...prev, { role: "user", text }]);
    wsRef.current?.send(JSON.stringify({ type: "text_turn", text }));
  };

  return (
    <ScreenContainer title="AI Voice Call" subtitle={`Mode: ${operatingMode} • ${formatCallDuration(durationSec)}`}>
      {errorMsg && (
        <View style={{ padding: 10, borderRadius: 10, backgroundColor: "rgba(244,63,94,0.15)" }}>
          <Text style={{ color: palette.danger, fontSize: 12 }}>{errorMsg}</Text>
        </View>
      )}

      {/* Animated Orb */}
      <View style={{ alignItems: "center", paddingVertical: 24 }}>
        <Animated.View
          style={[
            {
              width: 140,
              height: 140,
              borderRadius: 70,
              backgroundColor: status === "speaking" ? palette.success : palette.primary,
              alignItems: "center",
              justifyContent: "center",
            },
            orbStyle,
          ]}
        >
          <Volume2 size={44} color="#FFFFFF" />
        </Animated.View>
        <Text style={{ marginTop: 14, color: palette.mutedText, fontSize: 13, textTransform: "capitalize" }}>
          {status}
        </Text>
      </View>

      {/* Call Controls */}
      <View style={{ flexDirection: "row", justifyContent: "center", gap: 14 }}>
        {!callActive ? (
          <TouchableOpacity
            onPress={startCall}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              backgroundColor: palette.success,
              paddingHorizontal: 24,
              paddingVertical: 14,
              borderRadius: 30,
            }}
          >
            <Phone size={18} color="#FFFFFF" />
            <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>Start AI Call</Text>
          </TouchableOpacity>
        ) : (
          <>
            <TouchableOpacity
              onPress={() => {
                setMuted(!muted);
                wsRef.current?.send(JSON.stringify({ type: !muted ? "mute" : "unmute" }));
              }}
              style={{ padding: 14, borderRadius: 28, backgroundColor: palette.card, borderWidth: 1, borderColor: palette.border }}
            >
              {muted ? <MicOff size={20} color={palette.danger} /> : <Mic size={20} color={palette.text} />}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setSpeakerMode(!speakerMode)}
              style={{ paddingHorizontal: 14, justifyContent: "center", borderRadius: 24, backgroundColor: palette.card, borderWidth: 1, borderColor: palette.border }}
            >
              <Text style={{ color: palette.text, fontSize: 12 }}>{speakerMode ? "Speaker" : "Earpiece"}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={endCall}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                backgroundColor: palette.danger,
                paddingHorizontal: 20,
                paddingVertical: 14,
                borderRadius: 28,
              }}
            >
              <PhoneOff size={18} color="#FFFFFF" />
              <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>End</Text>
            </TouchableOpacity>
          </>
        )}
      </View>

      {correction && (
        <View style={{ backgroundColor: palette.card, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: palette.border }}>
          <Text style={{ color: palette.success, fontSize: 13, fontWeight: "600" }}>Better: {correction.corrected}</Text>
          {correction.explanation_hi && (
            <Text style={{ color: palette.mutedText, fontSize: 12, marginTop: 4 }}>{correction.explanation_hi}</Text>
          )}
        </View>
      )}

      <ScrollView style={{ maxHeight: 180, backgroundColor: palette.card, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: palette.border }}>
        {transcript.map((item, i) => (
          <Text
            key={i}
            style={{
              color: item.role === "user" ? palette.accentBlue : palette.text,
              fontSize: 13,
              marginBottom: 8,
            }}
          >
            {item.role === "user" ? "You: " : "Coach: "}
            {item.text}
          </Text>
        ))}
      </ScrollView>

      <View style={{ flexDirection: "row", gap: 8 }}>
        <TextInput
          value={textInput}
          onChangeText={setTextInput}
          placeholder="Type a message..."
          placeholderTextColor={palette.mutedText}
          style={{
            flex: 1,
            backgroundColor: palette.card,
            color: palette.text,
            paddingHorizontal: 14,
            paddingVertical: 10,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: palette.border,
          }}
        />
        <TouchableOpacity
          onPress={sendTextTurn}
          style={{ backgroundColor: palette.primary, paddingHorizontal: 16, justifyContent: "center", borderRadius: 12 }}
        >
          <Send size={18} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
    </ScreenContainer>
  );
}
