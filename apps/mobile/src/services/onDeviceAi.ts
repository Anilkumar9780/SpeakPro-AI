import { Platform } from "react-native";
import * as Speech from "expo-speech";

export interface DeviceCapabilityReport {
  platform: string;
  supportsOnDeviceSpeech: boolean;
  supportsLocalLlamaCpp: boolean;
  recommendedMode: "local_computer" | "on_device";
  note: string;
}

export function detectDeviceCapabilities(): DeviceCapabilityReport {
  // Mode 2 (On-Device): expo-speech works offline on Android/iOS; llama.cpp/whisper.cpp require native C++ bridge in custom dev client
  return {
    platform: Platform.OS,
    supportsOnDeviceSpeech: true,
    supportsLocalLlamaCpp: false,
    recommendedMode: "local_computer",
    note:
      "On-device offline TTS, flashcards, vocabulary, and grammar drills are ready. " +
      "For full LLM + Whisper speech coaching, connect to your Windows laptop (Mode 1) or self-hosted server (Mode 3).",
  };
}

export function speakOffline(text: string, rate = 1.0): void {
  Speech.stop();
  Speech.speak(text, { language: "en-US", rate });
}
