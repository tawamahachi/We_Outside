import { View, Text } from "react-native";
import { Bookmark, BookmarkCheck, MapPin, Share2, Tag } from "lucide-react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useTheme } from "@/context/ThemeContext";
import { serif, sans, RADIUS } from "@/lib/design";
import { SoftCard } from "./SoftCard";
import { PressableScale } from "./PressableScale";
import type { ItineraryItem } from "@/lib/plan-types";

const OVER = "#D98A3D";
const WITHIN = "#7D9B84";

interface RouteTimelineProps {
  stops: ItineraryItem[];
  /** Save/share actions for the whole plan, surfaced on the first stop card. */
  onSave?: () => void;
  onShare?: () => void;
  saving?: boolean;
  saved?: boolean;
}

/**
 * Route-map presentation of an itinerary: a connected vertical line with a
 * numbered node per stop and a soft stop card showing the venue, a per-stop
 * budget meter, role/activity badge, and meal combos with over-budget items
 * stamped. Golden Hour styling — serif venues, soft cards, warm rails.
 */
export function RouteTimeline({ stops, onSave, onShare, saving, saved }: RouteTimelineProps) {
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
        const nodeColor = isActivity ? colors.primary : colors.accent;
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
                  backgroundColor: index === 0 ? "transparent" : colors.border,
                }}
              />
              <View
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 15,
                  backgroundColor: nodeColor,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ fontFamily: serif, fontSize: 14, fontWeight: "700", color: "#FFFFFF" }}>
                  {index + 1}
                </Text>
              </View>
              <View
                style={{
                  width: 2,
                  flex: 1,
                  minHeight: 24,
                  backgroundColor: isLast ? "transparent" : colors.border,
                }}
              />
            </View>

            {/* ── Stop card ── */}
            <View style={{ flex: 1, paddingBottom: 18, paddingTop: 4 }}>
              <SoftCard fill={colors.surface} radius={RADIUS.xl} contentStyle={{ overflow: "hidden" }}>
                {/* header */}
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "flex-end",
                    paddingHorizontal: 16,
                    paddingTop: 14,
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    {index === 0 && (onSave || onShare) ? (
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        {onSave ? (
                          <PressableScale
                            onPress={onSave}
                            disabled={saving}
                            hitSlop={6}
                            style={{
                              width: 26,
                              height: 26,
                              borderRadius: 13,
                              alignItems: "center",
                              justifyContent: "center",
                              backgroundColor: saved ? colors.accent : colors.background,
                              borderWidth: saved ? 0 : 1,
                              borderColor: colors.border,
                              opacity: saving ? 0.6 : 1,
                            }}
                          >
                            {saved ? (
                              <BookmarkCheck size={12} color="#FFFFFF" />
                            ) : (
                              <Bookmark size={12} color={colors.textPrimary} />
                            )}
                          </PressableScale>
                        ) : null}
                        {onShare ? (
                          <PressableScale
                            onPress={onShare}
                            disabled={saving}
                            hitSlop={6}
                            style={{
                              width: 26,
                              height: 26,
                              borderRadius: 13,
                              alignItems: "center",
                              justifyContent: "center",
                              backgroundColor: colors.background,
                              borderWidth: 1,
                              borderColor: colors.border,
                              opacity: saving ? 0.6 : 1,
                            }}
                          >
                            <Share2 size={12} color={colors.textPrimary} />
                          </PressableScale>
                        ) : null}
                      </View>
                    ) : null}
                    <View
                      style={{
                        backgroundColor: nodeColor + "20",
                        borderRadius: RADIUS.pill,
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                      }}
                    >
                      <Text style={{ fontFamily: sans, fontSize: 10, fontWeight: "700", color: isActivity ? "#56745d" : colors.accent }}>
                        {isActivity ? "Activity" : "Food stop"}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* venue */}
                <View style={{ paddingHorizontal: 16, marginTop: 8 }}>
                  <Text style={{ fontFamily: serif, fontSize: 19, fontWeight: "600", color: colors.textPrimary, letterSpacing: -0.3 }} numberOfLines={2}>
                    {venueName}
                  </Text>
                  {area ? (
                    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 5, marginTop: 4 }}>
                      <MapPin size={11} color={colors.accent} style={{ marginTop: 2 }} />
                      <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary, flex: 1 }}>
                        {area}
                      </Text>
                    </View>
                  ) : null}
                  <Text style={{ fontFamily: sans, fontSize: 13, color: colors.textSecondary, lineHeight: 19, marginTop: 8 }}>
                    {stop.activity}
                  </Text>
                  {stop.promo ? (
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "flex-start",
                        gap: 6,
                        marginTop: 10,
                        borderRadius: RADIUS.soft,
                        backgroundColor: colors.accent + "14",
                        paddingHorizontal: 10,
                        paddingVertical: 7,
                      }}
                    >
                      <Tag size={11} color={colors.accent} style={{ marginTop: 2 }} />
                      <Text style={{ fontFamily: sans, fontSize: 12, color: colors.accent, flex: 1, lineHeight: 17 }}>
                        {stop.promo}
                      </Text>
                    </View>
                  ) : null}
                </View>

                {/* cost: a fixed ticket price for activities, a budget meter for food */}
                <View style={{ paddingHorizontal: 16, marginTop: 14 }}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 6 }}>
                    <Text style={{ fontFamily: sans, fontSize: 11, color: colors.textSecondary }}>
                      {isActivity ? "Est. cost" : over ? "Over budget" : "Within budget"}
                    </Text>
                    <Text style={{ fontFamily: sans, fontSize: 12, fontWeight: "700", color: over ? OVER : colors.accent }}>
                      {isActivity ? (stop.cost_note ?? `$${spend}`) : `$${spend} / $${Math.round(stopBudget)}`}
                    </Text>
                  </View>
                  {/* no meter on an activity — a ticket price isn't spend against a budget */}
                  {isActivity ? null : (
                    <View style={{ height: 8, borderRadius: 999, backgroundColor: colors.background, overflow: "hidden" }}>
                      <View style={{ width: `${ratio * 100}%`, height: "100%", borderRadius: 999, backgroundColor: over ? OVER : WITHIN }} />
                    </View>
                  )}
                </View>

                {/* meal combos, or the activity's ticket line */}
                {stop.meal_options.length > 0 ? (
                  <View style={{ padding: 16, gap: 10 }}>
                    {stop.meal_options.map((combo, ci) => (
                      <View
                        key={`${combo.combo_name}-${ci}`}
                        style={{ borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.soft, padding: 12 }}
                      >
                        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                          <Text style={{ fontFamily: serif, fontSize: 14, fontWeight: "600", color: colors.textPrimary, flex: 1, marginRight: 8 }}>
                            {combo.combo_name}
                          </Text>
                          <Text style={{ fontFamily: serif, fontSize: 15, fontWeight: "700", color: colors.accent }}>
                            ${combo.combo_total.toFixed(2)}
                          </Text>
                        </View>
                        {combo.items.map((item, ii) => (
                          <View key={`${item.dish}-${ii}`} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", paddingVertical: 3, gap: 8 }}>
                            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 7, flex: 1 }}>
                              {item.is_extra ? (
                                <Text style={{ fontFamily: sans, fontSize: 8, fontWeight: "700", color: OVER, borderRadius: 4, backgroundColor: OVER + "1F", paddingHorizontal: 5, paddingVertical: 1, marginTop: 1 }}>
                                  OVER
                                </Text>
                              ) : (
                                <Text style={{ fontFamily: sans, fontSize: 12, color: colors.accent }}>›</Text>
                              )}
                              <Text style={{ fontFamily: sans, fontSize: 12.5, color: item.is_extra ? OVER : colors.textPrimary, flex: 1 }}>
                                {(item.qty ?? 1) > 1 ? `${item.qty}× ` : ""}{item.dish}
                              </Text>
                            </View>
                            <Text style={{ fontFamily: sans, fontSize: 12.5, color: item.is_extra ? OVER : colors.textSecondary }}>
                              {item.is_extra ? "+" : ""}${(item.price * (item.qty ?? 1)).toFixed(2)}
                            </Text>
                          </View>
                        ))}
                      </View>
                    ))}
                  </View>
                ) : (
                  <View style={{ paddingHorizontal: 16, paddingBottom: 16 }} />
                )}
              </SoftCard>
            </View>
          </Animated.View>
        );
      })}
    </View>
  );
}
