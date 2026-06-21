import { View, Text } from "react-native";
import { Copy, MapPin } from "lucide-react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useTheme } from "@/context/ThemeContext";
import { mono, TRACK, DEPTH } from "@/lib/design";
import { OffsetShadowCard } from "./OffsetShadowCard";
import { PressableScale } from "./PressableScale";
import { ScanlineOverlay } from "./ScanlineOverlay";
import type { ItineraryItem, MealOption } from "@/lib/plan-types";

interface RouteTimelineProps {
  stops: ItineraryItem[];
  people?: number;
  onCopySplit?: (location: string, combo: MealOption) => void;
}

/**
 * Route-map presentation of an itinerary: a connected vertical line with a
 * numbered node per stop and a stop card showing the venue, a per-stop budget
 * meter, role/activity badge, and meal combos with over-budget items stamped.
 */
export function RouteTimeline({ stops, people = 2, onCopySplit }: RouteTimelineProps) {
  const { colors } = useTheme();

  return (
    <View>
      {stops.map((stop, index) => {
        const isLast = index === stops.length - 1;
        const isActivity = !!stop.is_activity;
        const stopBudget = stop.stop_budget ?? stop.estimated_cost_usd ?? 1;
        const spend = stop.estimated_cost_usd ?? 0;
        const over = !!stop.over_budget || spend > stopBudget;
        const ratio = Math.max(0.06, Math.min(spend / Math.max(stopBudget, 1), 1));
        // "Name · Area" → split for emphasis
        const [venueName, ...rest] = stop.location.split(" · ");
        const area = rest.join(" · ");

        return (
          <Animated.View
            key={`${stop.location}-${index}`}
            entering={FadeInDown.delay(index * 80).springify()}
            style={{ flexDirection: "row" }}
          >
            {/* ── Rail: connector line + node ── */}
            <View style={{ width: 46, alignItems: "center" }}>
              <View
                style={{
                  width: 2,
                  height: 18,
                  backgroundColor: index === 0 ? "transparent" : colors.textPrimary,
                }}
              />
              <View
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 15,
                  borderWidth: 2,
                  borderColor: colors.textPrimary,
                  backgroundColor: isActivity ? colors.primary : colors.accent,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ fontFamily: mono, fontSize: 13, fontWeight: "900", color: colors.background }}>
                  {index + 1}
                </Text>
              </View>
              <View
                style={{
                  width: 2,
                  flex: 1,
                  minHeight: 24,
                  backgroundColor: isLast ? "transparent" : colors.textPrimary,
                }}
              />
            </View>

            {/* ── Stop card ── */}
            <View style={{ flex: 1, paddingBottom: 18, paddingTop: 4 }}>
              <OffsetShadowCard depth={DEPTH.sm} fill={colors.surface} radius={8} contentStyle={{ overflow: "hidden" }}>
                <ScanlineOverlay opacity={0.03} />
                {/* header */}
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    paddingHorizontal: 14,
                    paddingTop: 12,
                  }}
                >
                  <Text style={{ fontFamily: mono, fontSize: 11, fontWeight: "900", color: colors.textSecondary, letterSpacing: TRACK.label }}>
                    {stop.time}
                  </Text>
                  <View
                    style={{
                      borderWidth: 1,
                      borderColor: isActivity ? colors.primary : colors.accent,
                      backgroundColor: (isActivity ? colors.primary : colors.accent) + "22",
                      borderRadius: 4,
                      paddingHorizontal: 7,
                      paddingVertical: 3,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 8,
                        fontWeight: "900",
                        color: isActivity ? colors.primary : colors.accent,
                        letterSpacing: 1.5,
                      }}
                    >
                      {isActivity ? "ACTIVITY" : "FOOD STOP"}
                    </Text>
                  </View>
                </View>

                {/* venue */}
                <View style={{ paddingHorizontal: 14, marginTop: 8 }}>
                  <Text style={{ fontFamily: mono, fontSize: 16, fontWeight: "900", color: colors.textPrimary, textTransform: "uppercase", letterSpacing: TRACK.tight }} numberOfLines={2}>
                    {venueName}
                  </Text>
                  {area ? (
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4 }}>
                      <MapPin size={10} color={colors.textSecondary} />
                      <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary }} numberOfLines={1}>
                        {area}
                      </Text>
                    </View>
                  ) : null}
                  <Text style={{ fontFamily: mono, fontSize: 11, color: colors.textSecondary, lineHeight: 17, marginTop: 8 }}>
                    {stop.activity}
                  </Text>
                </View>

                {/* budget meter */}
                <View style={{ paddingHorizontal: 14, marginTop: 12 }}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 5 }}>
                    <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textSecondary, letterSpacing: 1 }}>
                      {isActivity ? "EST. COST" : over ? "OVER BUDGET" : "WITHIN BUDGET"}
                    </Text>
                    <Text style={{ fontFamily: mono, fontSize: 10, fontWeight: "900", color: over ? "#e0894a" : colors.accent }}>
                      ${spend} / ${Math.round(stopBudget)}
                    </Text>
                  </View>
                  <View style={{ height: 7, borderRadius: 4, borderWidth: 1, borderColor: colors.textPrimary, overflow: "hidden" }}>
                    <View style={{ width: `${ratio * 100}%`, height: "100%", backgroundColor: over ? "#e0894a" : "#5fa06f" }} />
                  </View>
                </View>

                {/* meal combos (food stops only) */}
                {!isActivity && stop.meal_options.length > 0 ? (
                  <View style={{ padding: 14, gap: 10 }}>
                    {stop.meal_options.map((combo, ci) => (
                      <View
                        key={`${combo.combo_name}-${ci}`}
                        style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 6, padding: 10 }}
                      >
                        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                          <Text style={{ fontFamily: mono, fontSize: 11, fontWeight: "700", color: colors.textPrimary, textTransform: "uppercase", flex: 1 }} numberOfLines={1}>
                            {combo.combo_name}
                          </Text>
                          <Text style={{ fontFamily: mono, fontSize: 13, fontWeight: "900", color: colors.accent }}>
                            ${combo.combo_total.toFixed(2)}
                          </Text>
                        </View>
                        {combo.items.map((item, ii) => (
                          <View key={`${item.dish}-${ii}`} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 2, gap: 8 }}>
                            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1 }}>
                              {item.is_extra ? (
                                <Text style={{ fontFamily: mono, fontSize: 7, color: "#e0894a", borderWidth: 1, borderColor: "#e0894a", borderRadius: 3, paddingHorizontal: 4, paddingVertical: 1 }}>
                                  OVER
                                </Text>
                              ) : (
                                <Text style={{ fontFamily: mono, fontSize: 11, color: colors.accent }}>›</Text>
                              )}
                              <Text style={{ fontFamily: mono, fontSize: 11, color: item.is_extra ? "#e0894a" : colors.textPrimary, flex: 1 }} numberOfLines={1}>
                                {item.dish}
                              </Text>
                            </View>
                            <Text style={{ fontFamily: mono, fontSize: 11, color: item.is_extra ? "#e0894a" : colors.textSecondary }}>
                              {item.is_extra ? "+" : ""}${item.price.toFixed(2)}
                            </Text>
                          </View>
                        ))}
                        {onCopySplit ? (
                          <PressableScale
                            onPress={() => onCopySplit(venueName, combo)}
                            style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 8, borderWidth: 1, borderColor: colors.textPrimary, borderRadius: 4, paddingVertical: 7 }}
                          >
                            <Copy size={10} color={colors.textPrimary} />
                            <Text style={{ fontFamily: mono, fontSize: 9, fontWeight: "900", color: colors.textPrimary, letterSpacing: 1 }}>
                              SPLIT {people > 1 ? `÷ ${people}` : ""} · ${(combo.combo_total / Math.max(people, 1)).toFixed(2)}/PP
                            </Text>
                          </PressableScale>
                        ) : null}
                      </View>
                    ))}
                  </View>
                ) : (
                  <View style={{ paddingHorizontal: 14, paddingBottom: 14 }} />
                )}
              </OffsetShadowCard>
            </View>
          </Animated.View>
        );
      })}
    </View>
  );
}
