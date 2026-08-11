import { useState } from "react";
import { Alert, Platform, Pressable, Text, View } from "react-native";
import { Flag } from "lucide-react-native";
import { useTheme } from "@/context/ThemeContext";
import { reportAiContent, type AiSurface } from "@/lib/ai-reports";
import { sans } from "@/lib/design";
import { tapHaptic } from "@/lib/haptics";

// ponytail: Alert.alert is a no-op in react-native-web, so the confirm routes
// through window.confirm on web (same pattern as app/settings/index.tsx).
function confirmReport(onConfirm: () => void) {
  const title = "Report this response?";
  const message =
    "Tell us this AI response was offensive, unsafe or wrong and we'll review it. Nothing is shared publicly.";

  if (Platform.OS === "web") {
    if (window.confirm(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: "Cancel", style: "cancel" },
    { text: "Report", style: "destructive", onPress: onConfirm },
  ]);
}

function notify(message: string) {
  if (Platform.OS === "web") {
    window.alert(message);
    return;
  }
  Alert.alert("Thanks", message);
}

/**
 * Report control for AI-generated output. Required on every surface that shows
 * model output — Google Play's Generative AI policy makes an in-app reporting
 * path a listing condition, and the content-rating questionnaire asks where it
 * is. Keep it mounted next to the generated text, not buried in settings.
 */
export function ReportAiButton({
  surface,
  content,
  align = "left",
}: {
  surface: AiSurface;
  /** Verbatim text the user is looking at — snapshotted into the report. */
  content: string;
  align?: "left" | "right";
}) {
  const { colors } = useTheme();
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");

  if (!content.trim()) return null;

  const onPress = () => {
    if (state !== "idle") return;
    tapHaptic();
    confirmReport(async () => {
      setState("sending");
      try {
        await reportAiContent(surface, content);
        setState("done");
        notify("Reported. We'll take a look at this response.");
      } catch {
        setState("idle");
        notify("Couldn't send that report. Please try again.");
      }
    });
  };

  return (
    <View style={{ alignSelf: align === "right" ? "flex-end" : "flex-start", marginTop: 6 }}>
      <Pressable
        onPress={onPress}
        disabled={state !== "idle"}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Report this AI response"
        style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 2 }}
      >
        <Flag size={11} color={colors.textSecondary} strokeWidth={2} />
        <Text style={{ fontFamily: sans, fontSize: 10.5, fontWeight: "600", color: colors.textSecondary }}>
          {state === "done" ? "Reported" : state === "sending" ? "Reporting…" : "Report"}
        </Text>
      </Pressable>
    </View>
  );
}
