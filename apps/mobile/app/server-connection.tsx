import React, { useState } from "react";
import { Platform, Text, TextInput, TouchableOpacity, View } from "react-native";
import { colors } from "@flexspeak/design-tokens";
import { parseQrPairingPayload } from "@flexspeak/utilities";
import { validatePairingCode, validateServerUrl } from "@flexspeak/validation";
import { ScreenContainer } from "@/components/ScreenContainer";
import { useMobileStore } from "@/store/useMobileStore";

export default function ServerConnectionScreen() {
  const { serverUrl, connected, setServerConnection, theme } = useMobileStore();
  const palette = colors[theme];

  const [urlInput, setUrlInput] = useState(serverUrl);
  const [pairingCode, setPairingCode] = useState("");
  const [qrInput, setQrInput] = useState("");
  const [deviceName, setDeviceName] = useState(`Anil's ${Platform.OS === "ios" ? "iPhone" : "Android"}`);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handlePair = async () => {
    let targetUrl = urlInput;
    let code = pairingCode;
    if (qrInput.trim()) {
      const parsed = parseQrPairingPayload(qrInput.trim());
      if (parsed) {
        targetUrl = parsed.serverUrl;
        code = parsed.pairingCode;
      }
    }

    const urlCheck = validateServerUrl(targetUrl);
    if (!urlCheck.valid) {
      setStatusMsg(urlCheck.error || "Invalid URL");
      return;
    }
    if (!validatePairingCode(code)) {
      setStatusMsg("Enter a valid 6-character pairing code from your laptop.");
      return;
    }

    try {
      await setServerConnection(urlCheck.normalized, null);
      const res = await useMobileStore.getState().apiClient.pairDevice(
        code.trim().toUpperCase(),
        deviceName,
        Platform.OS === "ios" ? "ios" : "android"
      );
      await setServerConnection(urlCheck.normalized, res.tokens.access_token);
      setStatusMsg("Paired securely! Trusted device token saved in SecureStore.");
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Pairing failed");
    }
  };

  return (
    <ScreenContainer title="AI Server Connection" subtitle="Connect to your Windows laptop over local Wi-Fi" showBack>
      <View style={{ backgroundColor: palette.card, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: palette.border, gap: 10 }}>
        <Text style={{ color: connected ? palette.success : palette.warning, fontWeight: "700" }}>
          Status: {connected ? "Connected" : "Not Connected"}
        </Text>
        <TextInput
          value={urlInput}
          onChangeText={setUrlInput}
          placeholder="http://192.168.1.x:8000"
          placeholderTextColor={palette.mutedText}
          style={{ backgroundColor: palette.background, color: palette.text, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: palette.border }}
        />
        <TextInput
          value={pairingCode}
          onChangeText={setPairingCode}
          placeholder="6-char Pairing Code (e.g. A1B2C3)"
          placeholderTextColor={palette.mutedText}
          autoCapitalize="characters"
          style={{ backgroundColor: palette.background, color: palette.text, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: palette.border }}
        />
        <TextInput
          value={deviceName}
          onChangeText={setDeviceName}
          placeholder="Device Name"
          placeholderTextColor={palette.mutedText}
          style={{ backgroundColor: palette.background, color: palette.text, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: palette.border }}
        />
        <TextInput
          value={qrInput}
          onChangeText={setQrInput}
          placeholder="Or paste QR Payload JSON from Laptop Settings"
          placeholderTextColor={palette.mutedText}
          style={{ backgroundColor: palette.background, color: palette.text, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: palette.border }}
        />
        <TouchableOpacity
          onPress={handlePair}
          style={{ backgroundColor: palette.primary, padding: 14, borderRadius: 10, alignItems: "center" }}
        >
          <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>Pair & Connect</Text>
        </TouchableOpacity>
        {statusMsg && <Text style={{ color: palette.text, fontSize: 12 }}>{statusMsg}</Text>}
      </View>
    </ScreenContainer>
  );
}
